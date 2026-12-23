import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Factory,
  Layers,
  ClipboardList,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Upload,
  Download,
  FileText,
  Eye,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api, getAuthToken } from '../api/client';
import type { DashboardSummary, MasterData, MonthlyRolloutDocument, ProductionRecord } from '../types';
import { StatusLabel } from './StatusText';
import { PdfInlineViewer } from './PdfInlineViewer';

type PreviewKind = 'pdf' | 'image' | 'spreadsheet' | 'text' | 'other';

interface ParsedSheet {
  name: string;
  rows: string[][];
}

interface ActiveDocPreview {
  source: 'draft' | 'saved';
  docId?: number;
  title: string;
  planMonth: string;
  refNo: string;
  fileName: string;
  fileSize: number;
  kind: PreviewKind;
  blobUrl?: string;
  pdfBytes?: ArrayBuffer;
  textContent?: string;
  sheets?: ParsedSheet[];
}

function getPreviewKind(fileName: string, mimeType?: string): PreviewKind {
  const lower = (fileName || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (/\.(png|jpe?g)$/.test(lower) || mime.startsWith('image/')) return 'image';
  if (/\.(xlsx|xls|csv)$/.test(lower) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return 'spreadsheet';
  }
  if (/\.(txt|json)$/.test(lower) || mime.startsWith('text/') || mime === 'application/json') {
    return 'text';
  }
  return 'other';
}

function inferMimeFromFileName(fileName: string, fallback = 'application/octet-stream'): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  return fallback;
}

async function buildPreviewFromBlob(
  blob: Blob,
  meta: {
    source: 'draft' | 'saved';
    docId?: number;
    title: string;
    planMonth: string;
    refNo: string;
    fileName: string;
    fileSize: number;
  }
): Promise<ActiveDocPreview> {
  const kind = getPreviewKind(meta.fileName, blob.type);
  if (kind === 'pdf') {
    const pdfBytes = await blob.arrayBuffer();
    const typedBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    return {
      ...meta,
      kind,
      pdfBytes,
      blobUrl: URL.createObjectURL(typedBlob),
    };
  }
  if (kind === 'image') {
    const typedBlob = new Blob([blob], {
      type: inferMimeFromFileName(meta.fileName, blob.type || 'application/octet-stream'),
    });
    return {
      ...meta,
      kind,
      blobUrl: URL.createObjectURL(typedBlob),
    };
  }
  if (kind === 'spreadsheet') {
    const buffer = await blob.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheets: ParsedSheet[] = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      return {
        name,
        rows: matrix.slice(0, 200).map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [])),
      };
    });
    return { ...meta, kind, sheets };
  }
  if (kind === 'text') {
    const raw = await blob.text();
    let formatted = raw;
    if (meta.fileName.toLowerCase().endsWith('.json')) {
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        formatted = raw;
      }
    }
    return { ...meta, kind, textContent: formatted };
  }
  return { ...meta, kind: 'other' };
}

