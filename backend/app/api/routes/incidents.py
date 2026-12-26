from __future__ import annotations

from datetime import timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.db.models import Incident, IncidentChecklistItem, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.governance import IncidentChecklistItemOut, IncidentCreate, IncidentFilingUpdate, IncidentOut
from app.services.audit import record_audit_event
from app.services.compliance_engine import record_readiness_snapshot

router = APIRouter(prefix="/incidents", tags=["Incident Management"])


def _serialize_incident(inc: Incident) -> IncidentOut:
    dt = inc.detected_at
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return IncidentOut(
        id=inc.id,
        title=inc.title,
        vector=inc.vector,
        severity=inc.severity,
        incidentKind=inc.incident_kind,
        isSimulated=inc.is_simulated,
        detectedAtMs=int(dt.timestamp() * 1000),
        detectedAt=iso_utc(dt) or "",
        certInWindowHours=inc.cert_in_window_hours,
        dpbWindowHours=inc.dpb_window_hours,
        affectedPrincipals=inc.affected_principals,
        dataExposed=list(inc.data_exposed or []),
        status=inc.status,
        filingStatus=inc.filing_status,
        certInFilingRef=inc.cert_in_filing_ref,
        dpbiFilingRef=inc.dpbi_filing_ref,
        filingVerifiedAt=iso_utc(inc.filing_verified_at),
        checklist=[IncidentChecklistItemOut(id=c.id, label=c.label, done=c.done) for c in inc.checklist],
    )


_DEFAULT_REAL_CHECKLIST = [
    "Isolate affected credentials / network scope",
    "Capture forensic evidence snapshot & record SHA-256 hash",
    "Verify NIC/NPL NTP timestamps on affected logs",
    "Prepare CERT-In Annexure-I draft (< 6 hrs) and verify submission externally",
    "Prepare DPBI breach intimation (< 72 hrs) and verify submission externally",
    "Notify affected Data Principals in applicable languages if required",
]

_DEFAULT_DRILL_CHECKLIST = [
    "[DRILL] Isolate simulated affected endpoint",
    "[DRILL] Verify NTP clock integrity on SIEM ingress",
    "[DRILL] Draft mock CERT-In 6-hour Annexure-I packet (do NOT submit externally)",
    "[DRILL] Brief DPO & legal counsel on tabletop lessons learned",
]


@router.get("", response_model=ApiResponse[List[IncidentOut]])
def list_incidents(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(db.scalars(select(Incident).where(Incident.org_id == org.id).order_by(desc(Incident.detected_at))))
    return ApiResponse(data=[_serialize_incident(i) for i in rows])


@router.post("", response_model=ApiResponse[IncidentOut], status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    is_sim = payload.incidentKind == "drill"
    inc = Incident(
        id=new_id("DRL" if is_sim else "INC"),
        org_id=org.id,
        title=payload.title.strip(),
        vector=payload.vector.strip(),
        severity=payload.severity,
        incident_kind=payload.incidentKind,
        is_simulated=is_sim,
        detected_at=utcnow(),
        cert_in_window_hours=payload.certInWindowHours,
        dpb_window_hours=payload.dpbWindowHours,
        affected_principals=payload.affectedPrincipals,
        data_exposed=payload.dataExposed,
        status="active",
        filing_status="not_submitted",
    )
    labels = payload.checklistLabels or (_DEFAULT_DRILL_CHECKLIST if is_sim else _DEFAULT_REAL_CHECKLIST)
    for idx, lbl in enumerate(labels):
        inc.checklist.append(
            IncidentChecklistItem(id=new_id("CHK"), label=lbl, done=False, sort_order=idx)
        )
    db.add(inc)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="incident_created")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="incident.drill_created" if is_sim else "incident.created",
        resource_type="incident",
        resource_id=inc.id,
        details={"title": inc.title, "incidentKind": inc.incident_kind, "isSimulated": is_sim},
        is_simulated=is_sim,
    )
    db.commit()
    db.refresh(inc)
    return ApiResponse(
        data=_serialize_incident(inc),
        message="Simulated drill initiated." if is_sim else "Real incident logged with statutory SLA timers.",
    )


