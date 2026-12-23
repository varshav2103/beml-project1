import type {
  AppSettings,
  AuthState,
  BackupEntry,
  DashboardSummary,
  DowntimeRecord,
  MasterData,
  MonthlyRolloutDocument,
  ProductionRecord,
  QualityRecord,
} from '../types';

// Session token held strictly in JS memory (never persisted to localStorage/sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export interface HealthResponse {
  status: string;
  database: string;
  engine: string;
  total_lines: number;
  timestamp: string;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/health'),

  getAuthStatus: () => request<AuthState>('/api/auth/status'),

  setupAdmin: (payload: { username: string; full_name: string; password: string }) =>
    request<{ token: string; user: NonNullable<AuthState['user']> }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { username: string; password: string }) =>
    request<{ token: string; user: NonNullable<AuthState['user']> }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getMasterData: () => request<MasterData>('/api/master-data'),

  getDashboard: (filters: { line_id?: string; model_name?: string; shift_id?: string; date_from?: string; date_to?: string } = {}) => {
    const q = new URLSearchParams();
    if (filters.line_id) q.set('line_id', filters.line_id);
    if (filters.model_name) q.set('model_name', filters.model_name);
    if (filters.shift_id) q.set('shift_id', filters.shift_id);
    if (filters.date_from) q.set('date_from', filters.date_from);
    if (filters.date_to) q.set('date_to', filters.date_to);
    const qs = q.toString();
    return request<DashboardSummary>(`/api/dashboard${qs ? `?${qs}` : ''}`);
  },

  getProductionRecords: (
    filters: {
      line_id?: string;
      product_id?: string;
      shift_id?: string;
      reason_id?: string;
      status?: string;
      date_from?: string;
      date_to?: string;
      search?: string;
      shortfall_only?: boolean;
    } = {}
  ) => {
    const q = new URLSearchParams();
    if (filters.line_id) q.set('line_id', filters.line_id);
    if (filters.product_id) q.set('product_id', filters.product_id);
    if (filters.shift_id) q.set('shift_id', filters.shift_id);
    if (filters.reason_id) q.set('reason_id', filters.reason_id);
    if (filters.status) q.set('status', filters.status);
    if (filters.date_from) q.set('date_from', filters.date_from);
    if (filters.date_to) q.set('date_to', filters.date_to);
    if (filters.search) q.set('search', filters.search);
    if (filters.shortfall_only) q.set('shortfall_only', 'true');
    const qs = q.toString();
    return request<ProductionRecord[]>(`/api/production-records${qs ? `?${qs}` : ''}`);
  },

  createProductionRecord: (payload: Record<string, unknown>) =>
    request<ProductionRecord>('/api/production-records', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProductionRecord: (id: number, payload: Record<string, unknown>) =>
    request<ProductionRecord>(`/api/production-records/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProductionRecord: (id: number) =>
    request<{ ok: boolean; deletedId: number }>(`/api/production-records/${id}`, {
      method: 'DELETE',
    }),

  updateShortfallAnalysis: (recordId: number, payload: Record<string, unknown>) =>
    request<ProductionRecord>(`/api/shortfalls/${recordId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getDowntimeRecords: (filters: { line_id?: string; date_from?: string; date_to?: string } = {}) => {
    const q = new URLSearchParams();
    if (filters.line_id) q.set('line_id', filters.line_id);
    if (filters.date_from) q.set('date_from', filters.date_from);
    if (filters.date_to) q.set('date_to', filters.date_to);
    const qs = q.toString();
    return request<DowntimeRecord[]>(`/api/downtime${qs ? `?${qs}` : ''}`);
  },

  createDowntimeRecord: (payload: Record<string, unknown>) =>
    request<DowntimeRecord>('/api/downtime', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDowntimeRecord: (id: number, payload: Record<string, unknown>) =>
    request<{ ok: boolean; id: number }>(`/api/downtime/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteDowntimeRecord: (id: number) =>
    request<{ ok: boolean }>(`/api/downtime/${id}`, { method: 'DELETE' }),

  getQualityRecords: (filters: { line_id?: string; date_from?: string; date_to?: string } = {}) => {
    const q = new URLSearchParams();
    if (filters.line_id) q.set('line_id', filters.line_id);
    if (filters.date_from) q.set('date_from', filters.date_from);
    if (filters.date_to) q.set('date_to', filters.date_to);
    const qs = q.toString();
    return request<QualityRecord[]>(`/api/quality${qs ? `?${qs}` : ''}`);
  },

  createQualityRecord: (payload: Record<string, unknown>) =>
    request<{ ok: boolean; id: number }>('/api/quality', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteQualityRecord: (id: number) =>
    request<{ ok: boolean }>(`/api/quality/${id}`, { method: 'DELETE' }),

  getBackups: () => request<BackupEntry[]>('/api/backups'),

  createBackup: (folderLabel: string) =>
    request<BackupEntry & { snapshot: unknown }>('/api/backups/create', {
      method: 'POST',
      body: JSON.stringify({ folder_label: folderLabel }),
    }),

  restoreBackup: (payload: { filename?: string; snapshotPayload?: unknown; confirmOverwrite: boolean }) =>
    request<{ ok: boolean; message: string; safetyFile: string }>('/api/backups/restore', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSettings: (settings: Partial<AppSettings>) =>
    request<{ ok: boolean }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  addProductionLine: (payload: { line_code?: string; line_name: string; description?: string }) =>
    request<{ id: number; line_code: string; line_name: string }>('/api/master-data/lines', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateModel: (id: number, payload: { line_code?: string; line_name: string; description?: string }) =>
    request<{ id: number; line_code: string; line_name: string }>(`/api/master-data/lines/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteModel: (id: number) =>
    request<{ ok: boolean }>(`/api/master-data/lines/${id}`, { method: 'DELETE' }),

  clearAllModels: () =>
    request<{ ok: boolean; removed: number }>('/api/master-data/lines', { method: 'DELETE' }),

  uploadRolloutDocument: (payload: {
    plan_month: string;
    title: string;
    ref_no?: string;
    notes?: string;
    file_name?: string;
    mime_type?: string;
    file_base64?: string;
  }) =>
    request<MonthlyRolloutDocument>('/api/rollout-documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteRolloutDocument: (id: number) =>
    request<{ ok: boolean }>(`/api/rollout-documents/${id}`, { method: 'DELETE' }),

  removeDemoData: () =>
    request<{ ok: boolean; production_removed: number; downtime_removed: number; quality_removed: number }>(
      '/api/demo-data',
      { method: 'DELETE' }
    ),

  seedDemoData: () => request<{ ok: boolean; inserted: number }>('/api/demo-data/seed', { method: 'POST' }),

  getOfflineKitFiles: () => request<Array<{ relPath: string; size: number }>>('/api/offline-kit/files'),

  getOfflineKitContent: (relPath: string) =>
    request<{ relPath: string; content: string }>(`/api/offline-kit/content?path=${encodeURIComponent(relPath)}`),
};
