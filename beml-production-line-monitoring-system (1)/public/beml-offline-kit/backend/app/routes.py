from datetime import date
from decimal import Decimal
from flask import Blueprint, jsonify, request
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app import db
from app.models import ProductionLine, ProductionRecord, ProductionShortfallAnalysis, ShortfallReason

api_bp = Blueprint("api", __name__)


def calc_metrics(target: float, actual: float, rejected: float):
    shortfall = max(target - actual, 0.0)
    achievement = round((actual / target) * 100.0, 2) if target > 0 else 0.0
    good = max(actual - rejected, 0.0)
    rejection_rate = round((rejected / actual) * 100.0, 2) if actual > 0 else 0.0
    return shortfall, achievement, good, rejection_rate


@api_bp.route("/health", methods=["GET"])
def health():
    db.session.execute(text("SELECT 1"))
    return jsonify({"status": "online", "database": "connected", "engine": "PostgreSQL"})


@api_bp.route("/lines", methods=["GET"])
def list_lines():
    rows = ProductionLine.query.order_by(ProductionLine.line_code).all()
    return jsonify([{"id": r.id, "line_code": r.line_code, "line_name": r.line_name} for r in rows])


@api_bp.route("/shortfall-reasons", methods=["GET"])
def list_reasons():
    rows = ShortfallReason.query.order_by(ShortfallReason.id).all()
    return jsonify([{"id": r.id, "reason_code": r.reason_code, "reason_name": r.reason_name} for r in rows])


@api_bp.route("/production-records", methods=["GET"])
def list_production_records():
    rows = ProductionRecord.query.order_by(ProductionRecord.production_date.desc(), ProductionRecord.id.desc()).all()
    return jsonify([
        {
            "id": r.id,
            "production_date": r.production_date.isoformat(),
            "line_id": r.line_id,
            "part_number": r.part_number,
            "operator_name": r.operator_name,
            "target_qty": float(r.target_qty),
            "actual_qty": float(r.actual_qty),
            "rejected_qty": float(r.rejected_qty),
            "good_qty": float(r.good_qty),
            "shortfall_qty": float(r.shortfall_qty),
            "achievement_pct": float(r.achievement_pct),
            "downtime_minutes": r.downtime_minutes,
            "status": r.status,
            "shortfall_analysis": (
                {
                    "primary_reason_id": r.shortfall_analysis.primary_reason_id,
                    "contributing_reasons": r.shortfall_analysis.contributing_reasons,
                    "operator_remarks": r.shortfall_analysis.operator_remarks,
                    "corrective_action": r.shortfall_analysis.corrective_action,
                    "resolution_status": r.shortfall_analysis.resolution_status,
                }
                if r.shortfall_analysis
                else None
            ),
        }
        for r in rows
    ])


@api_bp.route("/production-records", methods=["POST"])
def create_production_record():
    data = request.get_json(force=True) or {}
    target = float(data.get("target_qty", 0))
    actual = float(data.get("actual_qty", -1))
    rejected = float(data.get("rejected_qty", 0))

    if target <= 0:
        return jsonify({"error": "Target must be greater than zero."}), 400
    if actual < 0 or rejected < 0 or rejected > actual:
        return jsonify({"error": "Invalid actual or rejected quantities."}), 400

    shortfall, achievement, good, rej_rate = calc_metrics(target, actual, rejected)
    sa_data = data.get("shortfall_analysis") or {}
    below_target = actual < target

    if below_target and not (sa_data.get("primary_reason_id") and str(sa_data.get("operator_remarks", "")).strip()):
        if not data.get("allow_reason_pending"):
            return jsonify({"error": "Shortfall primary reason and detailed operator remarks are mandatory."}), 400
        status = "Reason Pending"
    elif below_target:
        status = sa_data.get("resolution_status") or "Target Not Achieved"
    else:
        status = "Target Achieved"

    rec = ProductionRecord(
        production_date=date.fromisoformat(data["production_date"]),
        line_id=int(data["line_id"]),
        machine_id=data.get("machine_id"),
        product_id=int(data["product_id"]),
        part_number=str(data["part_number"]),
        shift_id=int(data["shift_id"]),
        operator_name=str(data["operator_name"]).strip(),
        target_qty=Decimal(str(target)),
        actual_qty=Decimal(str(actual)),
        rejected_qty=Decimal(str(rejected)),
        good_qty=Decimal(str(good)),
        shortfall_qty=Decimal(str(shortfall)),
        achievement_pct=Decimal(str(achievement)),
        rejection_rate_pct=Decimal(str(rej_rate)),
        downtime_minutes=int(data.get("downtime_minutes", 0)),
        downtime_reason=str(data.get("downtime_reason", "")),
        remarks=str(data.get("remarks", "")),
        status=status,
    )
    db.session.add(rec)

    try:
        db.session.flush()
        if below_target:
            sa = ProductionShortfallAnalysis(
                production_record_id=rec.id,
                primary_reason_id=sa_data.get("primary_reason_id"),
                contributing_reasons=sa_data.get("contributing_reasons") or [],
                downtime_duration_minutes=sa_data.get("downtime_duration_minutes"),
                estimated_production_loss=sa_data.get("estimated_production_loss"),
                corrective_action=str(sa_data.get("corrective_action", "")),
                preventive_action=str(sa_data.get("preventive_action", "")),
                responsible_department_id=sa_data.get("responsible_department_id"),
                responsible_person=str(sa_data.get("responsible_person", "")),
                operator_remarks=str(sa_data.get("operator_remarks", "")),
                resolution_status=status,
            )
            db.session.add(sa)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "Duplicate record for this Date, Line, Shift, and Product."}), 409

    return jsonify({"id": rec.id, "status": rec.status}), 201