@router.post("/drill", response_model=ApiResponse[IncidentOut], status_code=status.HTTP_201_CREATED)
def trigger_drill(
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    payload = IncidentCreate(
        title="SIMULATED EXERCISE: Tabletop Incident Response Drill",
        vector="Tabletop Exercise · Simulated Credential Compromise",
        severity="critical",
        incident_kind="drill",
        affected_principals=0,
        data_exposed=["Simulated Test Scope Only"],
    )
    return create_incident(payload, org=org, user=user, db=db)


@router.patch("/{incident_id}/checklist/{check_id}", response_model=ApiResponse[IncidentOut])
def toggle_checklist(
    incident_id: str,
    check_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    inc = db.execute(select(Incident).where(Incident.id == incident_id, Incident.org_id == org.id)).scalar_one_or_none()
    if inc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    item = next((c for c in inc.checklist if c.id == check_id), None)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found.")
    item.done = not item.done
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="incident.checklist_toggled",
        resource_type="incident",
        resource_id=inc.id,
        details={"checkId": check_id, "done": item.done},
        is_simulated=inc.is_simulated,
    )
    db.commit()
    db.refresh(inc)
    return ApiResponse(data=_serialize_incident(inc))


@router.post("/{incident_id}/filing", response_model=ApiResponse[IncidentOut])
def update_filing_status(
    incident_id: str,
    payload: IncidentFilingUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """
    Track regulatory filing status honestly.
    Marking 'submitted_verified' REQUIRES a real filing reference ID and explicit verification flag.
    Never claims automated transmission to CERT-In or DPBI.
    """
    inc = db.execute(select(Incident).where(Incident.id == incident_id, Incident.org_id == org.id)).scalar_one_or_none()
    if inc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    if payload.filingStatus == "submitted_verified":
        if inc.is_simulated:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Simulated drills cannot be marked as externally verified regulatory submissions.",
            )
        if not payload.externalVerified or not (payload.certInFilingRef or payload.dpbiFilingRef):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Verified submission status requires externalVerified=true and an actual CERT-In or DPBI acknowledgment reference.",
            )
        inc.filing_verified_at = utcnow()
        inc.status = "reported"
    elif payload.filingStatus == "submitted_unverified":
        inc.status = "contained"
    elif payload.filingStatus == "draft_prepared":
        inc.status = "active" if inc.status == "active" else inc.status

    inc.filing_status = payload.filingStatus
    if payload.certInFilingRef is not None:
        inc.cert_in_filing_ref = payload.certInFilingRef.strip() or None
    if payload.dpbiFilingRef is not None:
        inc.dpbi_filing_ref = payload.dpbiFilingRef.strip() or None

    db.flush()
    record_readiness_snapshot(db, org.id, reason="incident_filing_updated")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="incident.filing_updated",
        resource_type="incident",
        resource_id=inc.id,
        details={
            "filingStatus": inc.filing_status,
            "certInFilingRef": inc.cert_in_filing_ref,
            "dpbiFilingRef": inc.dpbi_filing_ref,
            "externalVerified": payload.externalVerified,
            "note": "Platform records user-entered filing status; it does NOT transmit notifications to external regulators.",
        },
        is_simulated=inc.is_simulated,
    )
    db.commit()
    db.refresh(inc)
    return ApiResponse(
        data=_serialize_incident(inc),
        message="Filing tracking status updated (no external regulatory email was transmitted by this platform).",
    )


@router.get("/{incident_id}/annexure-draft", response_model=ApiResponse[dict])
def annexure_draft(
    incident_id: str,
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inc = db.execute(select(Incident).where(Incident.id == incident_id, Incident.org_id == org.id)).scalar_one_or_none()
    if inc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")

    prefix = "[SIMULATED DRILL — DO NOT SEND] " if inc.is_simulated else ""
    poc_line = (
        f"{org.cert_in_poc_name or 'NOT CONFIGURED'} / {org.cert_in_poc_email or 'NOT CONFIGURED'}"
    )
    draft = (
        f"{prefix}TO: incident@cert-in.org.in\n"
        f"SUBJECT: {prefix}[INITIAL INTIMATION] {inc.id} — Cyber Security Incident (Dir. 70B(6))\n\n"
        f"1. Reporting Entity: {org.name}\n"
        f"2. Designated PoC: {poc_line}\n"
        f"3. Incident Reference: {inc.id}\n"
        f"4. Classification: {'SIMULATED DRILL' if inc.is_simulated else 'REAL INCIDENT'}\n"
        f"5. Severity: {inc.severity.upper()}\n"
        f"6. Attack Vector: {inc.vector}\n"
        f"7. Affected Data Scope: {', '.join(inc.data_exposed or []) or 'Under investigation'}\n"
        f"8. Estimated Data Principals: {inc.affected_principals:,}\n"
        f"9. Detection Timestamp (UTC): {iso_utc(inc.detected_at)}\n"
        f"10. Containment Checklist Progress: {sum(1 for c in inc.checklist if c.done)} / {len(inc.checklist)}\n"
        f"11. External Filing Verification Status: {inc.filing_status.upper()}\n\n"
        "NOTICE: This is a DRAFT generated internally by PRAMAANIX. "
        "It has NOT been submitted to CERT-In or DPBI."
    )
    return ApiResponse(data={"incidentId": inc.id, "isSimulated": inc.is_simulated, "draft": draft})
