import React, { useState } from 'react';
import { Save, Plus, Trash2, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import type { MasterData } from '../types';

interface SettingsViewProps {
  masterData: MasterData;
  demoCount: number;
  onUpdated: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  masterData,
  demoCount,
  onUpdated,
}) => {
  const [plantName, setPlantName] = useState(masterData.settings.plant_name || '');
  const [complexName, setComplexName] = useState(masterData.settings.complex_name || '');
  const [sbuName, setSbuName] = useState(masterData.settings.sbu_name || '');
  const [rolloutRef, setRolloutRef] = useState(masterData.settings.rollout_ref || '');
  const [defaultShiftId, setDefaultShiftId] = useState(masterData.settings.default_shift_id || '1');
  const [backupFolderLabel, setBackupFolderLabel] = useState(
    masterData.settings.backup_folder_label || 'C:\\BEML_Production_Backups\\'
  );
  const [warningThreshold, setWarningThreshold] = useState(
    masterData.settings.target_warning_threshold_pct || '90'
  );

  // Add Production Line
  const [newLineCode, setNewLineCode] = useState('');
  const [newLineName, setNewLineName] = useState('');
  const [newLineDesc, setNewLineDesc] = useState('');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.updateSettings({
        plant_name: plantName,
        complex_name: complexName,
        sbu_name: sbuName,
        rollout_ref: rolloutRef,
        default_shift_id: defaultShiftId,
        backup_folder_label: backupFolderLabel,
        target_warning_threshold_pct: warningThreshold,
      });
      setNotice('Application settings saved to local database.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.addProductionLine({
        line_name: newLineName.trim(),
        line_code: newLineCode.trim() || undefined,
        description: newLineDesc.trim() || undefined,
      });
      setNewLineCode('');
      setNewLineName('');
      setNewLineDesc('');
      setNotice('New model added successfully.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add model.');
    }
  };

  const handleDeleteModel = async (id: number) => {
    setError('');
    setNotice('');
    try {
      await api.deleteModel(id);
      setNotice('Model removed.');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete model.');
    }
  };

  const handleClearDemo = async () => {
    setError('');
    setNotice('');
    try {
      const res = await api.removeDemoData();
      setNotice(
        `Removed DEMO DATA: ${res.production_removed} production, ${res.downtime_removed} downtime, and ${res.quality_removed} quality sample record(s).`
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove demo data.');
    }
  };

  const handleSeedDemo = async () => {
    setError('');
    setNotice('');
    try {
      const res = await api.seedDemoData();
      setNotice(`Loaded ${res.inserted} sample DEMO DATA record(s) for testing.`);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample data.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded bg-rose-900/40 border border-rose-700 text-rose-100 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded bg-emerald-900/40 border border-emerald-700 text-emerald-100 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Plant & Application Configuration */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 p-6 rounded-lg bg-white text-slate-900 border border-slate-200 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-3">
            Plant & Dashboard Configuration
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Organization / Plant Name</label>
              <input
                type="text"
                value={plantName}
                onChange={(e) => setPlantName(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Complex Name</label>
              <input
                type="text"
                value={complexName}
                onChange={(e) => setComplexName(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SBU / Division</label>
              <input
                type="text"
                value={sbuName}
                onChange={(e) => setSbuName(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Roll Out Plan Reference</label>
              <input
                type="text"
                value={rolloutRef}
                onChange={(e) => setRolloutRef(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default Active Shift</label>
              <select
                value={defaultShiftId}
                onChange={(e) => setDefaultShiftId(e.target.value)}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Achievement Warning Threshold (%)
              </label>
              <input
                type="number"
                min={50}
                max={100}
                value={warningThreshold}
                onChange={(e) => setWarningThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Backup Folder Label
              </label>
              <input
                type="text"
                value={backupFolderLabel}
                onChange={(e) => setBackupFolderLabel(e.target.value)}
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#0c234d] hover:bg-[#163675] text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>

        {/* Right Stack: Add Model + Demo Data Control */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleAddModel}
            className="p-6 rounded-lg bg-white text-slate-900 border border-slate-200 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2.5">
              Add Model
            </h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Model Name *</label>
              <input
                type="text"
                value={newLineName}
                onChange={(e) => setNewLineName(e.target.value)}
                required
                placeholder="e.g. BH100 Dump Truck"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code (Optional)</label>
              <input
                type="text"
                value={newLineCode}
                onChange={(e) => setNewLineCode(e.target.value)}
                placeholder="Auto-generated if empty"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Scope</label>
              <input
                type="text"
                value={newLineDesc}
                onChange={(e) => setNewLineDesc(e.target.value)}
                placeholder="Optional notes"
                className="w-full px-3 py-2 rounded border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0c234d] hover:bg-[#163675] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Model</span>
            </button>

            {masterData.lines.length > 0 && (
              <div className="pt-3 mt-3 border-t border-slate-200 space-y-1.5 max-h-40 overflow-y-auto">
                <p className="text-[11px] font-semibold text-slate-500">
                  Existing Models ({masterData.lines.length})
                </p>
                {masterData.lines.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between text-xs py-1 px-2 rounded bg-slate-50 border border-slate-200"
                  >
                    <span className="font-medium text-slate-800 truncate">{l.line_name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteModel(l.id)}
                      className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                      title="Delete model"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="p-6 rounded-lg bg-[#0c1a36] border border-[#1a315a] space-y-3">
            <h3 className="text-sm font-bold text-white">DEMO DATA Management</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Currently loaded sample DEMO DATA entries:{' '}
              <strong className="font-mono-num text-amber-300">{demoCount}</strong>. Removing demo
              data deletes only sample testing transactions and keeps your saved models and monthly
              roll out documents intact.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleClearDemo}
                disabled={demoCount === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-rose-700 hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove All Demo Data</span>
              </button>
              <button
                type="button"
                onClick={handleSeedDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#1d4ed8] hover:bg-[#1e40af] text-white text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Load Sample Demo Data</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
