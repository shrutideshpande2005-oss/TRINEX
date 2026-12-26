from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.db.models import DataAsset, DriftAlert, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.governance import DriftCreate, DriftOut, DriftRemediateRequest
from app.services.audit import record_audit_event
from app.services.compliance_engine import record_readiness_snapshot
from app.services.drift_detector import run_automated_drift_detection

router = APIRouter(prefix="/drifts", tags=["Drift Detection & Remediation"])

_SIMULATED_DRIFT_TEMPLATES = [
    {
        "title": "SIMULATED: Public Read ACL Opened on Statement Archive",
        "source": "simulation://object-storage-exercise",
        "framework": "DPDP 2023",
        "clause": "Section 8(5)",
        "severity": "critical",
        "category": "Configuration",
        "description": "Tabletop simulation exercise testing detection and internal remediation workflow for an exposed object bucket ACL.",
        "penalty_exposure_cr": 250.0,
        "remediation_cmd": "# Simulation only — verify real cloud bucket ACLs externally before closing production tickets.",
        "remediation_action": "Mark Simulation Resolved",
    },
    {
        "title": "SIMULATED: Cross-Border Stream Replica Opened",
        "source": "simulation://stream-egress-exercise",
        "framework": "DPDP 2023",
        "clause": "Section 16",
        "severity": "high",
        "category": "Residency",
        "description": "Simulated exercise modeling an unapproved cross-border streaming mirror.",
        "penalty_exposure_cr": 75.0,
        "remediation_cmd": "# Simulation only — validate real egress rules externally.",
        "remediation_action": "Mark Simulation Resolved",
    },
    {
        "title": "SIMULATED: CERT-In PoC Contact Verification Overdue",
        "source": "simulation://annexure-ii-exercise",
        "framework": "CERT-In 2022",
        "clause": "Dir. 70B(6)(iii)",
        "severity": "high",
        "category": "Process",
        "description": "Simulated governance exercise checking escalation readiness when a designated PoC contact bounces.",
        "penalty_exposure_cr": 15.0,
        "remediation_cmd": "# Simulation only — update real Annexure-II PoC details with CERT-In externally.",
        "remediation_action": "Mark Simulation Resolved",
    },
]


def _serialize_drift(d: DriftAlert) -> DriftOut:
    return DriftOut(
        id=d.id,
        title=d.title,
        source=d.source,
        framework=d.framework,
        clause=d.clause,
        severity=d.severity,
        detectedAt=iso_utc(d.detected_at) or "",
        category=d.category,
        description=d.description,
        penaltyExposureCr=d.penalty_exposure_cr,
        remediationCmd=d.remediation_cmd,
        remediationAction=d.remediation_action,
        resolved=d.resolved,
        remediationStatus=d.remediation_status,
        remediationNote=d.remediation_note,
        externalVerified=d.external_verified,
        isSimulated=d.is_simulated,
        linkedAssetId=d.linked_asset_id,
        linkedControlId=d.linked_control_id,
        linkedEvidenceId=d.linked_evidence_id,
    )


@router.get("", response_model=ApiResponse[List[DriftOut]])
def list_drifts(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org.id).order_by(desc(DriftAlert.detected_at))))
    return ApiResponse(data=[_serialize_drift(d) for d in rows])


@router.post("", response_model=ApiResponse[DriftOut], status_code=status.HTTP_201_CREATED)
def create_drift(
    payload: DriftCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    d = DriftAlert(
        id=new_id("DRF"),
        org_id=org.id,
        linked_asset_id=payload.linkedAssetId,
        linked_control_id=payload.linkedControlId,
        title=payload.title.strip(),
        source=payload.source.strip(),
        framework=payload.framework,
        clause=payload.clause.strip(),
        severity=payload.severity,
        category=payload.category,
        description=payload.description.strip(),
        penalty_exposure_cr=payload.penaltyExposureCr,
        remediation_cmd=payload.remediationCmd,
        remediation_action=payload.remediationAction,
        resolved=False,
        remediation_status="open",
        is_simulated=payload.isSimulated,
        detected_at=utcnow(),
    )
    db.add(d)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="drift_created")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="drift.created",
        resource_type="drift_alert",
        resource_id=d.id,
        details={"title": d.title, "isSimulated": d.is_simulated},
        is_simulated=d.is_simulated,
    )
    db.commit()
    db.refresh(d)
    return ApiResponse(data=_serialize_drift(d), message="Drift alert recorded.")


