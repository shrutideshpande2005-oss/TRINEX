from __future__ import annotations

import json
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.db.models import Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse, METRIC_DISCLAIMER
from app.services.audit import record_audit_event
from app.services.reports import build_gap_register_csv, build_readiness_dossier

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])


@router.get("/dossier", response_model=ApiResponse[dict])
def get_dossier(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dossier = build_readiness_dossier(db, org)
    return ApiResponse(data=dossier, disclaimer=METRIC_DISCLAIMER)


@router.get("/export/json")
def export_json(
    org: Organization = Depends(get_current_org),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dossier = build_readiness_dossier(db, org)
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="report.exported_json",
        resource_type="report",
        resource_id=dossier["reportId"],
        details={"snapshotSha256": dossier["snapshotSha256"]},
    )
    db.commit()
    filename = f"{dossier['reportId']}.json"
    return Response(
        content=json.dumps(dossier, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/export/csv")
def export_csv(
    org: Organization = Depends(get_current_org),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    csv_text = build_gap_register_csv(db, org)
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="report.exported_csv",
        resource_type="report",
        resource_id="gap-register",
    )
    db.commit()
    filename = f"PRAMAANIX-{org.slug}-gap-register.csv"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
