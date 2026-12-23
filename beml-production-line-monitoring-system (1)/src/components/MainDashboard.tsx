import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  BarController,
  LineController,
  DoughnutController,
} from 'chart.js';
import { Bar, Chart, Doughnut } from 'react-chartjs-2';
import { AlertTriangle, ArrowRight, Plus, Trash2, FilterX } from 'lucide-react';
import type { DashboardSummary, MasterData, NavPage, ProductionRecord } from '../types';
import { StatusLabel } from './StatusText';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  BarController,
  LineController,
  DoughnutController
);

interface MainDashboardProps {
  summary: DashboardSummary | null;
  masterData: MasterData;
  loading: boolean;
  filters: { line_id: string; model_name: string; shift_id: string; date_from: string; date_to: string };
  onFilterChange: (next: { line_id: string; model_name: string; shift_id: string; date_from: string; date_to: string }) => void;
  onNavigate: (page: NavPage) => void;
  onInspectShortfall: (record: ProductionRecord) => void;
  onRemoveDemoData: () => void;
}

const CHART_TEXT = '#cbd5e1';
const CHART_GRID = 'rgba(148, 163, 184, 0.14)';

const REASON_COLORS = [
  '#38bdf8',
  '#f43f5e',
  '#f59e0b',
  '#3b82f6',
  '#a855f7',
  '#10b981',
  '#fb7185',
  '#64748b',
];

