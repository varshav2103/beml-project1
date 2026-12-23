import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Factory,
  ClipboardPlus,
  History,
  AlertTriangle,
  Clock,
  ShieldCheck,
  FileBarChart2,
  DatabaseBackup,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { api, setAuthToken, type HealthResponse } from './api/client';
import { BackupRestoreView } from './components/BackupRestoreView';
import { DowntimeView } from './components/DowntimeView';
import { LoginView } from './components/LoginView';
import { MainDashboard } from './components/MainDashboard';
import { ProductionEntryForm } from './components/ProductionEntryForm';
import { ProductionHistoryView } from './components/ProductionHistoryView';
import { ProductionLinesView } from './components/ProductionLinesView';
import { QualityView } from './components/QualityView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { ShortfallAnalysisView } from './components/ShortfallAnalysisView';
import type {
  AuthState,
  DashboardSummary,
  DowntimeRecord,
  MasterData,
  NavPage,
  ProductionRecord,
  QualityRecord,
} from './types';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Main Dashboard', icon: LayoutDashboard },
  { id: 'lines', label: 'Models', icon: Factory },
  { id: 'entry', label: 'Production Data Entry', icon: ClipboardPlus },
  { id: 'history', label: 'Production History', icon: History },
  { id: 'shortfall', label: 'Target Not Achieved Analysis', icon: AlertTriangle },
  { id: 'downtime', label: 'Downtime Management', icon: Clock },
  { id: 'quality', label: 'Quality Management', icon: ShieldCheck },
  { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart2 },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
  { id: 'settings', label: 'Application Settings', icon: Settings },
];

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [masterData, setMasterData] = useState<MasterData | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [records, setRecords] = useState<ProductionRecord[]>([]);
  const [downtimeRecords, setDowntimeRecords] = useState<DowntimeRecord[]>([]);
  const [qualityRecords, setQualityRecords] = useState<QualityRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  }, []);

  const [dashboardFilters, setDashboardFilters] = useState({
    line_id: '',
    model_name: '',
    shift_id: '',
    date_from: '',
    date_to: '',
  });

  const [editingRecord, setEditingRecord] = useState<ProductionRecord | null>(null);
  const [selectedShortfallId, setSelectedShortfallId] = useState<number | null>(null);

  // Initial health & auth check
  useEffect(() => {
    const init = async () => {
      try {
        const [h, a] = await Promise.all([api.getHealth(), api.getAuthStatus()]);
        setHealth(h);
        setAuthState(a);
      } catch {
        setHealth({
          status: 'offline',
          database: 'disconnected',
          engine: 'Unavailable',
          total_lines: 0,
          timestamp: new Date().toISOString(),
        });
        setAuthState({
          needsSetup: false,
          authenticated: false,
          envPasscodeConfigured: false,
          user: null,
        });
      }
    };
    init();
  }, []);

  const refreshAllData = useCallback(
    async (overrideFilters?: typeof dashboardFilters) => {
      const f = overrideFilters || dashboardFilters;
      setLoadingData(true);
      setGlobalError('');
      try {
        const [h, md, dash, prods, dts, quals] = await Promise.all([
          api.getHealth(),
          api.getMasterData(),
          api.getDashboard(f),
          api.getProductionRecords(),
          api.getDowntimeRecords(),
          api.getQualityRecords(),
        ]);
        setHealth(h);
        setMasterData(md);
        setSummary(dash);
        setRecords(prods);
        setDowntimeRecords(dts);
        setQualityRecords(quals);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load production data.';
        if (msg.toLowerCase().includes('authentication') || msg.toLowerCase().includes('session')) {
          setAuthToken(null);
          setAuthState((prev) => (prev ? { ...prev, authenticated: false, user: null } : prev));
        } else {
          setGlobalError(msg);
        }
      } finally {
        setLoadingData(false);
      }
    },
    [dashboardFilters]
  );

  useEffect(() => {
    if (authState?.authenticated) {
      refreshAllData();
    }
  }, [authState?.authenticated, refreshAllData]);

  const handleFilterChange = (next: typeof dashboardFilters) => {
    setDashboardFilters(next);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setAuthState((prev) => (prev ? { ...prev, authenticated: false, user: null } : prev));
  };

  const handleRemoveDemoData = async () => {
    try {
      await api.removeDemoData();
      await refreshAllData();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to clear demo data.');
    }
  };

  if (!authState) {
    return (
      <div className="min-h-screen bg-[#071124] flex items-center justify-center text-slate-300 text-sm">
        Connecting to local BEML Production Server...
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <LoginView
        authState={authState}
        dbConnected={health?.database === 'connected'}
        onAuthenticated={(user) => {
          setAuthState({
            needsSetup: false,
            authenticated: true,
            envPasscodeConfigured: authState.envPasscodeConfigured,
            user,
          });
        }}
      />
    );
  }

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const activeShiftObj = masterData?.shifts.find(
    (s) => String(s.id) === (dashboardFilters.shift_id || masterData.settings.default_shift_id)
  );
  const selectedLineObj = masterData?.lines.find((l) => String(l.id) === dashboardFilters.line_id);
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activePage)!;

  return (
    <div className="min-h-screen bg-[#071124] text-slate-100 flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#09152b] border-r border-[#182e57] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-[#182e57] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-[#1d4ed8] flex items-center justify-center text-white shrink-0">
              <Factory className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">BEML Mining-MC</p>
              <p className="text-[11px] text-sky-300 truncate">Mysore Complex</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const pendingShortfalls =
              item.id === 'shortfall' ? summary?.kpis.pending_reason_count || 0 : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePage(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1b3a73] text-white font-semibold'
                    : 'text-slate-300 hover:bg-[#102246] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {pendingShortfalls > 0 && (
                  <span className="font-mono-num text-[11px] font-bold text-rose-400 shrink-0">
                    {pendingShortfalls}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#182e57] space-y-3 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{authState.user?.full_name}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {authState.user?.username} · {authState.user?.role}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded bg-[#112448] hover:bg-[#193366] text-slate-200 text-xs font-medium cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock / Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Executive Dashboard Header (Required Elements) */}
        <header className="sticky top-0 z-30 bg-[#09152b]/95 backdrop-blur border-b border-[#182e57] px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-1.5 rounded bg-[#102246] text-slate-200"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
                  BEML PRODUCTION LINE MONITORING SYSTEM
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400 mt-0.5">
                  <span className="text-sky-300 font-medium">{activeNavMeta.label}</span>
                  <span>·</span>
                  <span className="font-mono-num">Date: {todayFormatted}</span>
                  <span>·</span>
                  <span>Shift: {activeShiftObj?.shift_name || 'Shift A (Morning)'}</span>
                  <span>·</span>
                  <span className="font-mono-num">
                    Models: {masterData?.lines.length ?? health?.total_lines ?? 0}
                  </span>
                  <span>·</span>
                  <span>
                    Selected:{' '}
                    {dashboardFilters.model_name.trim() ||
                      (selectedLineObj ? selectedLineObj.line_name : 'All Models')}
                  </span>
                </div>
              </div>
            </div>

            {/* Real Application & Database Connection Status */}
            <div className="flex items-center gap-4 text-xs shrink-0">
              <div className="text-right">
                <div className="text-[11px] text-slate-400">Application Status</div>
                <div className="font-semibold text-emerald-400">
                  {health?.status === 'online' ? 'Online (Localhost)' : 'Checking'}
                </div>
              </div>
              <div className="h-7 w-px bg-[#1b3563]" />
              <div className="text-right">
                <div className="text-[11px] text-slate-400">Database Status</div>
                <div
                  className={`font-semibold ${
                    health?.database === 'connected' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {health?.database === 'connected' ? 'Connected (Local SQL)' : 'Disconnected'}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          {globalError && (
            <div className="mb-5 p-3.5 rounded bg-rose-900/40 border border-rose-700 text-rose-100 text-xs">
              {globalError}
            </div>
          )}

          {notice && (
            <div
              className={`mb-5 p-3.5 rounded border text-xs flex items-center justify-between gap-3 ${
                notice.type === 'success'
                  ? 'bg-emerald-900/40 border-emerald-700 text-emerald-100'
                  : 'bg-rose-900/40 border-rose-700 text-rose-100'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!masterData ? (
            <div className="p-8 rounded-lg bg-[#0c1a36] border border-[#1a315a] text-sm text-slate-300">
              Loading BEML Mysore Complex production data...
            </div>
          ) : (
            <>
              {activePage === 'dashboard' && (
                <MainDashboard
                  summary={summary}
                  masterData={masterData}
                  loading={loadingData}
                  filters={dashboardFilters}
                  onFilterChange={handleFilterChange}
                  onNavigate={(p) => {
                    if (p === 'entry') setEditingRecord(null);
                    setActivePage(p);
                  }}
                  onInspectShortfall={(rec) => {
                    setSelectedShortfallId(rec.id);
                    setActivePage('shortfall');
                  }}
                  onRemoveDemoData={handleRemoveDemoData}
                />
              )}

              {activePage === 'lines' && (
                <ProductionLinesView
                  summary={summary}
                  masterData={masterData}
                  records={records}
                  onSelectLineForDashboard={(lineId) => {
                    const matched = masterData.lines.find((l) => String(l.id) === lineId);
                    handleFilterChange({
                      ...dashboardFilters,
                      line_id: lineId,
                      model_name: matched ? matched.line_name : '',
                    });
                    setActivePage('dashboard');
                  }}
                  onRefresh={async () => {
                    await refreshAllData();
                  }}
                  onNotify={showNotice}
                />
              )}

              {activePage === 'entry' && (
                <ProductionEntryForm
                  masterData={masterData}
                  editingRecord={editingRecord}
                  onSaved={() => {
                    setEditingRecord(null);
                    refreshAllData();
                  }}
                  onCancelEdit={() => {
                    setEditingRecord(null);
                    setActivePage('history');
                  }}
                />
              )}

              {activePage === 'history' && (
                <ProductionHistoryView
                  records={records}
                  masterData={masterData}
                  onEdit={(rec) => {
                    setEditingRecord(rec);
                    setActivePage('entry');
                  }}
                  onInspectShortfall={(rec) => {
                    setSelectedShortfallId(rec.id);
                    setActivePage('shortfall');
                  }}
                  onDeleted={() => refreshAllData()}
                />
              )}

              {activePage === 'shortfall' && (
                <ShortfallAnalysisView
                  records={records}
                  masterData={masterData}
                  selectedRecordId={selectedShortfallId}
                  onSelectRecordId={setSelectedShortfallId}
                  onUpdated={() => refreshAllData()}
                />
              )}

              {activePage === 'downtime' && (
                <DowntimeView
                  records={downtimeRecords}
                  masterData={masterData}
                  onChanged={() => refreshAllData()}
                />
              )}

              {activePage === 'quality' && (
                <QualityView
                  records={qualityRecords}
                  masterData={masterData}
                  onChanged={() => refreshAllData()}
                />
              )}

              {activePage === 'reports' && (
                <ReportsView
                  records={records}
                  downtimeRecords={downtimeRecords}
                  qualityRecords={qualityRecords}
                  masterData={masterData}
                />
              )}

              {activePage === 'backup' && (
                <BackupRestoreView
                  masterData={masterData}
                  onRestored={() => refreshAllData()}
                />
              )}

              {activePage === 'settings' && (
                <SettingsView
                  masterData={masterData}
                  demoCount={summary?.kpis.demo_records_count || 0}
                  onUpdated={() => refreshAllData()}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
