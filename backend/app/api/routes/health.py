from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.ids import iso_utc, utcnow
from app.db.session import get_db

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check(response: Response, db: Session = Depends(get_db)):
    db_ok = True
    db_dialect = db.bind.dialect.name if db.bind is not None else "unknown"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
        response.status_code = 503
    settings = get_settings()
    return {
        "ok": db_ok,
        "service": settings.app_name,
        "environment": settings.app_env,
        "database": {"connected": db_ok, "dialect": db_dialect},
        "timestamp": iso_utc(utcnow()),
    }