interface ProductionLinesViewProps {
  summary: DashboardSummary | null;
  masterData: MasterData;
  records: ProductionRecord[];
  onSelectLineForDashboard: (lineId: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const date = new Date(year, monthIdx, 1);
  if (Number.isNaN(date.getTime())) return ym;
  return date.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

export const ProductionLinesView: React.FC<ProductionLinesViewProps> = ({
  summary,
  masterData,
  records,
  onSelectLineForDashboard,
  onRefresh,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'models' | 'rollout'>('models');
  const [modelSearch, setModelSearch] = useState<string>('');

  // Add / Edit Model state
  const [newModelName, setNewModelName] = useState('');
  const [newModelCode, setNewModelCode] = useState('');
  const [newModelDesc, setNewModelDesc] = useState('');
  const [addingModel, setAddingModel] = useState(false);

  const [editingModelId, setEditingModelId] = useState<number | null>(null);
  const [editModelName, setEditModelName] = useState('');
  const [editModelCode, setEditModelCode] = useState('');
  const [editModelDesc, setEditModelDesc] = useState('');

  const [confirmDeleteModelId, setConfirmDeleteModelId] = useState<number | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Monthly Roll Out Plan Document state
  const defaultMonth = new Date().toISOString().slice(0, 7);
  const [planMonth, setPlanMonth] = useState(defaultMonth);
  const [docTitle, setDocTitle] = useState('');
  const [docRefNo, setDocRefNo] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<number | null>(null);
  const [showHistoricalPlan, setShowHistoricalPlan] = useState(false);

  // Inline document viewer state (opens right inside Saved Monthly Roll Out Plan Documents)
  const [activePreview, setActivePreview] = useState<ActiveDocPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const prevBlobUrlRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const prev = prevBlobUrlRef.current;
    if (prev && prev !== activePreview?.blobUrl) {
      URL.revokeObjectURL(prev);
    }
    prevBlobUrlRef.current = activePreview?.blobUrl;
  }, [activePreview?.blobUrl]);

  useEffect(() => {
    return () => {
      if (prevBlobUrlRef.current) {
        URL.revokeObjectURL(prevBlobUrlRef.current);
      }
    };
  }, []);

  const models = summary?.line_overview || [];
  const lowerModelQuery = modelSearch.trim().toLowerCase();
  const filteredModels = !lowerModelQuery
    ? models
    : models.filter(
        (l) =>
          (l.line_name || '').toLowerCase().includes(lowerModelQuery) ||
          (l.line_code || '').toLowerCase().includes(lowerModelQuery)
      );

  const selectedRecords = !lowerModelQuery
    ? records
    : records.filter(
        (r) =>
          (r.line_name || '').toLowerCase().includes(lowerModelQuery) ||
          (r.line_code || '').toLowerCase().includes(lowerModelQuery)
      );

  const rolloutDocs: MonthlyRolloutDocument[] = masterData.rollout_documents || [];
  const dumpersPlan = masterData.rollout_plan.filter((r) => r.category === 'DUMPERS');
  const sprinklersPlan = masterData.rollout_plan.filter((r) => r.category === 'WATER SPRINKLERS');

  const sumPlan = (items: typeof masterData.rollout_plan) =>
    items.reduce(
      (acc, i) => ({
        fgiStart: acc.fgiStart + i.fgi_start_fy,
        prodSep: acc.prodSep + i.produced_upto_sep,
        soldSep: acc.soldSep + i.sold_conv_upto_sep,
        fgiSep: acc.fgiSep + i.fgi_sep_end,
        planFy: acc.planFy + i.prodn_plan_fy,
        octPlan: acc.octPlan + i.oct_plan,
        octCum: acc.octCum + i.oct_cum,
        novPlan: acc.novPlan + i.nov_plan,
        novCum: acc.novCum + i.nov_cum,
        decPlan: acc.decPlan + i.dec_plan,
        decCum: acc.decCum + i.dec_cum,
      }),
      {
        fgiStart: 0,
        prodSep: 0,
        soldSep: 0,
        fgiSep: 0,
        planFy: 0,
        octPlan: 0,
        octCum: 0,
        novPlan: 0,
        novCum: 0,
        decPlan: 0,
        decCum: 0,
      }
    );

  const dumperSub = sumPlan(dumpersPlan);
  const sprinklerSub = sumPlan(sprinklersPlan);
  const grandTotal = sumPlan(masterData.rollout_plan);

  const handleAddModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModelName.trim()) {
      onNotify('error', 'Please enter a model name.');
      return;
    }
    setAddingModel(true);
    try {
      await api.addProductionLine({
        line_name: newModelName.trim(),
        line_code: newModelCode.trim() || undefined,
        description: newModelDesc.trim() || undefined,
      });
      setNewModelName('');
      setNewModelCode('');
      setNewModelDesc('');
      await onRefresh();
      onNotify('success', 'Model added successfully.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to add model.');
    } finally {
      setAddingModel(false);
    }
  };

  const startEditModel = (lineId: number, name: string, code: string, desc: string) => {
    setEditingModelId(lineId);
    setEditModelName(name);
    setEditModelCode(code);
    setEditModelDesc(desc);
  };

  const handleSaveEditModel = async (lineId: number) => {
    if (!editModelName.trim()) {
      onNotify('error', 'Model name cannot be empty.');
      return;
    }
    try {
      await api.updateModel(lineId, {
        line_name: editModelName.trim(),
        line_code: editModelCode.trim() || undefined,
        description: editModelDesc.trim(),
      });
      setEditingModelId(null);
      await onRefresh();
      onNotify('success', 'Model updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update model.');
    }
  };

  const handleDeleteModel = async (lineId: number) => {
    try {
      await api.deleteModel(lineId);
      setConfirmDeleteModelId(null);
      await onRefresh();
      onNotify('success', 'Model deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete model.');
    }
  };

  const handleClearAllModels = async () => {
    try {
      await api.clearAllModels();
      setConfirmClearAll(false);
      setModelSearch('');
      await onRefresh();
      onNotify('success', 'All existing models have been cleared.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to clear models.');
    }
  };

  const openFilePreviewFromLocal = async (file: File | null) => {
    setSelectedFile(file);
    if (!file) {
      if (activePreview?.source === 'draft') setActivePreview(null);
      return;
    }
    if (!docTitle.trim()) {
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (baseTitle) setDocTitle(baseTitle);
    }
    setLoadingPreview(true);
    setActiveSheetIdx(0);
    try {
      const preview = await buildPreviewFromBlob(file, {
        source: 'draft',
        title: docTitle.trim() || file.name.replace(/\.[^.]+$/, '').trim() || file.name,
        planMonth,
        refNo: docRefNo.trim(),
        fileName: file.name,
        fileSize: file.size,
      });
      setActivePreview(preview);
      window.setTimeout(() => {
        previewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } catch {
      onNotify('error', 'Selected file could not be previewed, but you can still save it.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleOpenSavedRolloutDoc = async (doc: MonthlyRolloutDocument) => {
    if (!doc.file_name) return;
    setLoadingPreview(true);
    setActiveSheetIdx(0);
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/rollout-documents/${doc.id}/download?inline=1`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Unable to open document.');
      }
      const blob = await res.blob();
      const preview = await buildPreviewFromBlob(blob, {
        source: 'saved',
        docId: doc.id,
        title: doc.title,
        planMonth: doc.plan_month,
        refNo: doc.ref_no || '',
        fileName: doc.file_name,
        fileSize: doc.file_size_bytes,
      });
      setActivePreview(preview);
      window.setTimeout(() => {
        previewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to open document.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const saveRolloutDocumentInternal = async () => {
    if (!planMonth || !docTitle.trim()) {
      onNotify('error', 'Please select a month and enter a document title.');
      return;
    }
    setUploadingDoc(true);
    try {
      const fileToSave = selectedFile;
      let fileBase64: string | undefined;
      if (fileToSave) {
        fileBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read selected file.'));
          reader.readAsDataURL(fileToSave);
        });
      }

      const created = await api.uploadRolloutDocument({
        plan_month: planMonth,
        title: docTitle.trim(),
        ref_no: docRefNo.trim() || undefined,
        notes: docNotes.trim() || undefined,
        file_name: fileToSave?.name,
        mime_type: fileToSave?.type || 'application/octet-stream',
        file_base64: fileBase64,
      });

      setDocTitle('');
      setDocRefNo('');
      setDocNotes('');
      setSelectedFile(null);
      const fileInput = document.getElementById('rollout-doc-file-input') as HTMLInputElement | null;
      if (fileInput) fileInput.value = '';
      await onRefresh();
      onNotify('success', `Roll out plan document saved for ${formatMonthLabel(planMonth)}.`);

      if (fileToSave && created?.file_name) {
        const savedPreview = await buildPreviewFromBlob(fileToSave, {
          source: 'saved',
          docId: created.id,
          title: created.title,
          planMonth: created.plan_month,
          refNo: created.ref_no || '',
          fileName: created.file_name,
          fileSize: created.file_size_bytes || fileToSave.size,
        });
        setActivePreview(savedPreview);
        window.setTimeout(() => {
          previewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      } else {
        setActivePreview(null);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to upload roll out document.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleUploadRolloutDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveRolloutDocumentInternal();
  };

  const handleDownloadRolloutDoc = async (doc: MonthlyRolloutDocument) => {
    try {
      const token = getAuthToken();
      const res = await fetch(`/api/rollout-documents/${doc.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Download failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.file_name || `${doc.title.replace(/[^a-z0-9_-]/gi, '_')}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to download document.');
    }
  };

  const handleDeleteRolloutDoc = async (id: number) => {
    try {
      await api.deleteRolloutDocument(id);
      setConfirmDeleteDocId(null);
      if (activePreview?.docId === id) {
        setActivePreview(null);
      }
      await onRefresh();
      onNotify('success', 'Monthly roll out plan document deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to delete document.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation & Model Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center p-1 rounded-lg bg-[#0c1a36] border border-[#1a315a]">
          <button
            type="button"
            onClick={() => setActiveTab('models')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'models' ? 'bg-[#2563eb] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Factory className="w-3.5 h-3.5" />
            <span>Models Overview ({models.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rollout')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'rollout' ? 'bg-[#2563eb] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Monthly Roll Out Plan ({rolloutDocs.length})</span>
          </button>
        </div>

        {activeTab === 'models' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-400">Model:</label>
            <input
              type="text"
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder="Enter model name..."
              className="w-48 px-3 py-2 rounded bg-[#0c1a36] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
            />
            {masterData.lines.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-rose-900/60 hover:bg-rose-800 border border-rose-700/60 text-rose-100 text-xs font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Models</span>
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'models' ? (
        <>
          {/* Add New Model Bar */}
          <form
            onSubmit={handleAddModel}
            className="p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Add New Model</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Enter your own model names instead of fixed lines. Code and description are optional.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs text-slate-300 mb-1">Model Name *</label>
                <input
                  type="text"
                  value={newModelName}
                  onChange={(e) => setNewModelName(e.target.value)}
                  placeholder="e.g., BH100 Dump Truck"
                  required
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Code (Optional)</label>
                <input
                  type="text"
                  value={newModelCode}
                  onChange={(e) => setNewModelCode(e.target.value)}
                  placeholder="Auto if empty"
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs text-slate-300 mb-1">Notes / Description (Optional)</label>
                <input
                  type="text"
                  value={newModelDesc}
                  onChange={(e) => setNewModelDesc(e.target.value)}
                  placeholder="Optional specification or shop note"
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={addingModel}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>{addingModel ? 'Adding...' : 'Add Model'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Per-Model Cards */}
          {filteredModels.length === 0 ? (
            <div className="p-10 rounded-lg bg-[#0c1a36] border border-[#1a315a] text-center space-y-2">
              <p className="text-sm font-semibold text-white">No models added yet</p>
              <p className="text-xs text-slate-400">
                Use the form above to enter your model names, or type a new model name directly in Production Data Entry.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredModels.map((model) => {
                const isEditing = editingModelId === model.line_id;
                const rawLine = masterData.lines.find((ml) => ml.id === model.line_id);
                return (
                  <div
                    key={model.line_id}
                    className="p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a] flex flex-col justify-between gap-4"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">Model Name</label>
                            <input
                              type="text"
                              value={editModelName}
                              onChange={(e) => setEditModelName(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded bg-[#071124] border border-[#223d6e] text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400 mb-1">Code</label>
                            <input
                              type="text"
                              value={editModelCode}
                              onChange={(e) => setEditModelCode(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded bg-[#071124] border border-[#223d6e] text-xs text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Description</label>
                          <input
                            type="text"
                            value={editModelDesc}
                            onChange={(e) => setEditModelDesc(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded bg-[#071124] border border-[#223d6e] text-xs text-white"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingModelId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-xs cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditModel(model.line_id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs text-sky-300 font-mono-num">{model.line_code}</div>
                          <h3 className="text-base font-bold text-white mt-0.5">{model.line_name}</h3>
                          <p className="text-xs text-slate-400 mt-1">
                            {rawLine?.description || model.products_label || 'User-entered model'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          <StatusLabel status={model.status} />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                startEditModel(
                                  model.line_id,
                                  model.line_name,
                                  model.line_code,
                                  rawLine?.description || ''
                                )
                              }
                              className="p-1.5 rounded bg-[#142952] hover:bg-[#1f3d7a] text-slate-200 cursor-pointer"
                              title="Edit model"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteModelId(model.line_id)}
                              className="p-1.5 rounded bg-rose-900/50 hover:bg-rose-800 text-rose-200 cursor-pointer"
                              title="Delete model"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Key Model Figures */}
                    <div className="grid grid-cols-4 gap-2 py-3 border-y border-[#172c54] text-center">
                      <div>
                        <p className="text-[11px] text-slate-400">Target</p>
                        <p className="text-sm font-bold font-mono-num text-white mt-0.5">
                          {model.target_qty}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Actual</p>
                        <p className="text-sm font-bold font-mono-num text-sky-300 mt-0.5">
                          {model.actual_qty}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Shortfall</p>
                        <p
                          className={`text-sm font-bold font-mono-num mt-0.5 ${
                            model.shortfall_qty > 0 ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {model.shortfall_qty}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Ach. %</p>
                        <p className="text-sm font-bold font-mono-num text-white mt-0.5">
                          {model.achievement_pct.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    {/* Achievement Progress Bar */}
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-slate-400">Latest Remark</span>
                        <button
                          type="button"
                          onClick={() => onSelectLineForDashboard(String(model.line_id))}
                          className="text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                        >
                          Filter Main Dashboard →
                        </button>
                      </div>
                      <p className="text-xs text-slate-300 truncate">{model.latest_remark}</p>
                      <div className="w-full h-2 rounded bg-[#071124] mt-3 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            model.achievement_pct >= 100
                              ? 'bg-emerald-500'
                              : model.achievement_pct >= 85
                              ? 'bg-sky-400'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.min(model.achievement_pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Model Shift Records Table */}
          <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Model Production Log ({selectedRecords.length} records)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0c234d] text-white">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Model</th>
                    <th className="py-2.5 px-4">Stages / Work Allotted</th>
                    <th className="py-2.5 px-4">Shift</th>
                    <th className="py-2.5 px-3 text-right">Target</th>
                    <th className="py-2.5 px-3 text-right">Actual</th>
                    <th className="py-2.5 px-3 text-right">Shortfall</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selectedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-slate-500">
                        No production records logged for this model yet.
                      </td>
                    </tr>
                  ) : (
                    selectedRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono-num whitespace-nowrap">{r.production_date}</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{r.line_name}</td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {r.stage_name || r.machine_name || '—'}
                          {r.work_allotted && (
                            <>
                              <span className="text-slate-400"> · </span>
                              <span className="text-slate-600">{r.work_allotted}</span>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 px-4">{r.shift_code}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{r.target_qty}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{r.actual_qty}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-rose-700">
                          {r.shortfall_qty}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusLabel status={r.status} lightSurface />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Monthly Roll Out Plan Document Management */
        <div className="space-y-6">
          {/* Add Monthly Roll Out Plan Document Form */}
          <form
            onSubmit={handleUploadRolloutDoc}
            className="p-5 rounded-lg bg-[#0c1a36] border border-[#1a315a] space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-400" />
                <span>Add Monthly Roll Out Plan Document</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Upload and organize a new roll out plan document for any month yourself (PDF, Excel, CSV, TXT, JSON, or image — stored locally offline).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Month &amp; Year *</label>
                <input
                  type="month"
                  value={planMonth}
                  onChange={(e) => setPlanMonth(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs text-slate-300 mb-1">Document Title *</label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., January 2027 Roll Out Plan"
                  required
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Reference No. (Optional)</label>
                <input
                  type="text"
                  value={docRefNo}
                  onChange={(e) => setDocRefNo(e.target.value)}
                  placeholder="e.g., PPP /GC-111"
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs text-slate-300 mb-1">Attach Document File (Optional, max 10 MB)</label>
                <input
                  id="rollout-doc-file-input"
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv,.txt,.json,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    void openFilePreviewFromLocal(e.target.files?.[0] || null);
                  }}
                  className="w-full px-3 py-1.5 rounded bg-[#071124] border border-[#223d6e] text-xs text-slate-200 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-[#2563eb] file:text-white file:text-xs file:font-medium hover:file:bg-[#1d4ed8]"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-xs text-slate-300 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Summary or key revisions for this month"
                  className="w-full px-3 py-2 rounded bg-[#071124] border border-[#223d6e] text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  <span>{uploadingDoc ? 'Saving...' : 'Save Document'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Saved Monthly Roll Out Plan Documents List */}
          <div className="rounded-lg bg-white text-slate-900 border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-[#0c234d] text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">Saved Monthly Roll Out Plan Documents ({rolloutDocs.length})</h3>
                <p className="text-xs text-sky-200 mt-0.5">
                  Every monthly plan document you add is stored persistently in your local database.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                    <th className="py-2.5 px-4 font-semibold">Month</th>
                    <th className="py-2.5 px-4 font-semibold">Document Title</th>
                    <th className="py-2.5 px-4 font-semibold">Ref. No.</th>
                    <th className="py-2.5 px-4 font-semibold">Attached File</th>
                    <th className="py-2.5 px-4 font-semibold">Notes</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activePreview?.source === 'draft' && (
                    <tr className="bg-sky-50 border-b border-sky-200">
                      <td className="py-2.5 px-4 font-semibold text-[#0c234d] whitespace-nowrap">
                        {formatMonthLabel(planMonth)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {docTitle.trim() || activePreview.title}
                        <span className="ml-2 text-[10px] font-semibold text-amber-700">
                          (Unsaved Preview)
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-slate-600">{docRefNo.trim() || '—'}</td>
                      <td className="py-2.5 px-4 text-sky-800">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[220px]">{activePreview.fileName}</span>
                          <span className="text-[10px] text-slate-500">({formatBytes(activePreview.fileSize)})</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">{docNotes.trim() || '—'}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={uploadingDoc}
                            onClick={() => {
                              void saveRolloutDocumentInternal();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                          >
                            <Plus className="w-3 h-3" />
                            <span>{uploadingDoc ? 'Saving...' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedFile(null);
                              setActivePreview(null);
                              const fileInput = document.getElementById('rollout-doc-file-input') as HTMLInputElement | null;
                              if (fileInput) fileInput.value = '';
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {rolloutDocs.length === 0 && activePreview?.source !== 'draft' ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                        No monthly roll out plan documents uploaded yet. Use the form above to add one for any month.
                      </td>
                    </tr>
                  ) : (
                    rolloutDocs.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-semibold text-[#0c234d] whitespace-nowrap">
                          {formatMonthLabel(doc.plan_month)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{doc.title}</td>
                        <td className="py-2.5 px-4 font-mono-num text-slate-600">{doc.ref_no || '—'}</td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {doc.file_name ? (
                            <button
                              type="button"
                              onClick={() => handleOpenSavedRolloutDoc(doc)}
                              className="inline-flex items-center gap-1.5 text-sky-700 hover:text-[#0c234d] hover:underline cursor-pointer text-left"
                              title="Click to open document"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[220px] font-medium">{doc.file_name}</span>
                              <span className="text-[10px] text-slate-400">({formatBytes(doc.file_size_bytes)})</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">Notes only</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">{doc.notes || '—'}</td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {doc.file_name && (
                              <button
                                type="button"
                                onClick={() => handleOpenSavedRolloutDoc(doc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View</span>
                              </button>
                            )}
                            {doc.file_name && (
                              <button
                                type="button"
                                onClick={() => handleDownloadRolloutDoc(doc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0c234d] hover:bg-[#143570] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(doc.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Embedded Document Viewer inside Saved Monthly Roll Out Plan Documents */}
            {(loadingPreview || activePreview) && (
              <div ref={previewCardRef} className="border-t-2 border-[#0c234d] bg-slate-50">
                <div className="px-5 py-3 bg-[#102347] text-white flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-sky-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {loadingPreview
                          ? 'Opening document...'
                          : `${activePreview?.fileName} — ${
                              activePreview?.source === 'draft'
                                ? docTitle.trim() || activePreview.title
                                : activePreview?.title
                            }`}
                      </p>
                      {activePreview && (
                        <p className="text-[11px] text-sky-200">
                          {formatMonthLabel(
                            activePreview.source === 'draft' ? planMonth : activePreview.planMonth
                          )}
                          {(activePreview.source === 'draft' ? docRefNo.trim() : activePreview.refNo)
                            ? ` · Ref: ${
                                activePreview.source === 'draft' ? docRefNo.trim() : activePreview.refNo
                              }`
                            : ''}
                          {activePreview.fileSize ? ` · ${formatBytes(activePreview.fileSize)}` : ''}
                          {activePreview.source === 'draft' ? ' · Selected file preview (click Save Document to keep)' : ' · Saved locally'}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {activePreview?.source === 'draft' && (
                      <button
                        type="button"
                        disabled={uploadingDoc}
                        onClick={() => {
                          void saveRolloutDocumentInternal();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{uploadingDoc ? 'Saving...' : 'Save Document'}</span>
                      </button>
                    )}
                    {activePreview?.source === 'saved' && activePreview.docId && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetDoc = rolloutDocs.find((d) => d.id === activePreview.docId);
                          if (targetDoc) void handleDownloadRolloutDoc(targetDoc);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActivePreview(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Close</span>
                    </button>
                  </div>
                </div>

                <div className="p-4">
                  {loadingPreview ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Loading document preview...
                    </div>
                  ) : activePreview?.kind === 'pdf' && activePreview.pdfBytes ? (
                    <PdfInlineViewer
                      data={activePreview.pdfBytes}
                      fileName={activePreview.fileName}
                      fallbackBlobUrl={activePreview.blobUrl}
                    />
                  ) : activePreview?.kind === 'image' && activePreview.blobUrl ? (
                    <div className="flex justify-center bg-white border border-slate-200 rounded p-4 overflow-auto max-h-[640px]">
                      <img
                        src={activePreview.blobUrl}
                        alt={activePreview.fileName}
                        className="max-w-full h-auto rounded"
                      />
                    </div>
                  ) : activePreview?.kind === 'spreadsheet' && activePreview.sheets ? (
                    <div className="space-y-3">
                      {activePreview.sheets.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activePreview.sheets.map((s, idx) => (
                            <button
                              key={s.name}
                              type="button"
                              onClick={() => setActiveSheetIdx(idx)}
                              className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                                activeSheetIdx === idx
                                  ? 'bg-[#0c234d] text-white'
                                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {s.name}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="overflow-auto max-h-[560px] border border-slate-300 rounded bg-white">
                        {(() => {
                          const sheet = activePreview.sheets[activeSheetIdx] || activePreview.sheets[0];
                          if (!sheet || sheet.rows.length === 0) {
                            return (
                              <div className="p-6 text-center text-xs text-slate-500">
                                This sheet is empty.
                              </div>
                            );
                          }
                          return (
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                                  {sheet.rows[0].map((header, i) => (
                                    <th key={i} className="py-2 px-3 font-semibold border-r border-slate-200 whitespace-nowrap">
                                      {header || `Col ${i + 1}`}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {sheet.rows.slice(1).map((row, rIdx) => (
                                  <tr key={rIdx} className="hover:bg-slate-50">
                                    {sheet.rows[0].map((_, cIdx) => (
                                      <td key={cIdx} className="py-1.5 px-3 border-r border-slate-100 whitespace-nowrap text-slate-700">
                                        {row[cIdx] ?? ''}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          );
                        })()}
                      </div>
                    </div>
                  ) : activePreview?.kind === 'text' ? (
                    <pre className="p-4 rounded border border-slate-300 bg-white text-xs text-slate-800 font-mono-num overflow-auto max-h-[560px] whitespace-pre-wrap">
                      {activePreview.textContent}
                    </pre>
                  ) : (
                    <div className="p-8 text-center text-xs text-slate-600 bg-white border border-slate-200 rounded">
                      Inline preview is not available for this file type. Use the Download button to open it on your computer.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Historical Reference (Oct, Nov, Dec 2026) */}
          {masterData.rollout_plan.length > 0 && (
            <div className="rounded-lg bg-[#0c1a36] border border-[#1a315a] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowHistoricalPlan((v) => !v)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#102347] cursor-pointer transition-colors"
              >
                <div>
                  <span className="text-sm font-bold text-white">
                    Historical Reference — Oct, Nov, Dec 2026 (REF: PPP /GC-110)
                  </span>
                  <span className="block text-xs text-slate-400 mt-0.5">
                    Click to {showHistoricalPlan ? 'hide' : 'view'} the original baseline Roll Out Plan &amp; Body Stock tables
                  </span>
                </div>
                {showHistoricalPlan ? (
                  <ChevronUp className="w-4 h-4 text-sky-300" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-sky-300" />
                )}
              </button>

              {showHistoricalPlan && (
                <div className="p-4 bg-white text-slate-900 space-y-6 border-t border-[#1a315a]">
                  <div className="overflow-x-auto border border-slate-200 rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-800 border-b border-slate-300">
                          <th className="py-2.5 px-3 font-semibold">SL</th>
                          <th className="py-2.5 px-3 font-semibold">Model &amp; Technical Specification</th>
                          <th className="py-2.5 px-2 text-right font-semibold">FGI 1.4.26</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Prod upto Sep 26</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Sold/CONV Sep 26</th>
                          <th className="py-2.5 px-2 text-right font-semibold">FGI 30.09.26</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Plan 26-27</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Oct Plan</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Oct Cum</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Nov Plan</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Nov Cum</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Dec Plan</th>
                          <th className="py-2.5 px-2 text-right font-semibold">Dec Cum</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        <tr className="bg-slate-200/80 font-bold text-[#0c234d]">
                          <td colSpan={13} className="py-2 px-3">DUMPERS</td>
                        </tr>
                        {dumpersPlan.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono-num text-slate-600">{row.sl_no}</td>
                            <td className="py-2 px-3">
                              <span className="font-semibold text-slate-900">{row.model_code}</span>
                              <span className="text-slate-500"> — {row.description}</span>
                            </td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.fgi_start_fy || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.produced_upto_sep || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.sold_conv_upto_sep || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.fgi_sep_end || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num font-semibold text-[#0c234d]">{row.prodn_plan_fy || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.oct_plan || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.oct_cum || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.nov_plan || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.nov_cum || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.dec_plan || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.dec_cum || '—'}</td>
                          </tr>
                        ))}
                        <tr className="bg-sky-50 font-bold text-slate-900">
                          <td colSpan={2} className="py-2 px-3">Sub Total — Dumpers</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.fgiStart}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.prodSep}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.soldSep}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.fgiSep}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.planFy}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.octPlan}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.octCum}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.novPlan}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.novCum}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.decPlan}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{dumperSub.decCum}</td>
                        </tr>
                        <tr className="bg-slate-200/80 font-bold text-[#0c234d]">
                          <td colSpan={13} className="py-2 px-3">WATER SPRINKLERS</td>
                        </tr>
                        {sprinklersPlan.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono-num text-slate-600">{row.sl_no}</td>
                            <td className="py-2 px-3">
                              <span className="font-semibold text-slate-900">{row.model_code}</span>
                              <span className="text-slate-500"> — {row.description}</span>
                            </td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.fgi_start_fy || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.produced_upto_sep || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.sold_conv_upto_sep || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.fgi_sep_end || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num font-semibold text-[#0c234d]">{row.prodn_plan_fy || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.oct_plan || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.oct_cum || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.nov_plan || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.nov_cum || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.dec_plan || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono-num">{row.dec_cum || '—'}</td>
                          </tr>
                        ))}
                        <tr className="bg-sky-50 font-bold text-slate-900">
                          <td colSpan={2} className="py-2 px-3">Sub Total — Water Sprinklers</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.fgiStart}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.prodSep}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.soldSep}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.fgiSep}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.planFy}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.octPlan}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.octCum}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.novPlan}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.novCum}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.decPlan}</td>
                          <td className="py-2 px-2 text-right font-mono-num">{sprinklerSub.decCum}</td>
                        </tr>
                        <tr className="bg-[#0c234d] text-white font-bold">
                          <td colSpan={2} className="py-2.5 px-3">Total — Truck Mining (SBU Mining-MC)</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.fgiStart}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.prodSep}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.soldSep}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.fgiSep}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.planFy}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.octPlan}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.octCum}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.novPlan}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.novCum}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.decPlan}</td>
                          <td className="py-2.5 px-2 text-right font-mono-num">{grandTotal.decCum}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {masterData.body_stock.length > 0 && (
                    <div className="border border-slate-200 rounded overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#0c234d]" />
                        <h4 className="text-xs font-bold text-slate-900">Body Stock Status (Section 3 — PPP /GC-110)</h4>
                      </div>
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                            <th className="py-2 px-4">Model</th>
                            <th className="py-2 px-4">Body Type</th>
                            <th className="py-2 px-4">Part Number</th>
                            <th className="py-2 px-3 text-right">Struck (CUM)</th>
                            <th className="py-2 px-3 text-right">Heap (CUM)</th>
                            <th className="py-2 px-3 text-right">Stock</th>
                            <th className="py-2 px-4">Status Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {masterData.body_stock.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50">
                              <td className="py-2 px-4 font-semibold">{b.model_code}</td>
                              <td className="py-2 px-4">{b.body_type}</td>
                              <td className="py-2 px-4 font-mono-num text-slate-700">{b.part_number}</td>
                              <td className="py-2 px-3 text-right font-mono-num">{b.struck_cum}</td>
                              <td className="py-2 px-3 text-right font-mono-num">{b.heap_cum}</td>
                              <td className="py-2 px-3 text-right font-mono-num font-bold text-[#0c234d]">{b.stock_qty}</td>
                              <td className="py-2 px-4 text-slate-600">{b.status_notes}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal — Delete Single Model */}
      {confirmDeleteModelId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl">
            <h4 className="text-base font-bold text-slate-900">Delete Model?</h4>
            <p className="text-xs text-slate-600">
              Deleting this model will also remove its linked production, quality, and assemble incident entries. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteModelId(null)}
                className="px-4 py-2 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteModel(confirmDeleteModelId)}
                className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete Model
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal — Clear All Models */}
      {confirmClearAll && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl">
            <h4 className="text-base font-bold text-slate-900">Clear All Models?</h4>
            <p className="text-xs text-slate-600">
              This will remove all existing models and linked shift records so you can start completely fresh with your own model names.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-4 py-2 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAllModels}
                className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal — Delete Roll Out Document */}
      {confirmDeleteDocId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl">
            <h4 className="text-base font-bold text-slate-900">Delete Monthly Roll Out Document?</h4>
            <p className="text-xs text-slate-600">
              This will permanently remove this monthly document record and its attached file.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDocId(null)}
                className="px-4 py-2 rounded border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteRolloutDoc(confirmDeleteDocId)}
                className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
