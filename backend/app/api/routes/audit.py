from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.core.ids import iso_utc
from app.db.models import AuditLog, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.governance import AuditLogOut

router = APIRouter(prefix="/audit", tags=["Audit Logs"])


@router.get("", response_model=ApiResponse[List[AuditLogOut]])
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(AuditLog)
            .where(AuditLog.org_id == org.id)
            .order_by(desc(AuditLog.created_at))
            .limit(limit)
        )
    )
    return ApiResponse(
        data=[
            AuditLogOut(
                id=r.id,
                actorEmail=r.actor_email,
                action=r.action,
                resourceType=r.resource_type,
                resourceId=r.resource_id,
                details=dict(r.details or {}),
                isSimulated=r.is_simulated,
                prevHash=r.prev_hash,
                entryHash=r.entry_hash,
                createdAt=iso_utc(r.created_at) or "",
            )
            for r in rows
        ]
    )
