export type ShortfallStatus =
  | 'Target Achieved'
  | 'Target Not Achieved'
  | 'Reason Pending'
  | 'Under Investigation'
  | 'Corrective Action in Progress'
  | 'Resolved';

export type ResolutionStatus =
  | 'Open'
  | 'Under Investigation'
  | 'Corrective Action in Progress'
  | 'Resolved';

export type WorkCompletionStatus = 'Completed' | 'Not Completed';

export interface ProductionLine {
  id: number;
  line_code: string;
  line_name: string;
  complex_name: string;
  sbu_name: string;
  description: string;
  is_active: number;
}

export interface Machine {
  id: number;
  line_id: number;
  machine_code: string;
  machine_name: string;
  equipment_type: string;
  is_active: number;
}

export interface Product {
  id: number;
  part_number: string;
  model_code: string;
  product_name: string;
  category: string;
  specification: string;
  default_line_id: number;
  unit_value_cr: number;
}

export interface Shift {
  id: number;
  shift_code: string;
  shift_name: string;
  start_time: string;
  end_time: string;
}

export interface Department {
  id: number;
  dept_code: string;
  dept_name: string;
  head_title: string;
}

export interface ShortfallReason {
  id: number;
  reason_code: string;
  reason_name: string;
  category_group: string;
}

export interface ShortfallAnalysis {
  id?: number;
  production_record_id?: number;
  primary_reason_id: number | null;
  primary_reason_name?: string | null;
  primary_reason_text?: string;
  contributing_reasons: string[];
  downtime_duration_minutes: number | null;
  estimated_production_loss: number | null;
  affected_machine_id: number | null;
  affected_machine_name?: string | null;
  stage_name?: string;
  affected_shift_id: number | null;
  affected_shift_name?: string | null;
  corrective_action: string;
  preventive_action: string;
  responsible_department_id: number | null;
  responsible_department_name?: string | null;
  responsible_person: string;
  expected_resolution_date: string;
  operator_remarks: string;
  resolution_status: ShortfallStatus;
  updated_at?: string;
}

export interface ProductionRecord {
  id: number;
  production_date: string;
  line_id: number;
  line_code?: string;
  line_name?: string;
  machine_id: number | null;
  machine_code?: string | null;
  machine_name?: string | null;
  stage_name?: string;
  product_id: number;
  model_code?: string;
  product_name?: string;
  part_number: string;
  work_allotted?: string;
  shortfall_reason_text?: string;
  shift_id: number;
  shift_code?: string;
  shift_name?: string;
  operator_name: string;
  target_qty: number;
  actual_qty: number;
  rejected_qty: number;
  good_qty: number;
  shortfall_qty: number;
  achievement_pct: number;
  rejection_rate_pct: number;
  start_time: string;
  end_time: string;
  downtime_minutes: number;
  downtime_reason: string;
  remarks: string;
  status: ShortfallStatus;
  is_demo: number;
  created_at: string;
  updated_at: string;
  shortfall_analysis?: ShortfallAnalysis | null;
}

export interface DowntimeRecord {
  id: number;
  production_record_id: number | null;
  production_date: string;
  line_id: number;
  line_code?: string;
  line_name?: string;
  machine_id: number | null;
  machine_code?: string | null;
  machine_name?: string | null;
  stage_name?: string;
  shift_id: number;
  shift_name?: string;
  start_time: string;
  end_time: string;
  total_minutes: number;
  downtime_category: string;
  detailed_reason: string;
  maintenance_action: string;
  estimated_unit_loss: number | null;
  resolution_status: ResolutionStatus;
  is_demo: number;
  created_at: string;
}

export interface QualityRecord {
  id: number;
  production_record_id: number | null;
  inspection_date: string;
  line_id: number;
  line_code?: string;
  line_name?: string;
  product_id: number | null;
  model_code?: string;
  product_name?: string;
  part_number?: string;
  stage_name?: string;
  activity?: string;
  work_completion?: WorkCompletionStatus;
  fault_issues?: string;
  shift_id: number;
  shift_name?: string;
  total_production: number;
  accepted_qty: number;
  rejected_qty: number;
  rework_qty: number;
  rejection_rate_pct: number;
  rejection_reason: string;
  inspection_remarks: string;
  inspector_name: string;
  is_demo: number;
  created_at: string;
}