@router.post("/detect", response_model=ApiResponse[List[DriftOut]])
def run_detection(
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    created = run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="drift_detection_scan")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="drift.detection_run",
        resource_type="organization",
        resource_id=org.id,
        details={"newFindings": len(created)},
    )
    db.commit()
    rows = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org.id).order_by(desc(DriftAlert.detected_at))))
    return ApiResponse(
        data=[_serialize_drift(d) for d in rows],
        message=f"Drift detection completed ({len(created)} new finding(s)).",
    )


@router.post("/simulate", response_model=ApiResponse[DriftOut], status_code=status.HTTP_201_CREATED)
def simulate_drift_exercise(
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """Explicitly creates a SIMULATED tabletop exercise drift alert tagged is_simulated=True."""
    sim_count = len(
        list(db.scalars(select(DriftAlert.id).where(DriftAlert.org_id == org.id, DriftAlert.is_simulated.is_(True))))
    )
    tpl = _SIMULATED_DRIFT_TEMPLATES[sim_count % len(_SIMULATED_DRIFT_TEMPLATES)]
    d = DriftAlert(
        id=new_id("SIM"),
        org_id=org.id,
        **tpl,
        resolved=False,
        remediation_status="open",
        remediation_note="",
        external_verified=False,
        is_simulated=True,
        detected_at=utcnow(),
    )
    db.add(d)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="drift_simulated")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="drift.simulated_exercise",
        resource_type="drift_alert",
        resource_id=d.id,
        details={"title": d.title, "isSimulated": True},
        is_simulated=True,
    )
    db.commit()
    db.refresh(d)
    return ApiResponse(
        data=_serialize_drift(d),
        message="Simulated drift exercise created (tagged SIMULATED — not a real infrastructure incident).",
    )


@router.post("/{drift_id}/remediate", response_model=ApiResponse[DriftOut])
def remediate_drift(
    drift_id: str,
    payload: DriftRemediateRequest = DriftRemediateRequest(),
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """
    Records internal remediation tracking for a drift alert.
    IMPORTANT: Never claims external infrastructure was automatically remediated.
    """
    d = db.execute(select(DriftAlert).where(DriftAlert.id == drift_id, DriftAlert.org_id == org.id)).scalar_one_or_none()
    if d is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Drift alert not found.")

    if not d.resolved:
        d.resolved = True
        d.resolved_at = utcnow()
        d.external_verified = bool(payload.externalVerified)
        d.remediation_status = (
            "closed_simulated"
            if d.is_simulated
            else ("external_verified" if payload.externalVerified else "internal_pending_external_verification")
        )
        d.remediation_note = payload.remediationNote.strip() or (
            "Simulated exercise closed internally."
            if d.is_simulated
            else "Tracked as internally resolved. External system state has NOT been automatically modified or verified."
        )

        # Only update linked internal asset flags if NOT simulated and caller explicitly attested external verification
        if not d.is_simulated and d.external_verified and d.linked_asset_id:
            asset = db.execute(select(DataAsset).where(DataAsset.id == d.linked_asset_id, DataAsset.org_id == org.id)).scalar_one_or_none()
            if asset:
                if d.category in ("Configuration", "Shadow PII") and "Encryption" in d.title:
                    asset.encrypted = True
                if d.category == "Log Integrity":
                    asset.logs_in_india_180d = True
                    asset.retention_days = max(asset.retention_days, 180)
                if d.linked_control_id == "CERT-NTP":
                    asset.ntp_synced = True
                asset.last_scanned_at = utcnow()

        db.flush()
        record_readiness_snapshot(db, org.id, reason="drift_remediated")
        record_audit_event(
            db,
            org_id=org.id,
            actor=user,
            action="drift.remediated",
            resource_type="drift_alert",
            resource_id=d.id,
            details={
                "remediationStatus": d.remediation_status,
                "externalVerified": d.external_verified,
                "note": d.remediation_note,
            },
            is_simulated=d.is_simulated,
        )
        db.commit()
        db.refresh(d)

    msg = (
        "Simulated drift exercise closed."
        if d.is_simulated
        else (
            "Drift resolved with external verification recorded."
            if d.external_verified
            else "Marked internally resolved — external system remediation still requires verification."
        )
    )
    return ApiResponse(data=_serialize_drift(d), message=msg)
