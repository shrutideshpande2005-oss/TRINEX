# PRAMAANIX — Setup & Deployment Guide

## 1. Local Development (PostgreSQL / Supabase)

### Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env`:
1. Set `DATABASE_URL` to your **Supabase PostgreSQL** connection string:
   ```
   DATABASE_URL=postgresql+psycopg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   (For local zero-setup evaluation you may explicitly set `DATABASE_URL=sqlite:///./pramaanix_dev.db`.)
2. Generate a real `SECRET_KEY`:
   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```
3. Run Alembic migrations and seed the public statutory regulatory catalog:
   ```bash
   alembic upgrade head
   python -m scripts.seed_catalog
   ```
4. Start the FastAPI server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   - OpenAPI / Swagger UI: `http://127.0.0.1:8000/api/v1/docs`
   - Health Check: `http://127.0.0.1:8000/api/v1/health`

### Frontend Setup

```bash
# In repository root
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:5173/`. Click **Launch Console** -> **Create Workspace** to register your organization (starts completely clean with proper empty states — zero fictional baseline data).

Vite proxies `/api/*` directly to `http://127.0.0.1:8000`.

---

## 2. Running Automated Tests

```bash
cd backend
python3 -m pytest -v
```

Frontend verification:
```bash
npm run build
npm run lint
```

---

## 3. Claim vs Proof Evidence Validation Examples

Upload structured files in **Regulatory Matrix -> click any control -> Submit Structured Evidence**:

- **`DPDP-S8-5` (Encryption) — Contradiction example (`s3-config.json`)**:
  ```json
  { "encrypted": false, "sse_algorithm": "none", "public_access_blocked": false }
  ```
  Result: `CONTRADICTED` + raises Drift Alert in Drift Radar + SHA-256 integrity fingerprint + append-only history entry.

- **`DPDP-S8-5` (Encryption) — Verified example (`s3-hardened.json`)**:
  ```json
  { "encrypted": true, "sse_algorithm": "aws:kms", "tls_version": "1.3", "public_access_blocked": true }
  ```
  Result: `VERIFIED` (internal consistency check of self-submitted evidence — NOT third-party certification).

- **`CERT-NTP` (`chrony.conf`)**:
  ```ini
  server samay1.nic.in iburst
  server time.nplindia.org iburst
  synced = true
  offset_ms = 8
  ```

- **`DPDP-S8-2` (Vendors CSV `vendors.csv`)**:
  ```csv
  vendor,dpa_signed,breach_sla_hours,cert_status,residency_compliant
  Processor A,false,48,Expired,false
  ```

---

## 4. Production Deployment

### Option A: Docker Compose (Backend + PostgreSQL)

```bash
export SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
export POSTGRES_PASSWORD="strong_db_password"
docker compose up --build -d
```

### Option B: Supabase + Render / Railway / Fly.io + Vercel

1. **Database**: Create a Supabase PostgreSQL project and copy the Session Pooler URI into `DATABASE_URL` (replace prefix with `postgresql+psycopg://` and append `?sslmode=require`).
2. **Backend**: Deploy `backend/Dockerfile` with `APP_ENV=production`, `DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS=https://your-frontend.vercel.app`, and `COOKIE_SECURE=true`. Use same-site custom domains or the same-origin Vercel proxy described below for reliable HttpOnly cookie persistence.
   Container startup runs `alembic upgrade head && python -m scripts.seed_catalog && uvicorn ...`.
3. **Frontend**: Deploy root repo to Vercel with `VITE_API_BASE_URL=https://your-backend-url/api/v1`, build command `npm run build`, output directory `dist`.

---

## 5. Important Governance Notes

- Readiness scores and modeled penalty exposures are **internal assessment metrics**, not legal advice or regulatory certification.
- **Integrity vs Authenticity**: SHA-256 fingerprints verify evidence file bytes have not changed since upload; they do **not** prove independent third-party authenticity (`authenticityStatus: "unverified_self_submitted"`).
- **Simulated vs Real**: Tabletop drift/incident exercises are explicitly flagged `isSimulated: true` and cannot be marked as verified regulatory submissions.
- **No Fake External Actions**: Resolving a drift alert tracks internal workflow state; external infrastructure remediation and CERT-In/DPBI filings are never claimed automated or verified unless explicitly recorded with real references.
- **Zero Raw PII Persistence**: `/api/v1/scanner/scan` stores aggregate entity counts, checksum counts, risk score and safe metadata only. Raw input, excerpts and payload digests are not persisted.

## 6. Private Supabase Storage and deployment session configuration

For the first local run, leave `EVIDENCE_STORAGE_BACKEND=local`. A fresh project must use synthetic inputs only.

For persistent cloud storage:
1. In your Supabase project create a **private** bucket called `pramaanix-evidence`, with a 5 MB upload limit. Do not permit anonymous or public reads or writes; only the authenticated backend service should access objects.
2. In the backend environment set `EVIDENCE_STORAGE_BACKEND=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET=pramaanix-evidence`. Never put the service role key in the browser or in a VITE_* variable. The backend scopes metadata lookup by organization and generates object keys. Keep database credentials separate.
3. Use a fresh PostgreSQL database for the prototype. Set `DATABASE_URL` to the project session-pooler URI with the psycopg driver, TLS, and URL-encoded password. Run `alembic upgrade head` and `python -m scripts.seed_catalog`. Never paste the URI or private keys into chat.
4. Use same-site custom domains or configure a same-origin API rewrite on the frontend host. For Vercel, create a `vercel.json` after the actual backend hostname is known:

```json
{
  "rewrites": [
    {"source": "/api/:path*", "destination": "https://YOUR-REAL-BACKEND-HOST/api/:path*"}
  ]
}
```

Set frontend `VITE_API_BASE_URL=/api/v1`, backend `CORS_ORIGINS` to the exact frontend origin, `COOKIE_SECURE=true`, and `COOKIE_SAMESITE=lax`. Verify browser registration, refresh, logout, evidence upload and export on deployed domains. Direct cross-site cookies may be blocked by browser privacy protections; avoid relying on them. The local Vite proxy already keeps requests same-origin.

Cloud setup is prepared, **not tested against a real Supabase project**. Test storage authorization, bucket privacy, re-verification after restart, PostgreSQL migration, and session handling before use. Ensure the runtime database role is limited, database backup and retention policies are established, and audit history cannot be altered by normal application users. Current hash chains are tamper-evident application records, not an independently anchored or immutable ledger.
