from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.db.models import (
    Consent,
    ControlAssessment,
    DataAsset,
    DriftAlert,
    DsrRequest,
    Incident,
    Organization,
    RegulatoryControl,
    User,
    Vendor,
)
from app.db.session import get_db
from app.schemas.common import ApiResponse, METRIC_DISCLAIMER
from app.schemas.governance import RegulatoryControlOut
from app.services.compliance_engine import evaluate_control_status

router = APIRouter(prefix="/controls", tags=["Regulatory Control Matrix"])


@router.get("", response_model=ApiResponse[List[RegulatoryControlOut]])
def list_controls(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    controls = list(db.scalars(select(RegulatoryControl).order_by(RegulatoryControl.framework, RegulatoryControl.id)))
    assets = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org.id)))
    vendors = list(db.scalars(select(Vendor).where(Vendor.org_id == org.id)))
    consents = list(db.scalars(select(Consent).where(Consent.org_id == org.id)))
    drifts = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org.id)))
    dsrs = list(db.scalars(select(DsrRequest).where(DsrRequest.org_id == org.id)))
    incidents = list(db.scalars(select(Incident).where(Incident.org_id == org.id)))
    assessments = {
        ca.control_id: ca
        for ca in db.scalars(select(ControlAssessment).where(ControlAssessment.org_id == org.id))
    }

    out: List[RegulatoryControlOut] = []
    for ctrl in controls:
        st, reason = evaluate_control_status(
            ctrl,
            assets=assets,
            vendors=vendors,
            consents=consents,
            drifts=drifts,
            dsrs=dsrs,
            incidents=incidents,
            assessment=assessments.get(ctrl.id),
        )
        out.append(
            RegulatoryControlOut(
                id=ctrl.id,
                framework=ctrl.framework,
                clause=ctrl.clause,
                title=ctrl.title,
                requirement=ctrl.requirement,
                maxPenaltyLabel=ctrl.max_penalty_label,
                maxPenaltyCr=ctrl.max_penalty_cr,
                category=ctrl.category,
                remediationGuide=ctrl.remediation_guide,
                weight=ctrl.weight,
                evidenceProfile=ctrl.evidence_profile,
                expectedEvidenceHint=ctrl.expected_evidence_hint,
                status=st,
                statusReason=reason,
            )
        )
    return ApiResponse(data=out, disclaimer=METRIC_DISCLAIMER)
