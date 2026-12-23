import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, RotateCcw } from 'lucide-react';
import { api } from '../api/client';
import type { MasterData, ProductionRecord, ShortfallStatus } from '../types';
import { buildFactualShortfallSummary, calculateProductionMetrics } from '../utils/calculations';

interface ProductionEntryFormProps {
  masterData: MasterData;
  editingRecord: ProductionRecord | null;
  onSaved: () => void;
  onCancelEdit: () => void;
}

function sanitizeDecimalInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 2) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

export const ProductionEntryForm: React.FC<ProductionEntryFormProps> = ({
  masterData,
  editingRecord,
  onSaved,
  onCancelEdit,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultShift =
    masterData.shifts.find((s) => String(s.id) === String(masterData.settings.default_shift_id)) ||
    masterData.shifts[0];

  const [productionDate, setProductionDate] = useState(todayStr);
  const [modelName, setModelName] = useState('');
  const [stageName, setStageName] = useState('');
  const [workAllotted, setWorkAllotted] = useState('');
  const [shiftId, setShiftId] = useState<string>(String(defaultShift?.id || '1'));
  const [targetQty, setTargetQty] = useState<string>('');
  const [actualQty, setActualQty] = useState<string>('');
  const [startTime, setStartTime] = useState(defaultShift?.start_time || '07:00');
  const [endTime, setEndTime] = useState(defaultShift?.end_time || '15:00');
  const [rejectedQty, setRejectedQty] = useState<string>('0');
  const [operatorName, setOperatorName] = useState('');
  const [shortfallReasonText, setShortfallReasonText] = useState('');
  const [resolutionStatus, setResolutionStatus] = useState<ShortfallStatus>('Target Not Achieved');
  const [remarks, setRemarks] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Populate form when editing
  useEffect(() => {
    if (editingRecord) {
      setProductionDate(editingRecord.production_date);
      setModelName(editingRecord.line_name || editingRecord.model_code || '');
      setStageName(editingRecord.stage_name || editingRecord.machine_name || '');
      setWorkAllotted(editingRecord.work_allotted || '');
      setShiftId(String(editingRecord.shift_id));
      setTargetQty(String(editingRecord.target_qty));
      setActualQty(String(editingRecord.actual_qty));
      setRejectedQty(String(editingRecord.rejected_qty ?? 0));
      setStartTime(editingRecord.start_time || '07:00');
      setEndTime(editingRecord.end_time || '15:00');
      setOperatorName(editingRecord.operator_name || '');
      setShortfallReasonText(
        editingRecord.shortfall_reason_text ||
          editingRecord.shortfall_analysis?.primary_reason_text ||
          editingRecord.shortfall_analysis?.primary_reason_name ||
          ''
      );
      setResolutionStatus(
        editingRecord.shortfall_analysis?.resolution_status || editingRecord.status || 'Target Not Achieved'
      );
      setRemarks(editingRecord.remarks || '');
      setError('');
      setSuccessMsg('');
    }
  }, [editingRecord]);

  const stageSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const m of masterData.machines) {
      if (m.machine_name) names.add(m.machine_name);
    }
    return Array.from(names);
  }, [masterData.machines]);

  const handleShiftChange = (newShiftId: string) => {
    setShiftId(newShiftId);
    const shift = masterData.shifts.find((s) => String(s.id) === newShiftId);
    if (shift) {
      setStartTime(shift.start_time);
      setEndTime(shift.end_time);
    }
  };

  const tNum = Number(targetQty) || 0;
  const aNum = actualQty === '' ? 0 : Number(actualQty) || 0;
  const rNum = Number(rejectedQty) || 0;
  const metrics = calculateProductionMetrics(tNum, aNum, rNum);
  const showShortfallBanner = tNum > 0 && actualQty !== '' && aNum < tNum;

  const liveAnalysis = buildFactualShortfallSummary(
    {
      target_qty: tNum,
      actual_qty: aNum,
      shortfall_qty: metrics.shortfallQty,
      achievement_pct: metrics.achievementPct,
      downtime_minutes: 0,
    },
    {
      primary_reason_text: shortfallReasonText.trim() || undefined,
      primary_reason_name: null,
      operator_remarks: remarks.trim() || shortfallReasonText.trim(),
      resolution_status: resolutionStatus,
    }
  );

  const resetForm = () => {
    setProductionDate(todayStr);
    setModelName('');
    setStageName('');
    setWorkAllotted('');
    setTargetQty('');
    setActualQty('');
    setRejectedQty('0');
    setOperatorName('');
    setShortfallReasonText('');
    setResolutionStatus('Target Not Achieved');
    setRemarks('');
    setStartTime(defaultShift?.start_time || '07:00');
    setEndTime(defaultShift?.end_time || '15:00');
    setError('');
    if (editingRecord) onCancelEdit();
  };

  const handleSubmit = async (e: React.FormEvent, saveAsPending = false) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!modelName.trim()) {
      setError('Please enter a model name.');
      return;
    }
    if (tNum <= 0) {
      setError('Planned target must be greater than zero.');
      return;
    }
    if (actualQty === '' || aNum < 0) {
      setError('Actual produced quantity must be a valid non-negative number.');
      return;
    }
    if (rNum < 0 || rNum > aNum) {
      setError('Rejected quantity cannot be negative or exceed actual produced quantity.');
      return;
    }
    if (!operatorName.trim()) {
      setError('Please enter the operator or supervisor name.');
      return;
    }
    if (showShortfallBanner && !saveAsPending && shortfallReasonText.trim().length < 2) {
      setError('Actual production is below target. Please enter the Reason for Downfall / Shortfall.');
      return;
    }

    const matchedLine = masterData.lines.find(
      (l) => l.line_name.toLowerCase() === modelName.trim().toLowerCase()
    );

    const payload = {
      production_date: productionDate,
      line_id: matchedLine ? matchedLine.id : undefined,
      model_name: modelName.trim(),
      stage_name: stageName.trim(),
      work_allotted: workAllotted.trim(),
      shift_id: Number(shiftId),
      operator_name: operatorName.trim(),
      target_qty: tNum,
      actual_qty: aNum,
      rejected_qty: rNum,
      start_time: startTime,
      end_time: endTime,
      downtime_minutes: 0,
      shortfall_reason_text: shortfallReasonText.trim(),
      remarks: remarks.trim(),
      allow_reason_pending: saveAsPending,
      shortfall_analysis: showShortfallBanner
        ? {
            primary_reason_id: null,
            primary_reason_text: shortfallReasonText.trim(),
            stage_name: stageName.trim(),
            operator_remarks: remarks.trim() || shortfallReasonText.trim(),
            resolution_status: saveAsPending ? 'Reason Pending' : resolutionStatus,
          }
        : null,
    };

    setSaving(true);
    try {
      if (editingRecord) {
        await api.updateProductionRecord(editingRecord.id, payload);
        setSuccessMsg(`Production record #${editingRecord.id} updated successfully.`);
      } else {
        await api.createProductionRecord(payload);
        setSuccessMsg('Production record saved and dashboard metrics updated.');
        resetForm();
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save production record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-[#0c234d] text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">
              {editingRecord
                ? `Edit Production Record #${editingRecord.id} (${editingRecord.production_date})`
                : 'Daily Shift Production Data Entry'}
            </h2>
            <p className="text-xs text-sky-200 mt-0.5">
              Enter your model name, stages, work allotted, target, actual output, and shift remarks.
            </p>
          </div>
          {editingRecord && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={(e) => handleSubmit(e, false)} className="p-6 space-y-5">
          {error && (
            <div className="p-4 rounded bg-rose-50 border border-rose-300 text-rose-900 text-sm flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Row 1 & 2: Production Date, Model, Stages, Shift + Planned Target, Actual Produced, Work Allotted */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Production Date *</label>
              <input
                type="date"
                value={productionDate}
                onChange={(e) => setProductionDate(e.target.value)}
                required
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Model *</label>
              <input
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                required
                placeholder="Enter model name"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Stages</label>
              <input
                type="text"
                list="beml-stages-datalist"
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                placeholder="e.g., Stage 1 / Assembly"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
              <datalist id="beml-stages-datalist">
                {stageSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shift *</label>
              <select
                value={shiftId}
                onChange={(e) => handleShiftChange(e.target.value)}
                required
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              >
                {masterData.shifts.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.shift_name} ({s.start_time}–{s.end_time})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Work Allotted
              </label>
              <input
                type="text"
                value={workAllotted}
                onChange={(e) => setWorkAllotted(e.target.value)}
                placeholder="Enter work allotted during the shift"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Planned Target *</label>
              <input
                type="text"
                inputMode="decimal"
                value={targetQty}
                onChange={(e) => setTargetQty(sanitizeDecimalInput(e.target.value))}
                required
                placeholder="Enter number"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Produced *</label>
              <input
                type="text"
                inputMode="decimal"
                value={actualQty}
                onChange={(e) => setActualQty(sanitizeDecimalInput(e.target.value))}
                required
                placeholder="Enter number"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>
          </div>

          {/* Below row: Start Time, End Time, Rejected Qty + Live Calculation Strip */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rejected Qty</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rejectedQty}
                  onChange={(e) => setRejectedQty(sanitizeDecimalInput(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
                />
              </div>
            </div>

            {/* Real-time Computed Verification Metrics */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <span className="text-slate-500">Shortfall: </span>
                  <span
                    className={`font-mono-num font-bold ${
                      metrics.shortfallQty > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {metrics.shortfallQty} units
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Achievement: </span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {metrics.achievementPct.toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Good Qty: </span>
                  <span className="font-mono-num font-bold text-slate-900">{metrics.goodQty}</span>
                </div>
              </div>

              <div className="font-bold">
                {showShortfallBanner ? (
                  <span className="text-rose-700 inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>STATUS: TARGET NOT ACHIEVED</span>
                  </span>
                ) : (
                  <span className="text-emerald-700 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>STATUS: TARGET ACHIEVED</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Operator / Supervisor + Reason for Downfall (free text, NO dropdown options) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Operator / Supervisor *
              </label>
              <input
                type="text"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                required
                placeholder="e.g., R. Mahesh Kumar"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Downfall {showShortfallBanner ? '*' : '(if any)'}
              </label>
              <input
                type="text"
                value={shortfallReasonText}
                onChange={(e) => setShortfallReasonText(e.target.value)}
                placeholder="Enter reason directly"
                className={`w-full px-3 py-2 rounded border text-sm focus:outline-none focus:ring-2 ${
                  showShortfallBanner
                    ? 'border-rose-300 focus:ring-rose-500'
                    : 'border-slate-300 focus:ring-[#1d4ed8]'
                }`}
              />
            </div>
          </div>

          {showShortfallBanner && (
            <div className="p-4 rounded bg-[#0c1a36] text-slate-100 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-sky-300">
                  Shortfall Summary (Generated From Entered Values)
                </span>
                <select
                  value={resolutionStatus}
                  onChange={(e) => setResolutionStatus(e.target.value as ShortfallStatus)}
                  className="px-2 py-1 rounded bg-[#071124] border border-[#223d6e] text-xs text-white"
                >
                  <option value="Target Not Achieved">Target Not Achieved</option>
                  <option value="Under Investigation">Under Investigation</option>
                  <option value="Corrective Action in Progress">Corrective Action in Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{liveAnalysis.summaryText}</p>
            </div>
          )}

          {/* Production Shift Remarks at the End */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Production Shift Remarks
            </label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Enter shift notes and remarks"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Form</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              {showShortfallBanner && shortfallReasonText.trim().length < 2 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => handleSubmit(e, true)}
                  className="px-4 py-2 rounded border border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                >
                  Save as Reason Pending
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#0c234d] hover:bg-[#153570] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : editingRecord
                    ? 'Update Production Record'
                    : 'Save Production Record'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
