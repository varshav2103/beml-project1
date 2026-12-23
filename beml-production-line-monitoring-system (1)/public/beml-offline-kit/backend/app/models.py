from datetime import datetime
from app import db


class ProductionLine(db.Model):
    __tablename__ = "production_lines"
    id = db.Column(db.Integer, primary_key=True)
    line_code = db.Column(db.String(32), unique=True, nullable=False)
    line_name = db.Column(db.String(160), nullable=False)
    complex_name = db.Column(db.String(100), default="Mysore Complex", nullable=False)
    sbu_name = db.Column(db.String(100), default="SBU Mining-MC", nullable=False)
    description = db.Column(db.Text, default="", nullable=False)
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)


class ShortfallReason(db.Model):
    __tablename__ = "shortfall_reasons"
    id = db.Column(db.Integer, primary_key=True)
    reason_code = db.Column(db.String(24), unique=True, nullable=False)
    reason_name = db.Column(db.String(120), unique=True, nullable=False)
    category_group = db.Column(db.String(64), nullable=False)


class ProductionRecord(db.Model):
    __tablename__ = "production_records"
    __table_args__ = (
        db.UniqueConstraint("production_date", "line_id", "shift_id", "product_id", name="uq_prod_entry"),
    )
    id = db.Column(db.Integer, primary_key=True)
    production_date = db.Column(db.Date, nullable=False, index=True)
    line_id = db.Column(db.Integer, db.ForeignKey("production_lines.id"), nullable=False, index=True)
    machine_id = db.Column(db.Integer, nullable=True)
    product_id = db.Column(db.Integer, nullable=False)
    part_number = db.Column(db.String(64), nullable=False)
    shift_id = db.Column(db.Integer, nullable=False)
    operator_name = db.Column(db.String(120), nullable=False)
    target_qty = db.Column(db.Numeric(12, 2), nullable=False)
    actual_qty = db.Column(db.Numeric(12, 2), nullable=False)
    rejected_qty = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    good_qty = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    shortfall_qty = db.Column(db.Numeric(12, 2), default=0, nullable=False)
    achievement_pct = db.Column(db.Numeric(7, 2), default=0, nullable=False)
    rejection_rate_pct = db.Column(db.Numeric(7, 2), default=0, nullable=False)
    downtime_minutes = db.Column(db.Integer, default=0, nullable=False)
    downtime_reason = db.Column(db.Text, default="", nullable=False)
    remarks = db.Column(db.Text, default="", nullable=False)
    status = db.Column(db.String(48), default="Target Achieved", nullable=False)
    is_demo = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    shortfall_analysis = db.relationship(
        "ProductionShortfallAnalysis",
        uselist=False,
        backref="production_record",
        cascade="all, delete-orphan",
    )


class ProductionShortfallAnalysis(db.Model):
    __tablename__ = "production_shortfall_analysis"
    id = db.Column(db.Integer, primary_key=True)
    production_record_id = db.Column(
        db.Integer, db.ForeignKey("production_records.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    primary_reason_id = db.Column(db.Integer, db.ForeignKey("shortfall_reasons.id"), nullable=True)
    contributing_reasons = db.Column(db.JSON, default=list, nullable=False)
    downtime_duration_minutes = db.Column(db.Integer, nullable=True)
    estimated_production_loss = db.Column(db.Numeric(12, 2), nullable=True)
    corrective_action = db.Column(db.Text, default="", nullable=False)
    preventive_action = db.Column(db.Text, default="", nullable=False)
    responsible_department_id = db.Column(db.Integer, nullable=True)
    responsible_person = db.Column(db.String(120), default="", nullable=False)
    expected_resolution_date = db.Column(db.Date, nullable=True)
    operator_remarks = db.Column(db.Text, default="", nullable=False)
    resolution_status = db.Column(db.String(48), default="Reason Pending", nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
