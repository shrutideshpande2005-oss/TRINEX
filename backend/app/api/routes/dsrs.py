from __future__ import annotations

from datetime import timedelta
from typing import List
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.core.uploads import read_and_validate_evidence_upload
from app.db.models import DsrRequest, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse, MessageResponse
from app.schemas.governance import DsrCreate, DsrOut, DsrUpdate
from app.services.audit import record_audit_event
from app.services.compliance_engine import record_readiness_snapshot

router = APIRouter(prefix="/dsrs", tags=["Data Principal Rights (DSR)"])

_ORDER = ["pending", "in_progress", "cascading", "resolved"]


def _serialize_dsr(r: DsrRequest) -> DsrOut:
    now = utcnow()
    due = r.sla_due_at
    if due.tzinfo is None:
        from datetime import timezone
        due = due.replace(tzinfo=timezone.utc)
    hours_left = max(0, int((due - now).total_seconds() // 3600))
    return DsrOut(
        id=r.id,
        principalMasked=r.principal_masked,
        name=r.name,
        type=r.type,
        channel=r.channel,
        receivedAt=iso_utc(r.received_at) or "",
        slaHoursRemaining=hours_left if r.status != "resolved" else 0,
        status=r.status,
        systemsCount=r.systems_count,
        note=r.note,
        erasureProofSha256=r.erasure_proof_sha256,
        erasureProofType=r.erasure_proof_type,
        erasureProofReviewer=r.erasure_proof_reviewer_email,
        erasureProofReviewedAt=iso_utc(r.erasure_proof_reviewed_at),
        erasureProofLabel="self-submitted evidence" if r.erasure_proof_sha256 else None,
    )


@router.get("", response_model=ApiResponse[List[DsrOut]])
def list_dsrs(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(db.scalars(select(DsrRequest).where(DsrRequest.org_id == org.id).order_by(desc(DsrRequest.received_at))))
    return ApiResponse(data=[_serialize_dsr(r) for r in rows])


@router.post("", response_model=ApiResponse[DsrOut], status_code=status.HTTP_201_CREATED)
def create_dsr(
    payload: DsrCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    now = utcnow()
    r = DsrRequest(
        id=new_id("DSR"),
        org_id=org.id,
        principal_masked=payload.principalMasked.strip(),
        name=payload.name.strip(),
        type=payload.type,
        channel=payload.channel,
        received_at=now,
        sla_due_at=now + timedelta(hours=payload.slaHours),
        status="pending",
        systems_count=payload.systemsCount,
        note=payload.note.strip(),
    )
    db.add(r)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="dsr_created")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="dsr.created",
        resource_type="dsr_request",
        resource_id=r.id,
        details={"type": r.type, "channel": r.channel},
    )
    db.commit()
    db.refresh(r)
    return ApiResponse(data=_serialize_dsr(r), message="DSR ticket logged.")


@router.post("/{dsr_id}/resolve-with-proof", response_model=ApiResponse[DsrOut])
async def resolve_erasure_with_proof(
    dsr_id: str,
    proof_type: str = Form(...),
    file: UploadFile = File(...),
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    r = db.execute(
        select(DsrRequest).where(DsrRequest.id == dsr_id, DsrRequest.org_id == org.id)
    ).scalar_one_or_none()
    if r is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="DSR ticket not found.")
    if r.type != "Erasure":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Proof-based closure is only for erasure requests.")
    if r.status == "resolved":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Erasure request is already resolved.")
    if proof_type not in {"rescan", "deletion_record"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Proof type must be a re-scan result or deletion record.",
        )

    try:
        _, _, _, proof_bytes, proof_sha256 = await read_and_validate_evidence_upload(file)
        del proof_bytes
    finally:
        await file.close()

    now = utcnow()
    previous_status = r.status
    r.erasure_proof_sha256 = proof_sha256
    r.erasure_proof_type = proof_type
    r.erasure_proof_reviewer_email = user.email
    r.erasure_proof_reviewed_at = now
    r.status = "resolved"
    db.flush()
    record_readiness_snapshot(db, org.id, reason="erasure_resolved_with_proof")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="dsr.erasure_resolved_with_proof",
        resource_type="dsr_request",
        resource_id=r.id,
        details={
            "from": previous_status,
            "to": "resolved",
            "proofType": proof_type,
            "proofSha256": proof_sha256,
            "evidenceLabel": "self-submitted evidence",
        },
    )
    db.commit()
    db.refresh(r)
    return ApiResponse(data=_serialize_dsr(r), message="Erasure request resolved with self-submitted evidence.")


@router.patch("/{dsr_id}", response_model=ApiResponse[DsrOut])
def update_dsr(
    dsr_id: str,
    payload: DsrUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    r = db.execute(select(DsrRequest).where(DsrRequest.id == dsr_id, DsrRequest.org_id == org.id)).scalar_one_or_none()
    if r is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="DSR ticket not found.")
    if r.type == "Erasure" and payload.status == "resolved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Erasure requests require an uploaded re-scan result or deletion record for resolution.",
        )
    if payload.status is not None:
        r.status = payload.status
    if payload.note is not None:
        r.note = payload.note
    if payload.systemsCount is not None:
        r.systems_count = payload.systemsCount
    db.flush()
    record_readiness_snapshot(db, org.id, reason="dsr_updated")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="dsr.updated",
        resource_type="dsr_request",
        resource_id=r.id,
        details=payload.model_dump(exclude_unset=True),
    )
    db.commit()
    db.refresh(r)
    return ApiResponse(data=_serialize_dsr(r), message="DSR updated.")


@router.post("/{dsr_id}/advance", response_model=ApiResponse[DsrOut])
def advance_dsr(
    dsr_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    r = db.execute(select(DsrRequest).where(DsrRequest.id == dsr_id, DsrRequest.org_id == org.id)).scalar_one_or_none()
    if r is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="DSR ticket not found.")
    idx = _ORDER.index(r.status) if r.status in _ORDER else 0
    prev_status = r.status
    next_status = _ORDER[min(len(_ORDER) - 1, idx + 1)]
    if r.type == "Erasure" and next_status == "resolved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Erasure requests require an uploaded re-scan result or deletion record for resolution.",
        )
    r.status = next_status
    db.flush()
    record_readiness_snapshot(db, org.id, reason="dsr_advanced")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="dsr.advanced",
        resource_type="dsr_request",
        resource_id=r.id,
        details={"from": prev_status, "to": r.status},
    )
    db.commit()
    db.refresh(r)
    return ApiResponse(data=_serialize_dsr(r), message=f"DSR moved to {r.status.replace('_', ' ').upper()}.")


@router.delete("/{dsr_id}", response_model=MessageResponse)
def delete_dsr(
    dsr_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    r = db.execute(select(DsrRequest).where(DsrRequest.id == dsr_id, DsrRequest.org_id == org.id)).scalar_one_or_none()
    if r is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="DSR ticket not found.")
    db.delete(r)
    record_audit_event(db, org_id=org.id, actor=user, action="dsr.deleted", resource_type="dsr_request", resource_id=dsr_id)
    db.commit()
    return MessageResponse(message="DSR ticket deleted.")
