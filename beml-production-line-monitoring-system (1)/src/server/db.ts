import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { calculateProductionMetrics, deriveRecordStatus } from '../utils/calculations.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const BACKUPS_DIR = path.resolve(process.cwd(), 'backups');
export const ROLLOUT_DOCS_DIR = path.resolve(process.cwd(), 'uploads', 'rollout_docs');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUPS_DIR, { recursive: true });
fs.mkdirSync(ROLLOUT_DOCS_DIR, { recursive: true });

export const DB_PATH = process.env.BEML_DB_PATH
  ? path.resolve(process.env.BEML_DB_PATH)
  : path.join(DATA_DIR, 'beml_production.db');

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!dbInstance) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    dbInstance = new Database(DB_PATH);
    dbInstance.pragma('journal_mode = WAL');
    dbInstance.pragma('foreign_keys = ON');
    initializeSchema(dbInstance);
    applyMigrations(dbInstance);
    seedMasterData(dbInstance);
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initializeSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Plant Administrator',
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS production_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_code TEXT NOT NULL UNIQUE,
      line_name TEXT NOT NULL,
      complex_name TEXT NOT NULL DEFAULT 'Mysore Complex',
      sbu_name TEXT NOT NULL DEFAULT 'SBU Mining-MC',
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS machines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      line_id INTEGER NOT NULL REFERENCES production_lines(id) ON DELETE CASCADE,
      machine_code TEXT NOT NULL UNIQUE,
      machine_name TEXT NOT NULL,
      equipment_type TEXT NOT NULL DEFAULT 'Assembly Station',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      part_number TEXT NOT NULL UNIQUE,
      model_code TEXT NOT NULL,
      product_name TEXT NOT NULL,
      category TEXT NOT NULL,
      specification TEXT NOT NULL DEFAULT '',
      default_line_id INTEGER NOT NULL REFERENCES production_lines(id),
      unit_value_cr REAL NOT NULL DEFAULT 3.0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shift_code TEXT NOT NULL UNIQUE,
      shift_name TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dept_code TEXT NOT NULL UNIQUE,
      dept_name TEXT NOT NULL,
      head_title TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS shortfall_reasons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reason_code TEXT NOT NULL UNIQUE,
      reason_name TEXT NOT NULL UNIQUE,
      category_group TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS production_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_date TEXT NOT NULL,
      line_id INTEGER NOT NULL REFERENCES production_lines(id),
      machine_id INTEGER REFERENCES machines(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      part_number TEXT NOT NULL,
      shift_id INTEGER NOT NULL REFERENCES shifts(id),
      operator_name TEXT NOT NULL,
      target_qty REAL NOT NULL CHECK (target_qty > 0),
      actual_qty REAL NOT NULL CHECK (actual_qty >= 0),
      rejected_qty REAL NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0 AND rejected_qty <= actual_qty),
      good_qty REAL NOT NULL DEFAULT 0 CHECK (good_qty >= 0),
      shortfall_qty REAL NOT NULL DEFAULT 0 CHECK (shortfall_qty >= 0),
      achievement_pct REAL NOT NULL DEFAULT 0,
      rejection_rate_pct REAL NOT NULL DEFAULT 0,
      start_time TEXT NOT NULL DEFAULT '07:00',
      end_time TEXT NOT NULL DEFAULT '15:00',
      downtime_minutes INTEGER NOT NULL DEFAULT 0 CHECK (downtime_minutes >= 0),
      downtime_reason TEXT NOT NULL DEFAULT '',
      work_allotted TEXT NOT NULL DEFAULT '',
      stage_name TEXT NOT NULL DEFAULT '',
      shortfall_reason_text TEXT NOT NULL DEFAULT '',
      remarks TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Target Achieved',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(production_date, line_id, shift_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS production_shortfall_analysis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_record_id INTEGER NOT NULL UNIQUE REFERENCES production_records(id) ON DELETE CASCADE,
      primary_reason_id INTEGER REFERENCES shortfall_reasons(id),
      contributing_reasons_json TEXT NOT NULL DEFAULT '[]',
      downtime_duration_minutes INTEGER,
      estimated_production_loss REAL,
      affected_machine_id INTEGER REFERENCES machines(id),
      affected_shift_id INTEGER REFERENCES shifts(id),
      corrective_action TEXT NOT NULL DEFAULT '',
      preventive_action TEXT NOT NULL DEFAULT '',
      responsible_department_id INTEGER REFERENCES departments(id),
      responsible_person TEXT NOT NULL DEFAULT '',
      expected_resolution_date TEXT NOT NULL DEFAULT '',
      operator_remarks TEXT NOT NULL DEFAULT '',
      primary_reason_text TEXT NOT NULL DEFAULT '',
      stage_name TEXT NOT NULL DEFAULT '',
      resolution_status TEXT NOT NULL DEFAULT 'Reason Pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS corrective_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shortfall_analysis_id INTEGER NOT NULL REFERENCES production_shortfall_analysis(id) ON DELETE CASCADE,
      action_type TEXT NOT NULL DEFAULT 'Corrective',
      description TEXT NOT NULL,
      responsible_department_id INTEGER REFERENCES departments(id),
      responsible_person TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Open',
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS downtime_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_record_id INTEGER REFERENCES production_records(id) ON DELETE SET NULL,
      production_date TEXT NOT NULL,
      line_id INTEGER NOT NULL REFERENCES production_lines(id),
      machine_id INTEGER REFERENCES machines(id),
      shift_id INTEGER NOT NULL REFERENCES shifts(id),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      total_minutes INTEGER NOT NULL CHECK (total_minutes > 0),
      downtime_category TEXT NOT NULL,
      detailed_reason TEXT NOT NULL,
      maintenance_action TEXT NOT NULL DEFAULT '',
      estimated_unit_loss REAL,
      resolution_status TEXT NOT NULL DEFAULT 'Open',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quality_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_record_id INTEGER REFERENCES production_records(id) ON DELETE SET NULL,
      inspection_date TEXT NOT NULL,
      line_id INTEGER NOT NULL REFERENCES production_lines(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      shift_id INTEGER NOT NULL REFERENCES shifts(id),
      total_production REAL NOT NULL CHECK (total_production >= 0),
      accepted_qty REAL NOT NULL CHECK (accepted_qty >= 0),
      rejected_qty REAL NOT NULL CHECK (rejected_qty >= 0),
      rework_qty REAL NOT NULL DEFAULT 0 CHECK (rework_qty >= 0),
      rejection_reason TEXT NOT NULL DEFAULT '',
      inspection_remarks TEXT NOT NULL DEFAULT '',
      inspector_name TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS application_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rollout_plan_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_no TEXT NOT NULL DEFAULT 'PPP /GC-110',
      category TEXT NOT NULL,
      sl_no TEXT NOT NULL,
      model_code TEXT NOT NULL,
      description TEXT NOT NULL,
      fgi_start_fy INTEGER NOT NULL DEFAULT 0,
      produced_upto_sep INTEGER NOT NULL DEFAULT 0,
      sold_conv_upto_sep INTEGER NOT NULL DEFAULT 0,
      fgi_sep_end INTEGER NOT NULL DEFAULT 0,
      prodn_plan_fy INTEGER NOT NULL DEFAULT 0,
      oct_plan INTEGER NOT NULL DEFAULT 0,
      oct_cum INTEGER NOT NULL DEFAULT 0,
      nov_plan INTEGER NOT NULL DEFAULT 0,
      nov_cum INTEGER NOT NULL DEFAULT 0,
      dec_plan INTEGER NOT NULL DEFAULT 0,
      dec_cum INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS body_stock_status (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_code TEXT NOT NULL,
      body_type TEXT NOT NULL,
      part_number TEXT NOT NULL UNIQUE,
      struck_cum REAL NOT NULL,
      heap_cum REAL NOT NULL,
      stock_qty INTEGER NOT NULL,
      status_notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS backup_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      folder_label TEXT NOT NULL DEFAULT 'backups/',
      record_counts_json TEXT NOT NULL DEFAULT '{}',
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Completed',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS monthly_rollout_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_month TEXT NOT NULL,
      title TEXT NOT NULL,
      ref_no TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      stored_file_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_prod_date ON production_records(production_date);
    CREATE INDEX IF NOT EXISTS idx_prod_line ON production_records(line_id);
    CREATE INDEX IF NOT EXISTS idx_prod_shift ON production_records(shift_id);
    CREATE INDEX IF NOT EXISTS idx_prod_status ON production_records(status);
    CREATE INDEX IF NOT EXISTS idx_downtime_date ON downtime_records(production_date);
    CREATE INDEX IF NOT EXISTS idx_downtime_line ON downtime_records(line_id);
    CREATE INDEX IF NOT EXISTS idx_quality_date ON quality_records(inspection_date);
  `);
}

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === column);
}

function applyMigrations(db: Database.Database): void {
  const addColIfMissing = (table: string, column: string, definition: string) => {
    if (!hasColumn(db, table, column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  addColIfMissing('production_records', 'work_allotted', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('production_records', 'stage_name', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('production_records', 'shortfall_reason_text', "TEXT NOT NULL DEFAULT ''");

  addColIfMissing('production_shortfall_analysis', 'primary_reason_text', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('production_shortfall_analysis', 'stage_name', "TEXT NOT NULL DEFAULT ''");

  addColIfMissing('downtime_records', 'stage_name', "TEXT NOT NULL DEFAULT ''");

  addColIfMissing('quality_records', 'stage_name', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('quality_records', 'activity', "TEXT NOT NULL DEFAULT ''");
  addColIfMissing('quality_records', 'work_completion', "TEXT NOT NULL DEFAULT 'Completed'");
  addColIfMissing('quality_records', 'fault_issues', "TEXT NOT NULL DEFAULT ''");

  db.exec(`
    CREATE TABLE IF NOT EXISTS monthly_rollout_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_month TEXT NOT NULL,
      title TEXT NOT NULL,
      ref_no TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      stored_file_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Update Shift timings to 07:00-15:00, 15:00-23:00, 23:00-07:00
  const updateShift = db.prepare(`UPDATE shifts SET start_time = ?, end_time = ? WHERE shift_code = ?`);
  updateShift.run('07:00', '15:00', 'SHIFT-A');
  updateShift.run('15:00', '23:00', 'SHIFT-B');
  updateShift.run('23:00', '07:00', 'SHIFT-C');

  // Backfill human-readable stage_name, shortfall_reason_text, and quality fields on existing rows
  db.exec(`
    UPDATE production_records
    SET stage_name = COALESCE((SELECT m.machine_name FROM machines m WHERE m.id = production_records.machine_id), '')
    WHERE stage_name = '' AND machine_id IS NOT NULL;

    UPDATE production_records
    SET shortfall_reason_text = COALESCE((
      SELECT COALESCE(NULLIF(sa.primary_reason_text, ''), sr.reason_name, '')
      FROM production_shortfall_analysis sa
      LEFT JOIN shortfall_reasons sr ON sr.id = sa.primary_reason_id
      WHERE sa.production_record_id = production_records.id
    ), '')
    WHERE shortfall_reason_text = '' AND actual_qty < target_qty;

    UPDATE production_shortfall_analysis
    SET primary_reason_text = COALESCE((SELECT sr.reason_name FROM shortfall_reasons sr WHERE sr.id = production_shortfall_analysis.primary_reason_id), '')
    WHERE primary_reason_text = '' AND primary_reason_id IS NOT NULL;

    UPDATE downtime_records
    SET stage_name = COALESCE((SELECT m.machine_name FROM machines m WHERE m.id = downtime_records.machine_id), '')
    WHERE stage_name = '' AND machine_id IS NOT NULL;

    UPDATE quality_records
    SET fault_issues = rejection_reason
    WHERE fault_issues = '' AND rejection_reason != '';

    UPDATE quality_records
    SET work_completion = CASE WHEN rejected_qty > 0 THEN 'Not Completed' ELSE 'Completed' END
    WHERE work_completion = 'Completed' AND rejected_qty > 0;

    UPDATE quality_records
    SET stage_name = COALESCE((SELECT p.model_code FROM products p WHERE p.id = quality_records.product_id), '')
    WHERE stage_name = '' AND product_id IS NOT NULL;

    UPDATE quality_records
    SET activity = inspection_remarks
    WHERE activity = '' AND inspection_remarks != '';
  `);
}

function seedMasterData(db: Database.Database): void {
  const shiftCount = (db.prepare('SELECT COUNT(*) as c FROM shifts').get() as { c: number }).c;
  if (shiftCount > 0) return;

  const tx = db.transaction(() => {
    // 1. Shifts (Shift A: 07:00-15:00, Shift B: 15:00-23:00, Shift C: 23:00-07:00)
    const insertShift = db.prepare(
      `INSERT OR IGNORE INTO shifts (shift_code, shift_name, start_time, end_time) VALUES (?, ?, ?, ?)`
    );
    insertShift.run('SHIFT-A', 'Shift A (Morning)', '07:00', '15:00');
    insertShift.run('SHIFT-B', 'Shift B (Evening)', '15:00', '23:00');
    insertShift.run('SHIFT-C', 'Shift C (Night)', '23:00', '07:00');
    insertShift.run('SHIFT-G', 'General Shift', '08:30', '17:00');

    // 2. Departments (referencing BEML Mysore Complex org structure from PDF)
    const insertDept = db.prepare(
      `INSERT OR IGNORE INTO departments (dept_code, dept_name, head_title) VALUES (?, ?, ?)`
    );
    const depts = [
      ['PROD', 'Production — SBU Mining-MC', 'DGM-Production'],
      ['PLAN', 'Production Planning & Control (PPC)', 'DGM-Planning'],
      ['MAINT', 'Plant Maintenance & Utilities', 'AGM-Maintenance'],
      ['MM', 'Materials Management & Stores', 'DGM-Materials'],
      ['QA', 'Quality Assurance & Inspection', 'DGM-Quality'],
      ['EEE', 'Engine & Electrical Engineering (EEE Div)', 'HOD-EEE Div'],
      ['TOOL', 'Tooling & Production Engineering', 'Mgr-Tooling'],
      ['HR', 'Manpower & Shopfloor Operations', 'Mgr-HR Operations'],
    ];
    for (const d of depts) insertDept.run(...d);

    // 3. Reference Shortfall Reason Categories (optional for historical/reporting classification)
    const insertReason = db.prepare(
      `INSERT OR IGNORE INTO shortfall_reasons (reason_code, reason_name, category_group) VALUES (?, ?, ?)`
    );
    const reasons = [
      ['RSN-01', 'Raw Material Shortage', 'Material'],
      ['RSN-02', 'Component Shortage', 'Material'],
      ['RSN-03', 'Machine Breakdown', 'Equipment'],
      ['RSN-04', 'Machine Maintenance', 'Equipment'],
      ['RSN-05', 'Power Failure', 'Utilities'],
      ['RSN-06', 'Manpower Shortage', 'Manpower'],
      ['RSN-07', 'Operator Absence', 'Manpower'],
      ['RSN-08', 'Tooling / Equipment Problem', 'Equipment'],
      ['RSN-09', 'Quality Rejection', 'Quality'],
      ['RSN-10', 'Rework Activities', 'Quality'],
      ['RSN-11', 'Production Process Delay', 'Process'],
      ['RSN-12', 'Setup / Changeover Delay', 'Process'],
      ['RSN-13', 'Technical Issues', 'Engineering'],
      ['RSN-14', 'Inspection Delay', 'Quality'],
      ['RSN-15', 'Planning / Scheduling Issues', 'Planning'],
      ['RSN-16', 'Other Reasons', 'General'],
    ];
    for (const r of reasons) insertReason.run(...r);

    // 4. Application Settings
    const insertSetting = db.prepare(
      `INSERT OR IGNORE INTO application_settings (setting_key, setting_value) VALUES (?, ?)`
    );
    const defaultSettings: Array<[string, string]> = [
      ['plant_name', 'BEML Limited — Mysore Complex'],
      ['complex_name', 'Mysore Complex'],
      ['sbu_name', 'SBU Mining-MC'],
      ['rollout_ref', 'Monthly Roll Out Plan'],
      ['default_shift_id', '1'],
      ['backup_folder_label', 'C:\\BEML_Production_Backups\\'],
      ['target_warning_threshold_pct', '90'],
      ['require_preventive_action', 'false'],
    ];
    for (const [k, v] of defaultSettings) insertSetting.run(k, v);
  });

  tx();
}

/**
 * Seeds clearly labeled DEMO DATA production, shortfall, downtime, and quality records
 * so management can immediately test and explore every dashboard view.
 * All demo records carry is_demo = 1 and can be removed in one click.
 */
export function seedDemoTransactions(db: Database.Database): number {
  const existingDemo = (
    db.prepare('SELECT COUNT(*) as c FROM production_records WHERE is_demo = 1').get() as { c: number }
  ).c;
  if (existingDemo > 0) return existingDemo;

  const tx = db.transaction(() => {
    const insertProd = db.prepare(`
      INSERT OR IGNORE INTO production_records (
        production_date, line_id, machine_id, product_id, part_number, shift_id,
        operator_name, target_qty, actual_qty, rejected_qty, good_qty, shortfall_qty,
        achievement_pct, rejection_rate_pct, start_time, end_time, downtime_minutes,
        downtime_reason, remarks, status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const insertShortfall = db.prepare(`
      INSERT INTO production_shortfall_analysis (
        production_record_id, primary_reason_id, contributing_reasons_json,
        downtime_duration_minutes, estimated_production_loss, affected_machine_id,
        affected_shift_id, corrective_action, preventive_action,
        responsible_department_id, responsible_person, expected_resolution_date,
        operator_remarks, resolution_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertDowntime = db.prepare(`
      INSERT INTO downtime_records (
        production_record_id, production_date, line_id, machine_id, shift_id,
        start_time, end_time, total_minutes, downtime_category, detailed_reason,
        maintenance_action, estimated_unit_loss, resolution_status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const insertQuality = db.prepare(`
      INSERT INTO quality_records (
        production_record_id, inspection_date, line_id, product_id, shift_id,
        total_production, accepted_qty, rejected_qty, rework_qty,
        rejection_reason, inspection_remarks, inspector_name, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    // 14 realistic shopfloor records across Mysore Complex SBU Mining-MC (Nov 2026)
    const demoEntries = [
      {
        date: '2026-11-24', lineId: 1, machineId: 2, productId: 1, partNo: 'BEML-DD1-PCCL', shiftId: 1,
        operator: 'R. Mahesh Kumar (Supv)', target: 20, actual: 20, rejected: 0, start: '06:00', end: '14:00',
        downtime: 0, dtReason: '', remarks: '[DEMO DATA] DD1 PCCL sub-assembly kits completed on schedule.',
        shortfall: null,
      },
      {
        date: '2026-11-24', lineId: 2, machineId: 5, productId: 5, partNo: 'BEML-DD6M-STD', shiftId: 2,
        operator: 'S. Venkatesh', target: 25, actual: 19, rejected: 1, start: '14:00', end: '22:00',
        downtime: 95, dtReason: 'Dynamometer test rig hydraulic valve failure',
        remarks: '[DEMO DATA] SST19C engine test rig halted for hydraulic pressure drop.',
        shortfall: {
          primaryReasonId: 3, // Machine Breakdown
          contributing: ['Machine Maintenance'],
          dtMinutes: 95, estLoss: 6, deptId: 3, person: 'K. Raghavendra (AGM Maint)',
          dueDate: '2026-11-26',
          corrective: 'Replaced proportional relief valve cartridge and flushed hydraulic circuit.',
          preventive: 'Add bi-weekly pressure transducer calibration on SST19C Test Rig.',
          opRemarks: 'SST19C Engine & Transmission Test Rig tripped at 16:15 due to hydraulic valve seizure, causing 95 minutes stoppage.',
          status: 'Resolved' as const,
        },
      },
      {
        date: '2026-11-25', lineId: 3, machineId: 7, productId: 8, partNo: 'BEML-DD352-AR', shiftId: 1,
        operator: 'M. Prakash', target: 18, actual: 18, rejected: 0, start: '06:00', end: '14:00',
        downtime: 10, dtReason: 'Minor crane sling check', remarks: '[DEMO DATA] Full target achieved on DD352 AR frame line.',
        shortfall: null,
      },
      {
        date: '2026-11-25', lineId: 4, machineId: 9, productId: 13, partNo: 'BEML-DW282-AR', shiftId: 1,
        operator: 'N. Chandrashekar', target: 16, actual: 11, rejected: 1, start: '06:00', end: '14:00',
        downtime: 45, dtReason: 'Waiting for BS-IV AR Engine kit release from EEE Div',
        remarks: '[DEMO DATA] Delayed awaiting BS-IV engine sub-kit matching Oct/Nov rollout plan.',
        shortfall: {
          primaryReasonId: 2, // Component Shortage
          contributing: ['Planning / Scheduling Issues'],
          dtMinutes: 45, estLoss: 5, deptId: 6, person: 'V. Narasimha (EEE Div)',
          dueDate: '2026-11-29',
          corrective: 'Expedited BS-IV engine harness release from EEE Div stores.',
          preventive: 'Lock 72-hour kitting verification between PPC and EEE Div before shift release.',
          opRemarks: 'Only 11 complete DW282 AR engine mounting sets were issued; 5 units held pending BS-IV sensor harnesses from EEE Div.',
          status: 'Corrective Action in Progress' as const,
        },
      },
      {
        date: '2026-11-26', lineId: 5, machineId: 12, productId: 15, partNo: '123BD456789', shiftId: 2,
        operator: 'D. Shivakumar', target: 15, actual: 12, rejected: 2, start: '14:00', end: '22:00',
        downtime: 60, dtReason: 'Full-weld ultrasonic seam rework on 2 DD1 bodies',
        remarks: '[DEMO DATA] 2 DD1 Standard Bodies held under full weld rework.',
        shortfall: {
          primaryReasonId: 10, // Rework Activities
          contributing: ['Quality Rejection', 'Inspection Delay'],
          dtMinutes: 60, estLoss: 3, deptId: 5, person: 'A. Lakshmi Devi (DGM Quality)',
          dueDate: '2026-12-01',
          corrective: 'Re-welded rib fillet joints on 123BD456789 and passed UT re-inspection.',
          preventive: 'Verify shielding gas flow meter before starting Shift B robotic weld cycle.',
          opRemarks: 'Additional 60 minutes required for weld seam rework after UT detected porosity on 2 DD1 standard body floor plates.',
          status: 'Corrective Action in Progress' as const,
        },
      },
      {
        date: '2026-11-26', lineId: 1, machineId: 1, productId: 2, partNo: 'BEML-DD1-GGDC', shiftId: 1,
        operator: 'R. Mahesh Kumar (Supv)', target: 22, actual: 24, rejected: 0, start: '06:00', end: '14:00',
        downtime: 0, dtReason: '', remarks: '[DEMO DATA] Exceeded target by 2 sub-assemblies with zero rejections.',
        shortfall: null,
      },
      {
        date: '2026-11-27', lineId: 2, machineId: 6, productId: 7, partNo: 'BEML-DD6EV-01', shiftId: 1,
        operator: 'P. Harish', target: 12, actual: 9, rejected: 0, start: '06:00', end: '14:00',
        downtime: 75, dtReason: 'High-voltage inverter torque tooling recalibration',
        remarks: '[DEMO DATA] DD6EV drive integration slowed due to torque wrench recalibration.',
        shortfall: {
          primaryReasonId: 8, // Tooling / Equipment Problem
          contributing: ['Technical Issues'],
          dtMinutes: 75, estLoss: 3, deptId: 7, person: 'B. Srinivas (Mgr Tooling)',
          dueDate: '2026-12-02',
          corrective: 'Issued calibrated backup insulated torque wrench set to EV Bay.',
          preventive: 'Maintain duplicate certified HV tooling kit in Line-02 crib.',
          opRemarks: 'Primary digital torque controller faulted during DD6EV inverter busbar assembly, resulting in 75 minutes delay.',
          status: 'Under Investigation' as const,
        },
      },
      {
        date: '2026-11-27', lineId: 4, machineId: 10, productId: 12, partNo: 'BEML-DW50-01', shiftId: 2,
        operator: 'N. Chandrashekar', target: 20, actual: 20, rejected: 1, start: '14:00', end: '22:00',
        downtime: 15, dtReason: 'Spray nozzle seal adjustment', remarks: '[DEMO DATA] DW50 conversion & standard batch target met.',
        shortfall: null,
      },
      {
        date: '2026-11-28', lineId: 1, machineId: 3, productId: 1, partNo: 'BEML-DD1-PCCL', shiftId: 2,
        operator: 'H. Girish', target: 24, actual: 18, rejected: 1, start: '14:00', end: '22:00',
        downtime: 120, dtReason: 'Hydraulic press main motor overload trip',
        remarks: '[DEMO DATA] Axle & rim press stopped for 2 hours due to motor thermal trip.',
        shortfall: {
          primaryReasonId: 3, // Machine Breakdown
          contributing: ['Power Failure'],
          dtMinutes: 120, estLoss: 6, deptId: 3, person: 'K. Raghavendra (AGM Maint)',
          dueDate: '2026-12-03',
          corrective: 'Replaced starter contactor coil and inspected bearing load current.',
          preventive: 'Install thermal imaging check on press drive motor during Sunday PM.',
          opRemarks: 'Wet Multiple Disc Axle & Rim Press stopped for 120 minutes due to main drive motor overload trip.',
          status: 'Corrective Action in Progress' as const,
        },
      },
      {
        date: '2026-11-28', lineId: 5, machineId: 11, productId: 17, partNo: '123BD88888', shiftId: 1,
        operator: 'D. Shivakumar', target: 30, actual: 30, rejected: 0, start: '06:00', end: '14:00',
        downtime: 0, dtReason: '', remarks: '[DEMO DATA] DD6M LIC Standard Body plate profiling completed.',
        shortfall: null,
      },
      {
        date: '2026-11-29', lineId: 3, machineId: 8, productId: 10, partNo: 'BEML-DD4-LEB', shiftId: 2,
        operator: 'M. Prakash', target: 16, actual: 12, rejected: 0, start: '14:00', end: '22:00',
        downtime: 30, dtReason: 'Operator absence on Shift B powerpack station',
        remarks: '[DEMO DATA] Two certified assembly technicians absent in second shift.',
        shortfall: {
          primaryReasonId: 6, // Manpower Shortage
          contributing: ['Operator Absence'],
          dtMinutes: 30, estLoss: 4, deptId: 8, person: 'T. Ramesh (Mgr HR Ops)',
          dueDate: '2026-12-01',
          corrective: 'Reassigned cross-trained fitter from Line-02 for Shift B coverage.',
          preventive: 'Maintain 10% multi-skilled buffer roster for Shift B assembly bays.',
          opRemarks: 'Target could not be achieved due to insufficient manpower during Shift B following two unplanned operator absences.',
          status: 'Resolved' as const,
        },
      },
      {
        date: '2026-11-29', lineId: 2, machineId: 4, productId: 5, partNo: 'BEML-DD6M-STD', shiftId: 1,
        operator: 'S. Venkatesh', target: 28, actual: 29, rejected: 1, start: '06:00', end: '14:00',
        downtime: 0, dtReason: '', remarks: '[DEMO DATA] DD6M overhead crane line achieved 103.6% output.',
        shortfall: null,
      },
      {
        date: '2026-11-30', lineId: 5, machineId: 11, productId: 18, partNo: '123BD77777', shiftId: 1,
        operator: 'D. Shivakumar', target: 22, actual: 17, rejected: 1, start: '06:00', end: '14:00',
        downtime: 50, dtReason: 'High-tensile wear plate stock delay from central stores',
        remarks: '[DEMO DATA] Delayed steel plate issue for DD6M Coal Body PPCLC.',
        shortfall: {
          primaryReasonId: 1, // Raw Material Shortage
          contributing: ['Setup / Changeover Delay'],
          dtMinutes: 50, estLoss: 5, deptId: 4, person: 'G. Mohan Rao (DGM Materials)',
          dueDate: '2026-12-03',
          corrective: 'Released emergency batch of 16mm Hardox wear plates from Yard B.',
          preventive: 'Trigger automated reorder alert when plate stock drops below 5-day buffer.',
          opRemarks: 'Production was delayed due to non-availability of 16mm wear plates at CNC Plasma table for 50 minutes.',
          status: 'Under Investigation' as const,
        },
      },
      {
        date: '2026-11-30', lineId: 4, machineId: 9, productId: 13, partNo: 'BEML-DW282-AR', shiftId: 3,
        operator: 'K. Manjunath', target: 15, actual: 14, rejected: 0, start: '22:00', end: '06:00',
        downtime: 25, dtReason: 'Seam welder wire spool changeover',
        remarks: '[DEMO DATA] Slight setup changeover delay on night shift.',
        shortfall: {
          primaryReasonId: 12, // Setup / Changeover Delay
          contributing: [],
          dtMinutes: 25, estLoss: 1, deptId: 1, person: 'DGM-Production',
          dueDate: '2026-12-02',
          corrective: 'Pre-staged wire spools at station before shift handover.',
          preventive: 'Standardize 10-minute SMED wire changeover checklist.',
          opRemarks: 'Delay of 25 minutes occurred during automated seam welder fixture and spool changeover.',
          status: 'Target Not Achieved' as const,
        },
      },
    ];

    let inserted = 0;
    for (const e of demoEntries) {
      const m = calculateProductionMetrics(e.target, e.actual, e.rejected);
      const hasReason = Boolean(e.shortfall && e.shortfall.primaryReasonId && e.shortfall.opRemarks);
      const status = deriveRecordStatus(e.target, e.actual, hasReason, e.shortfall?.status);

      const res = insertProd.run(
        e.date, e.lineId, e.machineId, e.productId, e.partNo, e.shiftId,
        e.operator, e.target, e.actual, e.rejected, m.goodQty, m.shortfallQty,
        m.achievementPct, m.rejectionRatePct, e.start, e.end, e.downtime,
        e.dtReason, e.remarks, status
      );

      if (res.changes > 0) {
        inserted++;
        const recordId = Number(res.lastInsertRowid);

        if (e.shortfall) {
          insertShortfall.run(
            recordId,
            e.shortfall.primaryReasonId,
            JSON.stringify(e.shortfall.contributing),
            e.shortfall.dtMinutes,
            e.shortfall.estLoss,
            e.machineId,
            e.shiftId,
            e.shortfall.corrective,
            e.shortfall.preventive,
            e.shortfall.deptId,
            e.shortfall.person,
            e.shortfall.dueDate,
            e.shortfall.opRemarks,
            status
          );
        }

        if (e.downtime >= 25) {
          const dtCat = e.shortfall?.primaryReasonId === 3
            ? 'Machine Breakdown'
            : e.shortfall?.primaryReasonId === 8
            ? 'Tooling / Equipment'
            : e.shortfall?.primaryReasonId === 12
            ? 'Setup / Changeover'
            : e.shortfall?.primaryReasonId === 1 || e.shortfall?.primaryReasonId === 2
            ? 'Material Wait'
            : 'Process / Rework';

          insertDowntime.run(
            recordId, e.date, e.lineId, e.machineId, e.shiftId,
            e.start, e.end, e.downtime, dtCat, e.dtReason || 'Recorded line interruption',
            e.shortfall?.corrective || 'Logged for review',
            e.shortfall?.estLoss ?? null,
            status === 'Resolved' ? 'Resolved' : 'Corrective Action in Progress'
          );
        }

        if (e.rejected > 0) {
          insertQuality.run(
            recordId, e.date, e.lineId, e.productId, e.shiftId,
            e.actual, m.goodQty, e.rejected, e.rejected,
            e.lineId === 5 ? 'Weld Porosity / UT Failure' : 'Dimensional / Fitment Tolerance',
            `[DEMO DATA] Quality check on ${e.partNo}: ${e.rejected} unit(s) routed for rework.`,
            'QA Inspector — Mysore Complex'
          );
        }
      }
    }
    return inserted;
  });

  return tx();
}
