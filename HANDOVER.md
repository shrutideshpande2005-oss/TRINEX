# PRAMAANIX — pre-Supabase handover

Privacy. Compliance. Proven.

## Delivered changes
- Rebranded UI, logo/favicon, metadata, reports, application configuration and code identifiers. New cookie name, JWT issuer, default local database and bucket names require a fresh login; ZIP intentionally excludes old runtime databases.
- Conservatively require defined evidence checks; evaluate every top-level JSON/CSV record; block ambiguous nested record arrays; report record indices; reject unsupported payload structure and remove raw evidence values from summaries.
- Prevent incomplete evidence from being labelled verified. Require a justification for not-applicable claims; re-evaluate on claim updates; reject changed/missing artifacts during re-evaluation; explicit recheck invalidates latest assessment. GET integrity lookup remains read-only, POST performs invalidation. One unresolved contradiction per control is reused.
- Preserve scanner algorithm; save only aggregate metrics and safe metadata; migration scrubs previously saved excerpt, source label and digest columns. Original input still exists transiently in the scan response; scanner cannot guarantee detection of every identifier. Do not enter real customer data in the prototype.
- Added private Supabase Storage adapter, local storage remains default. Added authenticated report download, CSV formula neutralization, config/secret checks, origin guard, process-local login rate limit and PostgreSQL organization-row lock for audit append; excluded local artifacts and environment secrets. Hash chain concurrency/DB enforcement still requires live testing.
- Corrected selected regulatory mapping/timing and added source-linked scope guidance.

## Actual verification
- 14 standalone algorithm assertions executed successfully (12 evidence validation tests, 2 scanner tests), including original tests and new regressions.
- Python source syntax compiled successfully (application, migrations, tests).
- Full database-dependent pytest: NOT run in the current review environment; SQLAlchemy, Alembic, pytest and Argon2 dependencies missing; package installation failed because no distributions were available.
- Frontend type-check/build: attempted, but uploaded node_modules contains Mac-specific TypeScript binaries and the Linux executable is unavailable. Run fresh npm install and build on your Mac. No browser end-to-end test performed here.
- Supabase/PostgreSQL, storage SDK, deployed authentication and audit concurrency not tested live.
- Regulatory review limited to the specific official sources and corrections in docs/REGULATORY_REVIEW.md, not an exhaustive legal audit. Other legacy legal statements require review.

## Next actions
1. Extract this new ZIP into a separate directory; preserve original project as backup. Use fresh dependencies.
2. Follow README and docs/DEPLOYMENT.md. For local testing copy backend/.env.example to backend/.env; it defaults to SQLite. Generate SECRET_KEY locally. Run Alembic, seed, and start API.
3. Run all backend tests: `cd backend && python -m pytest -v`. Run frontend checks from root: `npm install --legacy-peer-deps && npm run build && npm run lint`.
4. Test browser registration/sign-in, asset creation, dashboard persistence, complete/incomplete/contradictory evidence uploads, integrity recheck and exports.
5. Configure Supabase PostgreSQL and private bucket. Required environment variable names: DATABASE_URL, SECRET_KEY, APP_ENV, CORS_ORIGINS, COOKIE_SECURE, COOKIE_SAMESITE, EVIDENCE_STORAGE_BACKEND, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET; frontend VITE_API_BASE_URL.
6. Repeat API and browser checks on PostgreSQL before deploying. Test multi-tenant authorization and restart persistence. Use synthetic inputs.
7. Deploy backend to Render and frontend to Vercel with same-origin proxy or same-site custom domains.

Architecture remains React + Vite + TypeScript / FastAPI + SQLAlchemy + Alembic. Existing API routes preserved plus explicit integrity recheck POST. The existing 18 models remain; migration 0002 clears legacy scan metadata.

## Remaining limitations
No claim of production readiness. File uploads and DB operations are not a single atomic transaction (orphan object cleanup is pending); storage retention/backup, distributed rate limiting, stronger session revocation/CSRF defense, audit DB permissions and independent anchoring, exact regulatory applicability, and complete browser-level validation are still needed. Prior audit event details and historic backups are not retroactively erased by the scan migration; use fresh demo data. Claim vs Proof validates structured self-submitted fields, not independent source authenticity or arbitrary natural-language claims.
