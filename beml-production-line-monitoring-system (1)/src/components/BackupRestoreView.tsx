import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  Upload,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  FolderArchive,
  FileCode2,
} from 'lucide-react';
import { api, getAuthToken } from '../api/client';
import type { BackupEntry, MasterData } from '../types';

interface BackupRestoreViewProps {
  masterData: MasterData;
  onRestored: () => void;
}

export const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({ masterData, onRestored }) => {
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [folderLabel, setFolderLabel] = useState(
    masterData.settings.backup_folder_label || 'C:\\BEML_Production_Backups\\'
  );
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{
    mode: 'server' | 'upload';
    filename?: string;
    payload?: unknown;
    label: string;
  } | null>(null);
  const [overwriteChecked, setOverwriteChecked] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Windows Offline Deployment Kit browser
  const [kitFiles, setKitFiles] = useState<Array<{ relPath: string; size: number }>>([]);
  const [selectedKitFile, setSelectedKitFile] = useState<string>('');
  const [kitContent, setKitContent] = useState<string>('');

  const loadBackups = async () => {
    try {
      const list = await api.getBackups();
      setBackups(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load backup history.');
    }
  };

  const loadKit = async () => {
    try {
      const files = await api.getOfflineKitFiles();
      setKitFiles(files);
      if (files[0] && !selectedKitFile) {
        handleSelectKitFile(files[0].relPath);
      }
    } catch {
      // Offline kit optional
    }
  };

  useEffect(() => {
    loadBackups();
    loadKit();
  }, []);

  const handleSelectKitFile = async (relPath: string) => {
    setSelectedKitFile(relPath);
    try {
      const res = await api.getOfflineKitContent(relPath);
      setKitContent(res.content);
    } catch {
      setKitContent('Unable to read file.');
    }
  };

  const handleCreateBackup = async () => {
    setCreating(true);
    setError('');
    setMessage('');
    try {
      const res = await api.createBackup(folderLabel);
      setMessage(`Backup ${res.filename} created successfully (${(res.file_size_bytes / 1024).toFixed(1)} KB).`);

      // Also offer immediate browser download to user-selected Windows folder
      const blob = new Blob([JSON.stringify(res.snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);

      await loadBackups();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup creation failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadExisting = async (filename: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/backups/download/${encodeURIComponent(filename)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download backup.');
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.format !== 'BEML_PRODUCTION_BACKUP_V1') {
          setError('Selected file is not a valid BEML production backup snapshot.');
          return;
        }
        setOverwriteChecked(false);
        setConfirmTarget({
          mode: 'upload',
          payload: parsed,
          label: file.name,
        });
      } catch {
        setError('Unable to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const executeRestore = async () => {
    if (!confirmTarget || !overwriteChecked) return;
    setRestoring(true);
    setError('');
    setMessage('');
    try {
      const res = await api.restoreBackup({
        filename: confirmTarget.mode === 'server' ? confirmTarget.filename : undefined,
        snapshotPayload: confirmTarget.mode === 'upload' ? confirmTarget.payload : undefined,
        confirmOverwrite: true,
      });
      setMessage(`${res.message} Pre-restore snapshot: ${res.safetyFile}`);
      setConfirmTarget(null);
      await loadBackups();
      onRestored();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Database restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  const downloadKitFile = () => {
    if (!selectedKitFile || !kitContent) return;
    const blob = new Blob([kitContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedKitFile.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded bg-rose-900/40 border border-rose-700 text-rose-100 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="p-4 rounded bg-emerald-900/40 border border-emerald-700 text-emerald-100 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Backup & Restore Action Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-6 rounded-lg bg-white text-slate-900 border border-slate-200 space-y-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#0c234d]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Create Database Backup Snapshot</h3>
              <p className="text-xs text-slate-600">
                Saves full production, shortfall analysis, downtime, quality, and master tables locally and downloads a copy to your chosen folder.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Backup Folder Label (Windows Archive Reference)
            </label>
            <input
              type="text"
              value={folderLabel}
              onChange={(e) => setFolderLabel(e.target.value)}
              className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-mono-num"
            />
          </div>

          <button
            type="button"
            disabled={creating}
            onClick={handleCreateBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-[#0c234d] hover:bg-[#153570] text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{creating ? 'Creating Snapshot...' : 'Backup Database & Save Copy'}</span>
          </button>
        </div>

        <div className="p-6 rounded-lg bg-white text-slate-900 border border-slate-200 space-y-4">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="w-5 h-5 text-amber-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Restore from Backup File</h3>
              <p className="text-xs text-slate-600">
                Upload a saved BEML backup JSON file or restore any local snapshot below. An automatic pre-restore safety backup is always created first to prevent accidental data loss.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Select Backup File (.json) to Restore</span>
            <input type="file" accept=".json" onChange={handleUploadFile} className="hidden" />
          </label>
        </div>
      </div>

      {/* Backup History Register */}
      <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Local Backup History ({backups.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0c234d] text-white">
                <th className="py-2.5 px-4">Backup Date</th>
                <th className="py-2.5 px-4">Filename</th>
                <th className="py-2.5 px-4">Folder Label</th>
                <th className="py-2.5 px-4">Records Included</th>
                <th className="py-2.5 px-3 text-right">Size</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No database backups created yet. Click "Backup Database &amp; Save Copy" above.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-num whitespace-nowrap">{b.created_at}</td>
                    <td className="py-2.5 px-4 font-mono-num font-medium">{b.filename}</td>
                    <td className="py-2.5 px-4 text-slate-600">{b.folder_label}</td>
                    <td className="py-2.5 px-4 font-mono-num text-slate-600">
                      Prod: {b.record_counts.production_records ?? 0} · Shortfalls:{' '}
                      {b.record_counts.production_shortfall_analysis ?? 0} · DT:{' '}
                      {b.record_counts.downtime_records ?? 0}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {(b.file_size_bytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700">{b.status}</td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => handleDownloadExisting(b.filename)}
                        className="text-[#1d4ed8] font-semibold hover:underline cursor-pointer"
                      >
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOverwriteChecked(false);
                          setConfirmTarget({
                            mode: 'server',
                            filename: b.filename,
                            label: b.filename,
                          });
                        }}
                        className="text-amber-700 font-semibold hover:underline cursor-pointer"
                      >
                        Restore
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offline Windows Deployment Kit (PostgreSQL + Flask + Angular + .bat scripts) */}
      {kitFiles.length > 0 && (
        <div className="rounded-lg bg-[#0c1a36] border border-[#1a315a] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1a315a] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <FolderArchive className="w-5 h-5 text-sky-400" />
              <div>
                <h3 className="text-sm font-bold text-white">
                  Windows 10/11 Offline Deployment Package (PostgreSQL + Flask + Angular + Batch Scripts)
                </h3>
                <p className="text-xs text-slate-400">
                  Complete PostgreSQL schema, seed data, Python Flask API, Angular integration service, and Windows startup/shutdown/backup scripts.
                </p>
              </div>
            </div>
            {selectedKitFile && (
              <button
                type="button"
                onClick={downloadKitFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Selected File</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#1a315a] max-h-96 overflow-y-auto divide-y divide-[#15284c]">
              {kitFiles.map((f) => (
                <button
                  key={f.relPath}
                  type="button"
                  onClick={() => handleSelectKitFile(f.relPath)}
                  className={`w-full text-left px-4 py-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    selectedKitFile === f.relPath
                      ? 'bg-[#173060] text-white font-semibold'
                      : 'text-slate-300 hover:bg-[#112448]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileCode2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="truncate font-mono-num">{f.relPath}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono-num shrink-0">
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                </button>
              ))}
            </div>
            <div className="lg:col-span-8 bg-[#071124] p-4 max-h-96 overflow-auto">
              <pre className="text-xs font-mono-num text-slate-200 whitespace-pre-wrap leading-relaxed">
                {kitContent || 'Select a file on the left to inspect its source code.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Restore Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-lg max-w-lg w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-slate-900">Confirm Database Restore</h3>
                <p className="text-sm text-slate-600 mt-1">
                  You are about to restore database records from{' '}
                  <strong className="font-mono-num">{confirmTarget.label}</strong>. Current tables
                  will be replaced. A pre-restore safety snapshot of your current production data
                  will automatically be saved first.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded bg-amber-50 border border-amber-200 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={overwriteChecked}
                onChange={(e) => setOverwriteChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm that I want to replace the active production database with this backup
                snapshot.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!overwriteChecked || restoring}
                onClick={executeRestore}
                className="px-4 py-2 rounded bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {restoring ? 'Restoring...' : 'Confirm & Restore Database'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