export interface RolloutPlanItem {
  id: number;
  ref_no: string;
  category: string;
  sl_no: string;
  model_code: string;
  description: string;
  fgi_start_fy: number;
  produced_upto_sep: number;
  sold_conv_upto_sep: number;
  fgi_sep_end: number;
  prodn_plan_fy: number;
  oct_plan: number;
  oct_cum: number;
  nov_plan: number;
  nov_cum: number;
  dec_plan: number;
  dec_cum: number;
}

export interface MonthlyRolloutDocument {
  id: number;
  plan_month: string;
  title: string;
  ref_no: string;
  notes: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

export interface BodyStockItem {
  id: number;
  model_code: string;
  body_type: string;
  part_number: string;
  struck_cum: number;
  heap_cum: number;
  stock_qty: number;
  status_notes: string;
}

export interface BackupEntry {
  id: number;
  filename: string;
  folder_label: string;
  record_counts: Record<string, number>;
  file_size_bytes: number;
  status: string;
  created_at: string;
}

export interface AppSettings {
  plant_name: string;
  complex_name: string;
  sbu_name: string;
  rollout_ref: string;
  default_shift_id: string;
  backup_folder_label: string;
  target_warning_threshold_pct: string;
  require_preventive_action: string;
}

export interface MasterData {
  lines: ProductionLine[];
  machines: Machine[];
  products: Product[];
  shifts: Shift[];
  departments: Department[];
  shortfall_reasons: ShortfallReason[];
  rollout_plan: RolloutPlanItem[];
  rollout_documents: MonthlyRolloutDocument[];
  body_stock: BodyStockItem[];
  settings: AppSettings;
}

export interface DashboardSummary {
  kpis: {
    total_target: number;
    total_actual: number;
    total_shortfall: number;
    achievement_pct: number;
    total_rejected: number;
    total_good: number;
    rejection_rate_pct: number;
    total_downtime_minutes: number;
    production_efficiency_pct: number;
    lines_below_target: number;
    total_lines: number;
    total_records: number;
    demo_records_count: number;
    pending_reason_count: number;
  };
  line_overview: Array<{
    line_id: number;
    line_code: string;
    line_name: string;
    products_label: string;
    target_qty: number;
    actual_qty: number;
    shortfall_qty: number;
    achievement_pct: number;
    downtime_minutes: number;
    rejected_qty: number;
    good_qty: number;
    rejection_rate_pct: number;
    record_count: number;
    latest_remark: string;
    status: ShortfallStatus;
  }>;
  daily_trend: Array<{
    date: string;
    target_qty: number;
    actual_qty: number;
    shortfall_qty: number;
    rejected_qty: number;
    achievement_pct: number;
  }>;
  shift_comparison: Array<{
    shift_id: number;
    shift_code: string;
    shift_name: string;
    target_qty: number;
    actual_qty: number;
    shortfall_qty: number;
    downtime_minutes: number;
    achievement_pct: number;
  }>;
  downtime_by_line: Array<{
    line_name: string;
    line_code: string;
    total_minutes: number;
  }>;
  downtime_by_category: Array<{
    category: string;
    total_minutes: number;
    incidents: number;
  }>;
  rejection_by_line: Array<{
    line_code: string;
    line_name: string;
    good_qty: number;
    rejected_qty: number;
    rejection_rate_pct: number;
  }>;
  shortfall_by_reason: Array<{
    reason_name: string;
    count: number;
    total_shortfall_units: number;
  }>;
  recent_shortfalls: ProductionRecord[];
}

export interface AuthState {
  needsSetup: boolean;
  authenticated: boolean;
  envPasscodeConfigured: boolean;
  user: {
    id: number;
    username: string;
    full_name: string;
    role: string;
  } | null;
}

export type NavPage =
  | 'dashboard'
  | 'lines'
  | 'entry'
  | 'history'
  | 'shortfall'
  | 'downtime'
  | 'quality'
  | 'reports'
  | 'backup'
  | 'settings';
