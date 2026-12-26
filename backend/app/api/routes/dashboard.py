from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy import asc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc
from app.core.security import WRITE_ROLES
from app.db.models import Organization, ReadinessSnapshot, User
from app.db.session import get_db
from app.schemas.common import ApiResponse, METRIC_DISCLAIMER
from app.schemas.governance import ComputedMetricsOut, SnapshotPointOut
from app.services.compliance_engine import (
    compute_org_metrics,
    get_readiness_assessment_changes,
    record_readiness_snapshot,
)
from app.services.drift_detector import run_automated_drift_detection

router = APIRouter(prefix="/dashboard", tags=["Dashboard Analytics & Snapshots"])


@router.get("/summary", response_model=ApiResponse[ComputedMetricsOut])
def dashboard_summary(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = compute_org_metrics(db, org.id)
    m["assessmentChanges"] = get_readiness_assessment_changes(db, org.id)
    return ApiResponse(data=ComputedMetricsOut(**m), disclaimer=METRIC_DISCLAIMER)


@router.get("/history", response_model=ApiResponse[List[SnapshotPointOut]])
def dashboard_history(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(ReadinessSnapshot)
            .where(ReadinessSnapshot.org_id == org.id)
            .order_by(asc(ReadinessSnapshot.created_at))
            .limit(90)
        )
    )
    out = [
        SnapshotPointOut(
            id=r.id,
            day=r.created_at.strftime("%b %d %H:%M"),
            createdAt=iso_utc(r.created_at) or "",
            overall=r.overall_score,
            dpdp=r.dpdp_score,
            certIn=r.cert_in_score,
            defconLevel=r.defcon_level,
            penaltyExposureCr=r.penalty_exposure_cr,
            openDrifts=r.open_drifts,
            reason=r.snapshot_reason,
            snapshotSha256=r.snapshot_sha256,
        )
        for r in rows
    ]
    return ApiResponse(data=out, disclaimer=METRIC_DISCLAIMER)


@router.post("/evaluate", response_model=ApiResponse[ComputedMetricsOut])
def run_evaluation(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="manual_evaluation")
    db.commit()
    m = compute_org_metrics(db, org.id)
    m["assessmentChanges"] = get_readiness_assessment_changes(db, org.id)
    return ApiResponse(
        data=ComputedMetricsOut(**m),
        message="Compliance evaluation completed and snapshot recorded.",
        disclaimer=METRIC_DISCLAIMER,
    )
