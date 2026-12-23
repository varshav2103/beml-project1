import React, { useMemo, useState } from 'react';
import { Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import type { MasterData, QualityRecord, WorkCompletionStatus } from '../types';

interface QualityViewProps {
  records: QualityRecord[];
  masterData: MasterData;
  onChanged: () => void;
}

export const QualityView: React.FC<QualityViewProps> = ({ records, masterData, onChanged }) => {
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [modelName, setModelName] = useState('');
  const [stageName, setStageName] = useState('');
  const [shiftId, setShiftId] = useState(String(masterData.shifts[0]?.id || '1'));
  const [activity, setActivity] = useState('');
  const [workCompletion, setWorkCompletion] = useState<WorkCompletionStatus>('Completed');
  const [faultIssues, setFaultIssues] = useState('');
  const [inspectionRemarks, setInspectionRemarks] = useState('');
  const [inspectorName, setInspectorName] = useState('');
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

  const totalEntries = records.length;
  const completedCount = records.filter((r) => (r.work_completion || 'Completed') === 'Completed').length;
  const notCompletedCount = records.filter((r) => r.work_completion === 'Not Completed').length;
  const completionRate = totalEntries > 0 ? (completedCount / totalEntries) * 100 : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!modelName.trim()) {
      setError('Please enter a model name.');
      return;
    }
    if (!stageName.trim()) {
      setError('Please enter the stages.');
      return;
    }
    if (!activity.trim()) {
      setError('Please enter the activity (work to be done).');
      return;
    }

    const matchedLine = masterData.lines.find(
      (l) => l.line_name.toLowerCase() === modelName.trim().toLowerCase()
    );

    setSaving(true);
    try {
      await api.createQualityRecord({
        inspection_date: inspectionDate,
        line_id: matchedLine ? matchedLine.id : undefined,
        model_name: modelName.trim(),
        stage_name: stageName.trim(),
        shift_id: Number(shiftId),
        activity: activity.trim(),
        work_completion: workCompletion,
        fault_issues: faultIssues.trim(),
        inspection_remarks: inspectionRemarks.trim(),
        inspector_name: inspectorName.trim() || 'QA Inspector',
      });
      setActivity('');
      setFaultIssues('');
      setInspectionRemarks('');
      setWorkCompletion('Completed');
      setSuccess('Quality record saved.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save quality record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteQualityRecord(id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Quality KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Total Activities Logged</p>
          <p className="text-2xl font-bold font-mono-num text-white mt-1">{totalEntries}</p>
        </div>
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Completed</p>
          <p className="text-2xl font-bold font-mono-num text-emerald-400 mt-1">{completedCount}</p>
        </div>
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Not Completed</p>
          <p className="text-2xl font-bold font-mono-num text-rose-400 mt-1">{notCompletedCount}</p>
        </div>
        <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <p className="text-xs text-slate-400">Completion Rate</p>
          <p className="text-2xl font-bold font-mono-num text-sky-300 mt-1">
            {completionRate.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Quality Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-lg bg-white text-slate-900 border border-slate-200 p-6 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-3">
          Record Quality Activity &amp; Work Completion Check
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Inspection Date *</label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Stages *</label>
            <input
              type="text"
              list="qa-stages-datalist"
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              required
              placeholder="e.g., Stage 1 / Final Check"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
            <datalist id="qa-stages-datalist">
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

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Activity (Work to be Done) *</label>
            <input
              type="text"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              required
              placeholder="Describe the work / inspection activity"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Work Completion *</label>
            <select
              value={workCompletion}
              onChange={(e) => setWorkCompletion(e.target.value as WorkCompletionStatus)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            >
              <option value="Completed">Completed</option>
              <option value="Not Completed">Not Completed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">QA Inspector Name</label>
            <input
              type="text"
              value={inspectorName}
              onChange={(e) => setInspectorName(e.target.value)}
              placeholder="e.g. QA Engineer"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fault / Issues</label>
            <input
              type="text"
              value={faultIssues}
              onChange={(e) => setFaultIssues(e.target.value)}
              placeholder="Enter any fault or issue noticed"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Quality Inspection Remarks</label>
            <input
              type="text"
              value={inspectionRemarks}
              onChange={(e) => setInspectionRemarks(e.target.value)}
              placeholder="Detailed QA remarks"
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0c234d] hover:bg-[#163675] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Quality Record'}</span>
          </button>
        </div>
      </form>

      {/* Quality Inspection Log */}
      <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900">
          Quality Register ({records.length} entries)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0c234d] text-white">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Model / Stages</th>
                <th className="py-2.5 px-3">Activity</th>
                <th className="py-2.5 px-3">Work Completion</th>
                <th className="py-2.5 px-3">Fault / Issues</th>
                <th className="py-2.5 px-3">Inspector / Remarks</th>
                <th className="py-2.5 px-3 text-right">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No quality records logged yet.
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const completion = r.work_completion === 'Not Completed' ? 'Not Completed' : 'Completed';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{r.inspection_date}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{r.line_name}</div>
                        <div className="text-[11px] text-slate-500">{r.stage_name || r.model_code || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px] font-medium text-slate-800">
                        {r.activity || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            completion === 'Completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {completion}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px] text-slate-800">
                        {r.fault_issues || r.rejection_reason || '—'}
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="font-medium text-slate-900">{r.inspector_name}</div>
                        <div className="text-[11px] text-slate-500">{r.inspection_remarks || '—'}</div>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
