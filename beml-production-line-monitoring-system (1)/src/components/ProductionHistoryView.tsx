import React, { useMemo, useState } from 'react';
import { Search, Pencil, Trash2, FileSpreadsheet, FileText, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import type { MasterData, ProductionRecord } from '../types';
import { exportRowsToExcel, exportRowsToPdf } from '../utils/exporters';
import { StatusLabel } from './StatusText';

interface ProductionHistoryViewProps {
  records: ProductionRecord[];
  masterData: MasterData;
  onEdit: (record: ProductionRecord) => void;
  onInspectShortfall: (record: ProductionRecord) => void;
  onDeleted: () => void;
}

export const ProductionHistoryView: React.FC<ProductionHistoryViewProps> = ({
  records,
  masterData,
  onEdit,
  onInspectShortfall,
  onDeleted,
}) => {
  const [search, setSearch] = useState('');
  const [lineFilter, setLineFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ProductionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (lineFilter.trim()) {
        const mf = lineFilter.trim().toLowerCase();
        const matchesModel =
          (r.line_name || '').toLowerCase().includes(mf) ||
          (r.line_code || '').toLowerCase().includes(mf);
        if (!matchesModel) return false;
      }
      if (shiftFilter && String(r.shift_id) !== shiftFilter) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (dateFrom && r.production_date < dateFrom) return false;
      if (dateTo && r.production_date > dateTo) return false;
      if (q) {
        const hay = [
          r.production_date,
          r.line_code,
          r.line_name,
          r.stage_name,
          r.machine_name,
          r.work_allotted,
          r.operator_name,
          r.remarks,
          r.shortfall_reason_text,
          r.shortfall_analysis?.primary_reason_text,
          r.shortfall_analysis?.primary_reason_name,
          r.shortfall_analysis?.operator_remarks,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, search, lineFilter, shiftFilter, statusFilter, dateFrom, dateTo]);

  const handleDeleteConfirm = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setError('');
    try {
      await api.deleteProductionRecord(confirmDelete.id);
      setConfirmDelete(null);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  const exportCols = [
    { header: 'Date', key: 'production_date' },
    { header: 'Model', key: 'model' },
    { header: 'Stages', key: 'stage_name' },
    { header: 'Work Allotted', key: 'work_allotted' },
    { header: 'Shift', key: 'shift' },
    { header: 'Operator', key: 'operator_name' },
    { header: 'Target', key: 'target_qty' },
    { header: 'Actual', key: 'actual_qty' },
    { header: 'Shortfall', key: 'shortfall_qty' },
    { header: 'Ach. %', key: 'achievement_pct' },
    { header: 'Reason for Downfall', key: 'reason' },
    { header: 'Status', key: 'status' },
  ];

  const exportData = filtered.map((r) => ({
    production_date: r.production_date,
    model: r.line_name || '',
    stage_name: r.stage_name || r.machine_name || '',
    work_allotted: r.work_allotted || '',
    shift: r.shift_name || '',
    operator_name: r.operator_name,
    target_qty: r.target_qty,
    actual_qty: r.actual_qty,
    shortfall_qty: r.shortfall_qty,
    achievement_pct: `${r.achievement_pct.toFixed(1)}%`,
    reason:
      r.shortfall_analysis?.primary_reason_text ||
      r.shortfall_reason_text ||
      r.shortfall_analysis?.primary_reason_name ||
      (r.shortfall_qty > 0 ? 'Reason Pending' : '—'),
    status: r.status,
  }));

  return (
    <div className="space-y-4">
      {/* Search & Filter Controls */}
      <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by model, stages, work allotted, operator, reason, or remarks..."
              className="w-full pl-9 pr-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel('Production History', 'BEML_Production_History.xlsx', exportCols, exportData)
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportRowsToPdf(
                  'PRODUCTION HISTORY LOG',
                  `Filtered Records: ${filtered.length}`,
                  'BEML_Production_History.pdf',
                  exportCols,
                  exportData
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <input
            type="text"
            value={lineFilter}
            onChange={(e) => setLineFilter(e.target.value)}
            placeholder="Filter by model name..."
            className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
          />

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs"
          >
            <option value="">All Shifts</option>
            {masterData.shifts.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.shift_name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="Target Achieved">Target Achieved</option>
            <option value="Target Not Achieved">Target Not Achieved</option>
            <option value="Reason Pending">Reason Pending</option>
            <option value="Under Investigation">Under Investigation</option>
            <option value="Corrective Action in Progress">Corrective Action in Progress</option>
            <option value="Resolved">Resolved</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From Date"
            className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To Date"
            className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="p-3 rounded bg-rose-900/40 border border-rose-700 text-rose-200 text-xs">
          {error}
        </div>
      )}

      {/* Records Data Grid */}
      <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="font-semibold text-slate-900">
            Showing {filtered.length} of {records.length} production records
          </span>
          <span>Click Edit to modify values or Inspect to review shortfall details</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0c234d] text-white">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3">Stages / Work Allotted</th>
                <th className="py-2.5 px-3">Shift / Operator</th>
                <th className="py-2.5 px-2.5 text-right">Target</th>
                <th className="py-2.5 px-2.5 text-right">Actual</th>
                <th className="py-2.5 px-2.5 text-right">Shortfall</th>
                <th className="py-2.5 px-2.5 text-right">Ach. %</th>
                <th className="py-2.5 px-3">Status &amp; Reason</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-500">
                    No matching production records found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const reasonText =
                    r.shortfall_analysis?.primary_reason_text ||
                    r.shortfall_reason_text ||
                    r.shortfall_analysis?.primary_reason_name ||
                    '';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                        <div>{r.production_date}</div>
                        {r.is_demo === 1 && (
                          <div className="text-[10px] font-semibold text-amber-700">DEMO DATA</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{r.line_name}</div>
                        <div className="text-[11px] font-mono-num text-slate-500">{r.line_code}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{r.stage_name || r.machine_name || '—'}</div>
                        <div className="text-[11px] text-slate-500 max-w-[180px] truncate">
                          {r.work_allotted || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div>{r.shift_code}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[130px]">{r.operator_name}</div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-num">{r.target_qty}</td>
                      <td className="py-2.5 px-2.5 text-right font-mono-num font-semibold">{r.actual_qty}</td>
                      <td
                        className={`py-2.5 px-2.5 text-right font-mono-num font-bold ${
                          r.shortfall_qty > 0 ? 'text-rose-700' : 'text-slate-400'
                        }`}
                      >
                        {r.shortfall_qty > 0 ? `-${r.shortfall_qty}` : '0'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-num">{r.achievement_pct.toFixed(1)}%</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel status={r.status} lightSurface />
                        {r.shortfall_qty > 0 && (
                          <div className="text-[11px] text-slate-600 mt-0.5 truncate max-w-[180px]">
                            {reasonText || 'Reason Pending'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {r.shortfall_qty > 0 && (
                            <button
                              type="button"
                              onClick={() => onInspectShortfall(r)}
                              className="text-rose-700 hover:underline font-semibold cursor-pointer"
                            >
                              Analysis
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(r)}
                            title="Edit Record"
                            className="p-1.5 rounded hover:bg-slate-200 text-slate-700 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(r)}
                            title="Delete Record"
                            className="p-1.5 rounded hover:bg-rose-100 text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-lg max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-slate-900">Confirm Record Deletion</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Delete production record #{confirmDelete.id} for{' '}
                  <strong>{confirmDelete.line_name}</strong> on{' '}
                  <strong className="font-mono-num">{confirmDelete.production_date}</strong>? Any
                  linked shortfall analysis will also be permanently deleted.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
