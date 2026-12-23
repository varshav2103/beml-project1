-- BEML Production Line Monitoring System — PostgreSQL 15+ Schema
-- Mysore Complex — SBU Mining-MC (REF: PPP /GC-110)

CREATE TABLE IF NOT EXISTS production_lines (
    id SERIAL PRIMARY KEY,
    line_code VARCHAR(32) NOT NULL UNIQUE,
    line_name VARCHAR(160) NOT NULL,
    complex_name VARCHAR(100) NOT NULL DEFAULT 'Mysore Complex',
    sbu_name VARCHAR(100) NOT NULL DEFAULT 'SBU Mining-MC',
    description TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS machines (
    id SERIAL PRIMARY KEY,
    line_id INTEGER NOT NULL REFERENCES production_lines(id) ON DELETE CASCADE,
    machine_code VARCHAR(32) NOT NULL UNIQUE,
    machine_name VARCHAR(160) NOT NULL,
    equipment_type VARCHAR(100) NOT NULL DEFAULT 'Assembly Station',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    part_number VARCHAR(64) NOT NULL UNIQUE,
    model_code VARCHAR(64) NOT NULL,
    product_name VARCHAR(180) NOT NULL,
    category VARCHAR(64) NOT NULL,
    specification TEXT NOT NULL DEFAULT '',
    default_line_id INTEGER NOT NULL REFERENCES production_lines(id),
    unit_value_cr NUMERIC(10, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS shifts (
    id SERIAL PRIMARY KEY,
    shift_code VARCHAR(24) NOT NULL UNIQUE,
    shift_name VARCHAR(80) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL
);

CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    dept_code VARCHAR(24) NOT NULL UNIQUE,
    dept_name VARCHAR(120) NOT NULL,
    head_title VARCHAR(80) NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS shortfall_reasons (
    id SERIAL PRIMARY KEY,
    reason_code VARCHAR(24) NOT NULL UNIQUE,
    reason_name VARCHAR(120) NOT NULL UNIQUE,
    category_group VARCHAR(64) NOT NULL
);

CREATE TABLE IF NOT EXISTS production_records (
    id SERIAL PRIMARY KEY,
    production_date DATE NOT NULL,
    line_id INTEGER NOT NULL REFERENCES production_lines(id),
    machine_id INTEGER REFERENCES machines(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    part_number VARCHAR(64) NOT NULL,
    shift_id INTEGER NOT NULL REFERENCES shifts(id),
    operator_name VARCHAR(120) NOT NULL,
    target_qty NUMERIC(12, 2) NOT NULL CHECK (target_qty > 0),
    actual_qty NUMERIC(12, 2) NOT NULL CHECK (actual_qty >= 0),
    rejected_qty NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0 AND rejected_qty <= actual_qty),
    good_qty NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (good_qty >= 0),
    shortfall_qty NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shortfall_qty >= 0),
    achievement_pct NUMERIC(7, 2) NOT NULL DEFAULT 0,
    rejection_rate_pct NUMERIC(7, 2) NOT NULL DEFAULT 0,
    start_time TIME NOT NULL DEFAULT '06:00',
    end_time TIME NOT NULL DEFAULT '14:00',
    downtime_minutes INTEGER NOT NULL DEFAULT 0 CHECK (downtime_minutes >= 0),
    downtime_reason TEXT NOT NULL DEFAULT '',
    remarks TEXT NOT NULL DEFAULT '',
    status VARCHAR(48) NOT NULL DEFAULT 'Target Achieved',
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_prod_date_line_shift_product UNIQUE (production_date, line_id, shift_id, product_id)
);

CREATE TABLE IF NOT EXISTS production_shortfall_analysis (
    id SERIAL PRIMARY KEY,
    production_record_id INTEGER NOT NULL UNIQUE REFERENCES production_records(id) ON DELETE CASCADE,
    primary_reason_id INTEGER REFERENCES shortfall_reasons(id),
    contributing_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
    downtime_duration_minutes INTEGER CHECK (downtime_duration_minutes IS NULL OR downtime_duration_minutes >= 0),
    estimated_production_loss NUMERIC(12, 2) CHECK (estimated_production_loss IS NULL OR estimated_production_loss >= 0),
    affected_machine_id INTEGER REFERENCES machines(id),
    affected_shift_id INTEGER REFERENCES shifts(id),
    corrective_action TEXT NOT NULL DEFAULT '',
    preventive_action TEXT NOT NULL DEFAULT '',
    responsible_department_id INTEGER REFERENCES departments(id),
    responsible_person VARCHAR(120) NOT NULL DEFAULT '',
    expected_resolution_date DATE,
    operator_remarks TEXT NOT NULL DEFAULT '',
    resolution_status VARCHAR(48) NOT NULL DEFAULT 'Reason Pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS corrective_actions (
    id SERIAL PRIMARY KEY,
    shortfall_analysis_id INTEGER NOT NULL REFERENCES production_shortfall_analysis(id) ON DELETE CASCADE,
    action_type VARCHAR(32) NOT NULL DEFAULT 'Corrective',
    description TEXT NOT NULL,
    responsible_department_id INTEGER REFERENCES departments(id),
    responsible_person VARCHAR(120) NOT NULL DEFAULT '',
    due_date DATE,
    status VARCHAR(32) NOT NULL DEFAULT 'Open',
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS downtime_records (
    id SERIAL PRIMARY KEY,
    production_record_id INTEGER REFERENCES production_records(id) ON DELETE SET NULL,
    production_date DATE NOT NULL,
    line_id INTEGER NOT NULL REFERENCES production_lines(id),
    machine_id INTEGER REFERENCES machines(id),
    shift_id INTEGER NOT NULL REFERENCES shifts(id),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    total_minutes INTEGER NOT NULL CHECK (total_minutes > 0),
    downtime_category VARCHAR(80) NOT NULL,
    detailed_reason TEXT NOT NULL,
    maintenance_action TEXT NOT NULL DEFAULT '',
    estimated_unit_loss NUMERIC(12, 2),
    resolution_status VARCHAR(48) NOT NULL DEFAULT 'Open',
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quality_records (
    id SERIAL PRIMARY KEY,
    production_record_id INTEGER REFERENCES production_records(id) ON DELETE SET NULL,
    inspection_date DATE NOT NULL,
    line_id INTEGER NOT NULL REFERENCES production_lines(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    shift_id INTEGER NOT NULL REFERENCES shifts(id),
    total_production NUMERIC(12, 2) NOT NULL CHECK (total_production >= 0),
    accepted_qty NUMERIC(12, 2) NOT NULL CHECK (accepted_qty >= 0),
    rejected_qty NUMERIC(12, 2) NOT NULL CHECK (rejected_qty >= 0 AND rejected_qty <= total_production),
    rework_qty NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (rework_qty >= 0),
    rejection_reason TEXT NOT NULL DEFAULT '',
    inspection_remarks TEXT NOT NULL DEFAULT '',
    inspector_name VARCHAR(120) NOT NULL DEFAULT '',
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS application_settings (
    setting_key VARCHAR(80) PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pg_prod_date ON production_records(production_date);
CREATE INDEX IF NOT EXISTS idx_pg_prod_line ON production_records(line_id);
CREATE INDEX IF NOT EXISTS idx_pg_prod_status ON production_records(status);
CREATE INDEX IF NOT EXISTS idx_pg_dt_date ON downtime_records(production_date);
CREATE INDEX IF NOT EXISTS idx_pg_qa_date ON quality_records(inspection_date);
