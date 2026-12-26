from __future__ import annotations

from contextlib import asynccontextmanager
from collections import defaultdict, deque
from time import monotonic
from threading import Lock
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import SessionLocal, engine
import app.db.models  # noqa: F401
from app.services.catalog import seed_regulatory_catalog


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    if settings.auto_create_schema:
        Base.metadata.create_all(bind=engine)
    if settings.auto_seed_catalog:
        with engine.connect() as conn:
            has_catalog = engine.dialect.has_table(conn, "regulatory_controls")
        if has_catalog:
            db = SessionLocal()
            try:
                seed_regulatory_catalog(db)
            except Exception:
                db.rollback()
            finally:
                db.close()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    if settings.app_env.lower() == "production":
        _ = settings.effective_secret_key
        if not settings.database_url.startswith("postgresql"):
            raise RuntimeError("Production requires PostgreSQL.")
    attempts = defaultdict(deque)
    attempt_lock = Lock()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "DPDP Act 2023 & CERT-In 2022 Privacy Governance and Regulatory Risk Readiness API. "
            "Includes Claim vs Proof evidence-backed verification with SHA-256 integrity fingerprinting."
        ),
        openapi_url=f"{settings.api_v1_prefix}/openapi.json",
        docs_url=f"{settings.api_v1_prefix}/docs",
        redoc_url=f"{settings.api_v1_prefix}/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        origin = request.headers.get("origin")
        if request.method not in ("GET", "HEAD", "OPTIONS") and origin and origin not in settings.cors_origin_list:
            return JSONResponse(status_code=403, content={"detail": "Origin not allowed."})
        if request.method == "POST" and request.url.path in (
            f"{settings.api_v1_prefix}/auth/login", f"{settings.api_v1_prefix}/auth/register"):
            ip = request.client.host if request.client else "unknown"
            now = monotonic()
            with attempt_lock:
                for k in list(attempts):
                    if attempts[k] and now - attempts[k][-1] > 60:
                        del attempts[k]
                if len(attempts) >= 10000 and ip not in attempts:
                    return JSONResponse(status_code=429, content={"detail": "Please retry later."})
                bucket = attempts[ip]
                while bucket and now - bucket[0] > 60:
                    bucket.popleft()
                if len(bucket) >= 12:
                    return JSONResponse(status_code=429, content={"detail": "Too many authentication requests. Retry in one minute."})
                bucket.append(now)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, _exc: Exception):
        return JSONResponse(
            status_code=500,
            content={"ok": False, "detail": "An unexpected internal server error occurred."},
        )

    app.include_router(api_router, prefix=settings.api_v1_prefix)

    @app.get("/")
    def root():
        return {
            "service": settings.app_name,
            "docs": f"{settings.api_v1_prefix}/docs",
            "health": f"{settings.api_v1_prefix}/health",
        }

    return app


app = create_app()
