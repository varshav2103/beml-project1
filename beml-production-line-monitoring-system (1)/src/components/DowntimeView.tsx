import React, { useMemo, useState } from 'react';
import { Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import type { DowntimeRecord, MasterData, ResolutionStatus } from '../types';
import { StatusLabel } from './StatusText';

interface DowntimeViewProps {
  records: DowntimeRecord[];
  masterData: MasterData;
  onChanged: () => void;
}

const CATEGORIES = [
  'Assemble Delay',
  'Machine Maintenance',
  'Power Failure',
  'Tooling / Equipment',
  'Setup / Changeover',
  'Material Wait',
  'Process / Rework',
  'Other',
];

export const DowntimeView: React.FC<DowntimeViewProps> = ({ records, masterData, onChanged }) => {
  const [productionDate, setProductionDate] = useState(new Date().toISOString().slice(0, 10));
  const [modelName, setModelName] = useState('');
  const [stageName, setStageName] = useState('');
  const [shiftId, setShiftId] = useState(String(masterData.shifts[0]?.id || '1'));
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('08:00');
  const [totalMinutes, setTotalMinutes] = useState('60');
  const [category, setCategory] = useState('Assemble Delay');
  const [detailedReason, setDetailedReason] = useState('');
  const [maintenanceAction, setMaintenanceAction] = useState('');
  const [estUnitLoss, setEstUnitLoss] = useState('');
  const [resolutionStatus, setResolutionStatus] = useState<ResolutionStatus>('Open');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const stageSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const m of masterData.machines) {
      if (m.machine_name) names.add(m.machine_name);
    }
    for (const r of records) {
      if (r.stage_name) names.add(r.stage_name);
    }
    return Array.from(names);
  }, [masterData.machines, records]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!modelName.trim()) {
      setError('Please enter a model name.');
      return;
    }
    const mins = Number(totalMinutes);
    if (!Number.isFinite(mins) || mins <= 0) {
      setError('Total minutes must be greater than zero.');
      return;
    }
    if (!detailedReason.trim()) {
      setError('Detailed reason is required.');
      return;
    }

    const matchedLine = masterData.lines.find(
      (l) => l.line_name.toLowerCase() === modelName.trim().toLowerCase()
    );

    setSaving(true);
    try {
      await api.createDowntimeRecord({
        production_date: productionDate,
        line_id: matchedLine ? matchedLine.id : undefined,
        model_name: modelName.trim(),
        stage_name: stageName.trim(),
        shift_id: Number(shiftId),
        start_time: startTime,
        end_time: endTime,
        total_minutes: mins,
        downtime_category: category,
        detailed_reason: detailedReason.trim(),
        maintenance_action: maintenanceAction.trim(),
        estimated_unit_loss: estUnitLoss !== '' ? Number(estUnitLoss) : null,
        resolution_status: resolutionStatus,
      });
      setStageName('');
      setDetailedReason('');
      setMaintenanceAction('');
      setEstUnitLoss('');
      setSuccess('Assemble incident logged successfully.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log assemble incident.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteDowntimeRecord(id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Log Assemble Incident Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-lg bg-white text-slate-900 border border-slate-200 p-6 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-3">
          Log Assemble Incident
        </h3>

        {error && (
          <div className="p-3 rounded bg-rose-50 border border-rose-300 text-rose-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3 rounded bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
            <input
              type="date"
              value={productionDate}
              onChange={(e) => setProductionDate(e.target.value)}
              required
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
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
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Stages</label>
            <input
              type="text"
              list="dt-stages-datalist"
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              placeholder="e.g., Stage 2 / Sub-assembly"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
            <datalist id="dt-stages-datalist">
              {stageSuggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Shift *</label>
            <select
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            >
              {masterData.shifts.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.shift_name} ({s.start_time}–{s.end_time})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Start Time</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">End Time</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Total Minutes *</label>
            <input
              type="text"
              inputMode="numeric"
              value={totalMinutes}
              onChange={(e) => setTotalMinutes(e.target.value.replace(/[^0-9]/g, ''))}
              required
              placeholder="e.g. 60"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Reason *</label>
            <input
              type="text"
              value={detailedReason}
              onChange={(e) => setDetailedReason(e.target.value)}
              required
              placeholder="Factual description of assemble incident"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Corrective / Maintenance Action</label>
            <input
              type="text"
              value={maintenanceAction}
              onChange={(e) => setMaintenanceAction(e.target.value)}
              placeholder="Repair / troubleshooting done"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Resolution Status</label>
            <select
              value={resolutionStatus}
              onChange={(e) => setResolutionStatus(e.target.value as ResolutionStatus)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            >
              <option value="Open">Open</option>
              <option value="Under Investigation">Under Investigation</option>
              <option value="Corrective Action in Progress">Corrective Action in Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-600">Associated Loss (units, optional):</label>
            <input
              type="text"
              inputMode="decimal"
              value={estUnitLoss}
              onChange={(e) => setEstUnitLoss(e.target.value.replace(/[^0-9.]/g, ''))}
              className="w-24 px-2.5 py-1.5 rounded border border-slate-300 text-xs font-mono-num"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0c234d] hover:bg-[#163675] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Logging...' : 'Add Assemble Incident'}</span>
          </button>
        </div>
      </form>

      {/* Assemble Incident Register */}
      <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900">
          Assemble Incident Register ({records.length} entries)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0c234d] text-white">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Model / Stages</th>
                <th className="py-2.5 px-3">Window</th>
                <th className="py-2.5 px-3 text-right">Minutes</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Detailed Reason</th>
                <th className="py-2.5 px-3">Action Taken</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    No assemble incidents logged yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{r.production_date}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{r.line_name}</div>
                      <div className="text-[11px] text-slate-500">
                        {r.stage_name || r.machine_name || '—'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                      {r.start_time}–{r.end_time}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold text-amber-700">
                      {r.total_minutes}
                    </td>
                    <td className="py-2.5 px-3 font-medium">{r.downtime_category}</td>
                    <td className="py-2.5 px-3 max-w-[220px]">{r.detailed_reason}</td>
                    <td className="py-2.5 px-3 max-w-[200px] text-slate-600">{r.maintenance_action || '—'}</td>
                    <td className="py-2.5 px-3">
                      <StatusLabel status={r.resolution_status} lightSurface />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="p-1.5 rounded hover:bg-rose-100 text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