export const MainDashboard: React.FC<MainDashboardProps> = ({
  summary,
  masterData,
  loading,
  filters,
  onFilterChange,
  onNavigate,
  onInspectShortfall,
  onRemoveDemoData,
}) => {
  const [modelInput, setModelInput] = useState(filters.model_name);

  useEffect(() => {
    setModelInput(filters.model_name);
  }, [filters.model_name]);

  useEffect(() => {
    const trimmed = modelInput.trim();
    if (trimmed === filters.model_name && !(trimmed && filters.line_id)) return;
    const timer = window.setTimeout(() => {
      onFilterChange({ ...filters, line_id: '', model_name: trimmed });
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelInput]);

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-lg bg-[#0d1c38] border border-[#1a315a] animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-lg bg-[#0d1c38] border border-[#1a315a] animate-pulse" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="p-8 rounded-lg bg-[#0d1c38] border border-[#1a315a] text-center">
        <p className="text-slate-300 text-sm">No dashboard metrics loaded yet.</p>
      </div>
    );
  }

  const { kpis } = summary;
  const hasFilters = Boolean(
    filters.line_id || filters.model_name || filters.shift_id || filters.date_from || filters.date_to
  );

  // 1. Target vs Actual Production by Model (Bar)
  const targetVsActualData = {
    labels: summary.line_overview.map((l) => l.line_name || l.line_code),
    datasets: [
      {
        label: 'Target Qty',
        data: summary.line_overview.map((l) => l.target_qty),
        backgroundColor: '#1d4ed8',
        borderRadius: 3,
      },
      {
        label: 'Actual Qty',
        data: summary.line_overview.map((l) => l.actual_qty),
        backgroundColor: '#38bdf8',
        borderRadius: 3,
      },
      {
        label: 'Shortfall',
        data: summary.line_overview.map((l) => l.shortfall_qty),
        backgroundColor: '#e11d48',
        borderRadius: 3,
      },
    ],
  };

  // 2. Daily Production Trend (Combo Bar + Achievement % Line)
  const dailyTrendData = {
    labels: summary.daily_trend.map((d) => d.date.slice(5)),
    datasets: [
      {
        type: 'bar' as const,
        label: 'Target',
        data: summary.daily_trend.map((d) => d.target_qty),
        backgroundColor: 'rgba(37, 99, 235, 0.55)',
        borderRadius: 3,
        yAxisID: 'y',
      },
      {
        type: 'bar' as const,
        label: 'Actual',
        data: summary.daily_trend.map((d) => d.actual_qty),
        backgroundColor: '#38bdf8',
        borderRadius: 3,
        yAxisID: 'y',
      },
      {
        type: 'line' as const,
        label: 'Achievement %',
        data: summary.daily_trend.map((d) => d.achievement_pct),
        borderColor: '#facc15',
        backgroundColor: '#facc15',
        borderWidth: 2,
        tension: 0.25,
        pointRadius: 3,
        yAxisID: 'y1',
      },
    ],
  };

  // 3. Achievement by Model (Horizontal Bar)
  const modelAchievementData = {
    labels: summary.line_overview.map((l) => l.line_name || l.line_code),
    datasets: [
      {
        label: 'Achievement %',
        data: summary.line_overview.map((l) => l.achievement_pct),
        backgroundColor: summary.line_overview.map((l) =>
          l.record_count === 0 ? '#334155' : l.achievement_pct >= 100 ? '#16a34a' : l.achievement_pct >= 85 ? '#38bdf8' : '#e11d48'
        ),
        borderRadius: 3,
      },
    ],
  };

  // 4. Shift-wise Production Comparison (Doughnut)
  const activeShifts = summary.shift_comparison.filter((s) => s.actual_qty > 0 || s.target_qty > 0);
  const shiftDonutData = {
    labels: activeShifts.map((s) => s.shift_name),
    datasets: [
      {
        label: 'Actual Output',
        data: activeShifts.map((s) => s.actual_qty),
        backgroundColor: ['#38bdf8', '#2563eb', '#818cf8', '#0ea5e9'],
        borderColor: '#0c1a36',
        borderWidth: 2,
      },
    ],
  };

  // 5. Reasons for Target Shortfall (Doughnut)
  const shortfallReasonData = {
    labels:
      summary.shortfall_by_reason.length > 0
        ? summary.shortfall_by_reason.map((r) => r.reason_name)
        : ['No Shortfalls'],
    datasets: [
      {
        label: 'Shortfall Units',
        data:
          summary.shortfall_by_reason.length > 0
            ? summary.shortfall_by_reason.map((r) => r.total_shortfall_units)
            : [1],
        backgroundColor:
          summary.shortfall_by_reason.length > 0 ? REASON_COLORS : ['#1e293b'],
        borderColor: '#0c1a36',
        borderWidth: 2,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Demo Data Notice (clearly labeled and removable) */}
      {kpis.demo_records_count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#112347] border border-[#24447d] text-xs text-slate-200">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-amber-300">DEMO DATA ACTIVE</span>
            <span className="text-slate-400">·</span>
            <span>
              {kpis.demo_records_count} sample testing records loaded for Mysore Complex SBU Mining-MC. Remove anytime to start clean plant logging.
            </span>
          </div>
          <button
            type="button"
            onClick={onRemoveDemoData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-700/90 hover:bg-rose-600 text-white font-medium whitespace-nowrap cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove Demo Data</span>
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a] flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Model</label>
            <input
              type="text"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onFilterChange({ ...filters, line_id: '', model_name: modelInput.trim() });
                }
              }}
              placeholder="Enter model name..."
              className="w-48 px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Shift</label>
            <select
              value={filters.shift_id}
              onChange={(e) => onFilterChange({ ...filters, shift_id: e.target.value })}
              className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-sky-400"
            >
              <option value="">All Shifts</option>
              {masterData.shifts.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.shift_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => onFilterChange({ ...filters, date_from: e.target.value })}
              className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) => onFilterChange({ ...filters, date_to: e.target.value })}
              className="px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setModelInput('');
                onFilterChange({ line_id: '', model_name: '', shift_id: '', date_from: '', date_to: '' });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#142952] hover:bg-[#1c376d] text-slate-200 text-xs font-medium cursor-pointer"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>Clear Filters</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNavigate('entry')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Production Entry</span>
        </button>
      </div>

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <KpiCard
          label="Total Production Target"
          value={kpis.total_target.toLocaleString()}
          sub={`${kpis.total_records} logged shift entries`}
          accent="text-white"
        />
        <KpiCard
          label="Actual Production"
          value={kpis.total_actual.toLocaleString()}
          sub={`${kpis.total_good.toLocaleString()} accepted good units`}
          accent="text-sky-300"
        />
        <KpiCard
          label="Production Shortfall"
          value={kpis.total_shortfall.toLocaleString()}
          sub={kpis.total_shortfall > 0 ? `${summary.recent_shortfalls.length} below-target record(s)` : 'All targets met'}
          accent={kpis.total_shortfall > 0 ? 'text-rose-400' : 'text-emerald-400'}
        />
        <KpiCard
          label="Target Achievement"
          value={`${kpis.achievement_pct.toFixed(1)}%`}
          sub={kpis.achievement_pct >= 100 ? 'On / Above Target' : 'Below 100% Target'}
          accent={kpis.achievement_pct >= 100 ? 'text-emerald-400' : kpis.achievement_pct >= 85 ? 'text-amber-300' : 'text-rose-400'}
        />
        <KpiCard
          label="Production Efficiency"
          value={`${kpis.production_efficiency_pct.toFixed(1)}%`}
          sub="Quality-adjusted target yield"
          accent="text-sky-300"
        />
        <KpiCard
          label="Models Below Target"
          value={`${kpis.lines_below_target} / ${kpis.total_lines}`}
          sub={
            kpis.pending_reason_count > 0
              ? `${kpis.pending_reason_count} entry(s) Reason Pending`
              : kpis.lines_below_target > 0
              ? 'Requires management review'
              : 'All models meeting plan'
          }
          accent={kpis.lines_below_target > 0 ? 'text-rose-400' : 'text-emerald-400'}
        />
      </div>

      {/* Empty State Prompt if user removed all records */}
      {kpis.total_records === 0 && (
        <div className="p-8 rounded-lg bg-[#0c1a36] border border-[#1a315a] text-center space-y-3">
          <p className="text-base font-semibold text-white">No production records found for the current filter</p>
          <p className="text-sm text-slate-400 max-w-lg mx-auto">
            Add your first BEML shift production record (and enter your model name directly) to automatically calculate shortfalls, update all dashboard charts, and generate management reports.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('entry')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Log First Production Entry</span>
          </button>
        </div>
      )}

      {/* Primary Chart Row (Reference Cockpit Structure: Daily Trend Combo + Shift Ring + Line Achievement) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Daily Production Trend & Achievement (%)</h3>
              <p className="text-xs text-slate-400">Target vs Actual units with daily achievement percentage curve</p>
            </div>
          </div>
          <div className="h-64">
            <Chart
              type="bar"
              data={dailyTrendData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { labels: { color: CHART_TEXT, font: { size: 11 } } },
                },
                scales: {
                  x: { ticks: { color: CHART_TEXT, font: { size: 11 } }, grid: { color: CHART_GRID } },
                  y: {
                    position: 'left',
                    beginAtZero: true,
                    ticks: { color: CHART_TEXT, font: { size: 11 } },
                    grid: { color: CHART_GRID },
                  },
                  y1: {
                    position: 'right',
                    beginAtZero: true,
                    suggestedMax: 115,
                    ticks: { color: '#facc15', font: { size: 11 }, callback: (v) => `${v}%` },
                    grid: { drawOnChartArea: false },
                  },
                },
              }}
            />
          </div>
        </div>

        <div className="xl:col-span-3 p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a] flex flex-col">
          <h3 className="text-sm font-semibold text-white">Shift-Wise Production Comparison</h3>
          <p className="text-xs text-slate-400 mb-3">Actual output share by shift</p>
          <div className="h-44 flex items-center justify-center relative">
            <Doughnut
              data={shiftDonutData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '66%',
                plugins: {
                  legend: { position: 'bottom', labels: { color: CHART_TEXT, font: { size: 10 }, boxWidth: 10 } },
                },
              }}
            />
          </div>
          <div className="mt-3 pt-3 border-t border-[#182e57] space-y-1.5 text-xs">
            {summary.shift_comparison.map((s) => (
              <div key={s.shift_id} className="flex items-center justify-between text-slate-300">
                <span>{s.shift_code}</span>
                <span className="font-mono-num text-white">
                  {s.actual_qty} / {s.target_qty} ({s.achievement_pct.toFixed(0)}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-3 p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <h3 className="text-sm font-semibold text-white">Production Achievement by Model</h3>
          <p className="text-xs text-slate-400 mb-4">Model-wise target attainment (%)</p>
          <div className="h-60">
            <Bar
              data={modelAchievementData}
              options={{
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  x: {
                    beginAtZero: true,
                    suggestedMax: 110,
                    ticks: { color: CHART_TEXT, font: { size: 10 }, callback: (v) => `${v}%` },
                    grid: { color: CHART_GRID },
                  },
                  y: { ticks: { color: CHART_TEXT, font: { size: 11 } }, grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Secondary Chart Row (Target vs Actual by Model + Shortfall Reasons Donut) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <h3 className="text-sm font-semibold text-white mb-1">Target vs Actual by Model</h3>
          <p className="text-xs text-slate-400 mb-3">Units planned, achieved, and missed</p>
          <div className="h-64">
            <Bar
              data={targetVsActualData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: CHART_TEXT, font: { size: 11 }, boxWidth: 10 } } },
                scales: {
                  x: { ticks: { color: CHART_TEXT, font: { size: 11 } }, grid: { display: false } },
                  y: { beginAtZero: true, ticks: { color: CHART_TEXT, font: { size: 11 } }, grid: { color: CHART_GRID } },
                },
              }}
            />
          </div>
        </div>

        <div className="p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <h3 className="text-sm font-semibold text-white mb-1">Reasons for Target Shortfall</h3>
          <p className="text-xs text-slate-400 mb-3">Shortfall units grouped by recorded reason</p>
          <div className="h-64 relative">
            <Doughnut
              data={shortfallReasonData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                  legend: { position: 'bottom', labels: { color: CHART_TEXT, font: { size: 11 }, boxWidth: 10 } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Immediate Management Priority: Target Not Achieved Table */}
      <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Target Not Achieved — Recorded Shortfalls Requiring Management Attention
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Immediately identify which model missed target, by how many units, and the actual recorded reason.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shortfall')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0c234d] hover:text-[#1d4ed8] cursor-pointer"
          >
            <span>Open Full Shortfall Analysis</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0c234d] text-white">
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-4 font-semibold">Model</th>
                <th className="py-2.5 px-4 font-semibold">Stages / Work Allotted</th>
                <th className="py-2.5 px-3 font-semibold text-right">Target</th>
                <th className="py-2.5 px-3 font-semibold text-right">Actual</th>
                <th className="py-2.5 px-3 font-semibold text-right">Shortfall</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ach. %</th>
                <th className="py-2.5 px-4 font-semibold">Recorded Reason</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {summary.recent_shortfalls.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 px-4 text-center text-slate-500">
                    No below-target production records in the selected period.
                  </td>
                </tr>
              ) : (
                summary.recent_shortfalls.map((rec) => {
                  const reasonText =
                    rec.shortfall_analysis?.primary_reason_text ||
                    rec.shortfall_reason_text ||
                    rec.shortfall_analysis?.primary_reason_name ||
                    '';
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-4 font-mono-num whitespace-nowrap text-slate-700">
                        {rec.production_date}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {rec.line_name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        <span className="font-medium text-slate-900">
                          {rec.stage_name || rec.machine_name || '—'}
                        </span>
                        {rec.work_allotted && (
                          <>
                            <span className="text-slate-400"> · </span>
                            <span className="text-slate-600">{rec.work_allotted}</span>
                          </>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{rec.target_qty}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{rec.actual_qty}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-rose-700">
                        -{rec.shortfall_qty}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        {rec.achievement_pct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">
                        {reasonText || (
                          <span className="text-red-700 font-semibold">Reason Pending</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusLabel status={rec.status} lightSurface />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectShortfall(rec)}
                          className="text-xs font-semibold text-[#1d4ed8] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Inspect / Update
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

const KpiCard: React.FC<{ label: string; value: string; sub: string; accent: string }> = ({
  label,
  value,
  sub,
  accent,
}) => (
  <div className="p-4 rounded-lg bg-[#0c1a36] border border-[#1a315a] flex flex-col justify-between">
    <p className="text-xs font-medium text-slate-400">{label}</p>
    <p className={`text-2xl font-bold font-mono-num mt-2 ${accent}`}>{value}</p>
    <p className="text-[11px] text-slate-400 mt-1.5 truncate">{sub}</p>
  </div>
);
