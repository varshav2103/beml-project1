-- BEML Mysore Complex — SBU Mining-MC Seed Data (REF: PPP /GC-110)

INSERT INTO production_lines (line_code, line_name, description) VALUES
('LINE-01', 'Heavy Dumper Assembly (DD1 & DD2E)', '100T-150T Mining Dumpers: DD1 (GGDC/PCCL/R&D) & DD2E'),
('LINE-02', 'Mid-Range Dumper Line (DD6M & DD6EV)', '60T Rear Dump Trucks: DD6M Standard, SSLD, DD6ML & DD6EV'),
('LINE-03', 'Utility Dumper Line (DD352 & DD4 LEB)', '35T-45T Dumpers: DD352 (AR/LEB/EV) & DD4 LEB'),
('LINE-04', 'Water Sprinkler Line (DW70, DW50 & DW282)', 'Mining Water Sprinklers: DW70, DW50, DW282 & DW282 EV'),
('LINE-05', 'Body Fabrication & Welding Bay', 'Dumper Standard & Coal Bodies (123BD456789 / 123BD99999 / 123BD88888 / 123BD77777 / 456BD66666)')
ON CONFLICT (line_code) DO NOTHING;

INSERT INTO shifts (shift_code, shift_name, start_time, end_time) VALUES
('SHIFT-A', 'Shift A (Morning)', '06:00', '14:00'),
('SHIFT-B', 'Shift B (Evening)', '14:00', '22:00'),
('SHIFT-C', 'Shift C (Night)', '22:00', '06:00'),
('SHIFT-G', 'General Shift', '08:30', '17:00')
ON CONFLICT (shift_code) DO NOTHING;

INSERT INTO departments (dept_code, dept_name, head_title) VALUES
('PROD', 'Production — SBU Mining-MC', 'DGM-Production'),
('PLAN', 'Production Planning & Control (PPC)', 'DGM-Planning'),
('MAINT', 'Plant Maintenance & Utilities', 'AGM-Maintenance'),
('MM', 'Materials Management & Stores', 'DGM-Materials'),
('QA', 'Quality Assurance & Inspection', 'DGM-Quality'),
('EEE', 'Engine & Electrical Engineering (EEE Div)', 'HOD-EEE Div'),
('TOOL', 'Tooling & Production Engineering', 'Mgr-Tooling'),
('HR', 'Manpower & Shopfloor Operations', 'Mgr-HR Operations')
ON CONFLICT (dept_code) DO NOTHING;

INSERT INTO shortfall_reasons (reason_code, reason_name, category_group) VALUES
('RSN-01', 'Raw Material Shortage', 'Material'),
('RSN-02', 'Component Shortage', 'Material'),
('RSN-03', 'Machine Breakdown', 'Equipment'),
('RSN-04', 'Machine Maintenance', 'Equipment'),
('RSN-05', 'Power Failure', 'Utilities'),
('RSN-06', 'Manpower Shortage', 'Manpower'),
('RSN-07', 'Operator Absence', 'Manpower'),
('RSN-08', 'Tooling / Equipment Problem', 'Equipment'),
('RSN-09', 'Quality Rejection', 'Quality'),
('RSN-10', 'Rework Activities', 'Quality'),
('RSN-11', 'Production Process Delay', 'Process'),
('RSN-12', 'Setup / Changeover Delay', 'Process'),
('RSN-13', 'Technical Issues', 'Engineering'),
('RSN-14', 'Inspection Delay', 'Quality'),
('RSN-15', 'Planning / Scheduling Issues', 'Planning'),
('RSN-16', 'Other Reasons', 'General')
ON CONFLICT (reason_code) DO NOTHING;

INSERT INTO application_settings (setting_key, setting_value) VALUES
('plant_name', 'BEML Limited — Mysore Complex'),
('complex_name', 'Mysore Complex'),
('sbu_name', 'SBU Mining-MC'),
('rollout_ref', 'PPP /GC-110 (Rev-2 FY 2026-27)')
ON CONFLICT (setting_key) DO NOTHING;
