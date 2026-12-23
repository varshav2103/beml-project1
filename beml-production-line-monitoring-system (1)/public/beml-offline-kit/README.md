# BEML Production Line Monitoring & Performance Dashboard
## Windows 10/11 Fully Offline Deployment Guide (Mysore Complex — SBU Mining-MC)

Reference Plan: **ROLL OUT PLAN — Oct, Nov, Dec 2026 (`REF: PPP /GC-110`)**

---

### 1. Prerequisites (Install Once on Target Windows 10/11 Workstation)
1. **PostgreSQL 15 or 16 for Windows** (with `psql` and `pg_dump` added to System PATH)
2. **Python 3.11+** (with `pip` and `venv`)
3. **Node.js 20 LTS** (required only during initial build of the frontend static bundle)

> After installation and static frontend build, disconnect the workstation from the internet — **zero internet connection, CDN, Google Fonts, or cloud services are used at runtime.**

---

### 2. Environment Configuration
Create `backend/.env` (never commit secrets):
```env
DATABASE_URL=postgresql://postgres:YOUR_LOCAL_PG_PASSWORD@localhost:5432/beml_production
FLASK_SECRET_KEY=REPLACE_WITH_64_CHAR_RANDOM_HEX
```

---

### 3. Database & Backend Setup
Run `scripts\setup.bat` as Administrator (or execute manually):
1. Creates local PostgreSQL database `beml_production`.
2. Applies `database/schema.sql` (12 normalized tables with primary keys, foreign keys, check constraints, unique duplicate-prevention constraint, and indexes).
3. Loads `database/seed_data.sql` (BEML Mysore Complex production lines, shifts, departments, and all 16 mandatory shortfall reason categories).
4. Installs Python dependencies into `backend/venv`.

---

### 4. Daily Offline Operation
- **Start Dashboard**: Double-click `scripts\start.bat`. This verifies the Windows PostgreSQL service is running, starts Flask on `http://127.0.0.1:5000`, and opens the BEML Dashboard in your browser.
- **Stop Dashboard**: Double-click `scripts\stop.bat`. All data remains safely persisted in PostgreSQL across restarts.
- **Database Backup**: Double-click `scripts\backup.bat` or use the in-app **Backup & Restore** screen.
- **Restore PostgreSQL Backup**:
  ```cmd
  psql -U postgres -d beml_production -f backups\beml_pg_backup_YYYYMMDD_HHMMSS.sql
  ```

---

### 5. Mandatory Business Rules Enforced
- `Target > 0`, `Actual >= 0`, `0 <= Rejected <= Actual`, `Good = Actual - Rejected`.
- `Shortfall = MAX(Target - Actual, 0)`.
- `Achievement % = (Actual / Target) * 100` (safe division by zero).
- Whenever `Actual < Target`, the system displays **STATUS: TARGET NOT ACHIEVED** and requires selecting a Primary Reason and entering factual Operator Remarks before closing the entry.
- The Intelligent Shortfall Analysis summarizes **only recorded facts** and never invents causes or corrective actions.
