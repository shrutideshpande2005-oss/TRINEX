# PRAMAANIX

**DPDP Act 2023 & CERT-In 2022 Privacy Governance & Regulatory Risk Readiness Platform** (`TRK-05`)

Full-stack privacy governance platform combining the obsidian React/TypeScript/Vite frontend with a modular **Python FastAPI + PostgreSQL/Supabase + SQLAlchemy 2.x + Alembic + Pydantic** backend.

## Key Capabilities

- **Multi-Tenant Auth & RBAC**: Argon2id password hashing, HS256 JWT (Bearer + HttpOnly cookie), roles (`admin`, `dpo`, `security_engineer`, `auditor`, `viewer`), and strict organization tenant isolation.
- **Claim vs Proof Verification** *(Unique Feature)*: Each DPDP/CERT-In control stores an organizational claim, uploaded structured evidence (JSON, CSV, YAML, INI, CONF, TOML, TXT), deterministic automated validation findings, `verified` / `contradicted` / `partially_verified` / `unverified` / `not_applicable` status, **SHA-256 integrity fingerprint** (explicitly distinguished from third-party authenticity), and an **append-only hash-chained audit history**. Contradictions automatically raise Drift Alerts.
- **Core Governance Modules**:
  - PII Asset Inventory (ROPA) & Server-Side Gap Evaluation
  - Indian PII Scanner with **UIDAI Verhoeff Aadhaar checksum** validation (**aggregate metadata only** persisted — zero raw PII stored)
  - Data Flow Lineage Graph (CRUD & live compliance recalculation)
  - Consent Management & Multilingual Rule 3 Notice Templates (parameterized with real org name) + DSR Queue
  - Vendor Risk (TPRM) with server-side DPDP Sec 8(2) risk scoring
  - Automated Drift Detection (real vs `SIMULATED` exercises; never fakes external infra remediation)
  - Incident Management with 6h CERT-In & 72h DPBI clocks (real vs `SIMULATED` drills; honest filing tracking)
  - Dashboard Analytics with real `readiness_snapshots` history (zero fabricated trends)
  - Append-Only Hash-Chained Audit Logs, JSON/CSV/PDF Readiness Dossiers & Pramaanix Oracle DB-backed reasoning

## Quick Start

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for full Supabase, Docker Compose, and production deployment instructions.

```bash
# Backend
cd backend
pip install -r requirements.txt
cp .env.example .env
# Set DATABASE_URL (Supabase PostgreSQL or sqlite:///./pramaanix_dev.db) and SECRET_KEY
alembic upgrade head
python -m scripts.seed_catalog
uvicorn app.main:app --reload --port 8000

# Frontend (separate terminal, repo root)
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:5173/` and API docs at `http://127.0.0.1:8000/api/v1/docs`.

## Testing

```bash
cd backend && python3 -m pytest -v
cd .. && npm run build && npm run lint
```

> **Note:** Readiness scores and modeled penalty exposures are internal governance assessment metrics — not legal advice or regulatory certification.
