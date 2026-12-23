import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileWarning, Save } from 'lucide-react';
import { api } from '../api/client';
import type { MasterData, ProductionRecord, ShortfallStatus } from '../types';
import { buildFactualShortfallSummary } from '../utils/calculations';
import { StatusLabel } from './StatusText';

interface ShortfallAnalysisViewProps {
  records: ProductionRecord[];
  masterData: MasterData;
  selectedRecordId: number | null;
  onSelectRecordId: (id: number | null) => void;
  onUpdated: () => void;
}

export const ShortfallAnalysisView: React.FC<ShortfallAnalysisViewProps> = ({
  records,
  masterData,
  selectedRecordId,
  onSelectRecordId,
  onUpdated,
}) => {
  const shortfallRecords = useMemo(
    () => records.filter((r) => r.actual_qty < r.target_qty),
    [records]
  );

  const [statusFilter, setStatusFilter] = useState('');
  const [reasonFilter, setReasonFilter] = useState('');

  const filtered = useMemo(
    () =>
      shortfallRecords.filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (reasonFilter.trim()) {
          const reasonHay = String(
            r.shortfall_analysis?.primary_reason_text ||
              r.shortfall_reason_text ||
              r.shortfall_analysis?.primary_reason_name ||
              ''
          ).toLowerCase();
          if (!reasonHay.includes(reasonFilter.trim().toLowerCase())) return false;
        }
        return true;
      }),
    [shortfallRecords, statusFilter, reasonFilter]
  );

  const activeRecord = useMemo(() => {
    if (selectedRecordId) {
      const found = shortfallRecords.find((r) => r.id === selectedRecordId);
      if (found) return found;
    }
    return filtered[0] || shortfallRecords[0] || null;
  }, [selectedRecordId, shortfallRecords, filtered]);

  // Editor state synced with activeRecord
  const [primaryReasonText, setPrimaryReasonText] = useState('');
  const [stageName, setStageName] = useState('');
  const [downtimeDuration, setDowntimeDuration] = useState('');
  const [estimatedLoss, setEstimatedLoss] = useState('');
  const [affectedShiftId, setAffectedShiftId] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [preventiveAction, setPreventiveAction] = useState('');
  const [respDeptId, setRespDeptId] = useState('');
  const [respPerson, setRespPerson] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [operatorRemarks, setOperatorRemarks] = useState('');
  const [resolutionStatus, setResolutionStatus] = useState<ShortfallStatus>('Target Not Achieved');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!activeRecord) return;
    const sa = activeRecord.shortfall_analysis;
    setPrimaryReasonText(
      sa?.primary_reason_text || activeRecord.shortfall_reason_text || sa?.primary_reason_name || ''
    );
    setStageName(sa?.stage_name || activeRecord.stage_name || activeRecord.machine_name || '');
    setDowntimeDuration(
      sa?.downtime_duration_minutes !== null && sa?.downtime_duration_minutes !== undefined
        ? String(sa.downtime_duration_minutes)
        : ''
    );
    setEstimatedLoss(
      sa?.estimated_production_loss !== null && sa?.estimated_production_loss !== undefined
        ? String(sa.estimated_production_loss)
        : ''
    );
    setAffectedShiftId(
      sa?.affected_shift_id ? String(sa.affected_shift_id) : String(activeRecord.shift_id)
    );
    setCorrectiveAction(sa?.corrective_action || '');
    setPreventiveAction(sa?.preventive_action || '');
    setRespDeptId(sa?.responsible_department_id ? String(sa.responsible_department_id) : '');
    setRespPerson(sa?.responsible_person || '');
    setExpectedDate(sa?.expected_resolution_date || '');
    setOperatorRemarks(sa?.operator_remarks || activeRecord.remarks || '');
    setResolutionStatus(
      sa?.resolution_status && sa.resolution_status !== 'Reason Pending'
        ? sa.resolution_status
        : 'Target Not Achieved'
    );
    setError('');
    setNotice('');
  }, [activeRecord?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord) return;
    setError('');
    setNotice('');

    if (primaryReasonText.trim().length < 2) {
      setError('Please enter a Reason for Shortfall (at least 2 characters).');
      return;
    }

    setSaving(true);
    try {
      await api.updateShortfallAnalysis(activeRecord.id, {
        primary_reason_id: null,
        primary_reason_text: primaryReasonText.trim(),
        stage_name: stageName.trim(),
        downtime_duration_minutes: downtimeDuration !== '' ? Number(downtimeDuration) : null,
        estimated_production_loss: estimatedLoss !== '' ? Number(estimatedLoss) : null,
        affected_shift_id: affectedShiftId ? Number(affectedShiftId) : null,
        corrective_action: correctiveAction.trim(),
        preventive_action: preventiveAction.trim(),
        responsible_department_id: respDeptId ? Number(respDeptId) : null,
        responsible_person: respPerson.trim(),
        expected_resolution_date: expectedDate,
        operator_remarks: operatorRemarks.trim(),
        resolution_status: resolutionStatus,
      });
      setNotice('Shortfall analysis updated and saved to local database.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update shortfall analysis.');
    } finally {
      setSaving(false);
    }
  };

  const pendingCount = shortfallRecords.filter((r) => r.status === 'Reason Pending').length;
  const totalMissedUnits = shortfallRecords.reduce((s, r) => s + r.shortfall_qty, 0);

  const selectedDeptName =
    masterData.departments.find((d) => String(d.id) === respDeptId)?.dept_name || null;

  const factualSummary = activeRecord
    ? buildFactualShortfallSummary(activeRecord, {
        primary_reason_text: primaryReasonText.trim() || undefined,
        primary_reason_name: null,
        downtime_duration_minutes: downtimeDuration !== '' ? Number(downtimeDuration) : null,
        operator_remarks: operatorRemarks,
        corrective_action: correctiveAction,
        preventive_action: preventiveAction,
        responsible_department_name: selectedDeptName,
        responsible_person: respPerson,
        expected_resolution_date: expectedDate,
        resolution_status: resolutionStatus,
      })
    : null;

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Below-Target Production Entries</p>
          <p className="text-2xl font-bold font-mono-num text-rose-400 mt-1">
            {shortfallRecords.length}
          </p>
        </div>
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Total Production Shortfall</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">
            {totalMissedUnits.toLocaleString()} units
          </p>
        </div>
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Entries Awaiting Reason (Reason Pending)</p>
          <p
            className={`text-2xl font-bold font-mono-num mt-1 ${
              pendingCount > 0 ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {pendingCount}
          </p>
        </div>
      </div>

      {/* Main Master-Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left List of Below-Target Entries */}
        <div className="xl:col-span-5 rounded-lg bg-[#0c1a36] border border-[#1a315a] overflow-hidden">
          <div className="p-4 border-b border-[#1a315a] space-y-3">
            <h3 className="text-sm font-bold text-white">Target Not Achieved Register</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded bg-[#071124] border border-[#223d6e] text-xs text-slate-100"
              >
                <option value="">All Statuses</option>
                <option value="Reason Pending">Reason Pending</option>
                <option value="Target Not Achieved">Target Not Achieved</option>
                <option value="Under Investigation">Under Investigation</option>
                <option value="Corrective Action in Progress">Corrective Action in Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
              <input
                type="text"
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value)}
                placeholder="Filter by reason..."
                className="px-2.5 py-1.5 rounded bg-[#071124] border border-[#223d6e] text-xs text-slate-100 placeholder-slate-400"
              />
            </div>
          </div>

          <div className="divide-y divide-[#172c54] max-h-[680px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No below-target production records match the current filter.
              </div>
            ) : (
              filtered.map((rec) => {
                const isSelected = activeRecord?.id === rec.id;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onSelectRecordId(rec.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#162d59]' : 'hover:bg-[#102246]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num text-sky-300">{rec.production_date}</span>
                      <StatusLabel status={rec.status} />
                    </div>
                    <div className="text-sm font-semibold text-white mt-1">
                      {rec.line_name}
                      {(rec.stage_name || rec.machine_name) ? ` · ${rec.stage_name || rec.machine_name}` : ''}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 mt-1.5 font-mono-num">
                      <span>
                        Target {rec.target_qty} · Actual {rec.actual_qty}
                      </span>
                      <span className="text-rose-400 font-bold">
                        -{rec.shortfall_qty} ({rec.achievement_pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 truncate">
                      Reason:{' '}
                      <span className="text-slate-200">
                        {rec.shortfall_analysis?.primary_reason_text ||
                          rec.shortfall_reason_text ||
                          rec.shortfall_analysis?.primary_reason_name ||
                          'Reason Pending'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Intelligent Analysis & Root Cause Editor */}
        <div className="xl:col-span-7 space-y-5">
          {!activeRecord ? (
            <div className="p-10 rounded-lg bg-[#0c1a36] border border-[#1a315a] text-center text-sm text-slate-400">
              All recorded production runs achieved their target. Select any below-target record when logged to inspect or update shortfall analysis.
            </div>
          ) : (
            <>
              {/* Intelligent Factual Summary Panel (Recorded Facts vs Generated Summary separated cleanly) */}
              <div className="rounded-lg bg-[#0c1a36] border border-[#24447d] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1a315a]">
                  <div className="flex items-center gap-2">
                    <FileWarning className="w-5 h-5 text-rose-400" />
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Intelligent Shortfall Analysis — Record #{activeRecord.id}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {activeRecord.production_date} · {activeRecord.line_name} · {activeRecord.shift_name}
                      </p>
                    </div>
                  </div>
                  <StatusLabel status={activeRecord.status} />
                </div>

                {/* Recorded Facts Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-[#071124] p-3.5 rounded border border-[#172c54]">
                  <div>
                    <span className="text-slate-400 block">Production Target</span>
                    <span className="text-base font-bold font-mono-num text-white">
                      {activeRecord.target_qty} units
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Actual Production</span>
                    <span className="text-base font-bold font-mono-num text-sky-300">
                      {activeRecord.actual_qty} units
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Shortfall</span>
                    <span className="text-base font-bold font-mono-num text-rose-400">
                      {activeRecord.shortfall_qty} units
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Achievement</span>
                    <span className="text-base font-bold font-mono-num text-amber-300">
                      {activeRecord.achievement_pct.toFixed(1)}%
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-sky-300">
                    Generated Factual Analysis (Strictly From Recorded Data)
                  </p>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    {factualSummary?.summaryText}
                  </p>
                </div>
              </div>

              {/* Editable Accountability & Action Form */}
              <form
                onSubmit={handleSave}
                className="rounded-lg bg-white text-slate-900 border border-slate-200 p-6 space-y-4"
              >
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-3">
                  Record / Update Root Cause, Remarks & Corrective Action
                </h3>

                {error && (
                  <div className="p-3 rounded bg-rose-50 border border-rose-300 text-rose-800 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {notice && (
                  <div className="p-3 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{notice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reason for Shortfall *
                    </label>
                    <input
                      type="text"
                      value={primaryReasonText}
                      onChange={(e) => setPrimaryReasonText(e.target.value)}
                      required
                      placeholder="Enter reason directly"
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Resolution Status *
                    </label>
                    <select
                      value={resolutionStatus}
                      onChange={(e) => setResolutionStatus(e.target.value as ShortfallStatus)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    >
                      <option value="Target Not Achieved">Target Not Achieved</option>
                      <option value="Under Investigation">Under Investigation</option>
                      <option value="Corrective Action in Progress">Corrective Action in Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shift Remarks / Notes
                  </label>
                  <textarea
                    rows={3}
                    value={operatorRemarks}
                    onChange={(e) => setOperatorRemarks(e.target.value)}
                    placeholder="Additional notes or details"
                    className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Duration (Minutes)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={downtimeDuration}
                      onChange={(e) => setDowntimeDuration(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Estimated Loss (Units)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={estimatedLoss}
                      onChange={(e) => setEstimatedLoss(e.target.value.replace(/[^0-9.]/g, ''))}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Affected Stage
                    </label>
                    <input
                      type="text"
                      value={stageName}
                      onChange={(e) => setStageName(e.target.value)}
                      placeholder="e.g., Stage 2 / Assembly"
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Affected Shift
                    </label>
                    <select
                      value={affectedShiftId}
                      onChange={(e) => setAffectedShiftId(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    >
                      {masterData.shifts.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.shift_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Responsible Department
                    </label>
                    <select
                      value={respDeptId}
                      onChange={(e) => setRespDeptId(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    >
                      <option value="">-- Select Department --</option>
                      {masterData.departments.map((d) => (
                        <option key={d.id} value={String(d.id)}>
                          {d.dept_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Responsible Person
                    </label>
                    <input
                      type="text"
                      value={respPerson}
                      onChange={(e) => setRespPerson(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expected Resolution Date
                    </label>
                    <input
                      type="date"
                      value={expectedDate}
                      onChange={(e) => setExpectedDate(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Corrective Action Taken
                    </label>
                    <textarea
                      rows={2}
                      value={correctiveAction}
                      onChange={(e) => setCorrectiveAction(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Preventive Action Proposed
                    </label>
                    <textarea
                      rows={2}
                      value={preventiveAction}
                      onChange={(e) => setPreventiveAction(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#0c234d] hover:bg-[#163675] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Shortfall Analysis'}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
