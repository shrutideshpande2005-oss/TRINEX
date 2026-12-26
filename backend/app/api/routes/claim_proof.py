from __future__ import annotations

from pathlib import Path
from typing import Dict, List
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.core.uploads import (
    read_and_validate_evidence_upload,
    read_evidence_bytes,
    sha256_bytes,
    store_evidence_bytes,
)
from app.db.models import (
    ClaimProofHistory,
    ControlAssessment,
    EvidenceArtifact,
    Organization,
    RegulatoryControl,
    User,
)
from app.db.session import get_db
from app.schemas.claim_proof import (
    ClaimProofHistoryOut,
    ClaimUpsertRequest,
    ControlClaimProofOut,
    EvidenceArtifactOut,
    IntegrityVerificationOut,
)
from app.schemas.common import ApiResponse, METRIC_DISCLAIMER
from app.services.audit import append_claim_proof_history, record_audit_event
from app.services.compliance_engine import record_readiness_snapshot
from app.services.drift_detector import create_contradiction_drift
from app.services.evidence_validator import (
    INTEGRITY_VS_AUTHENTICITY_NOTE,
    validate_evidence_against_claim,
)

router = APIRouter(prefix="/claim-proof", tags=["Claim vs Proof Verification"])


def _serialize_evidence(ev: EvidenceArtifact) -> EvidenceArtifactOut:
    return EvidenceArtifactOut(
        id=ev.id,
        controlId=ev.control_id,
        originalFilename=ev.original_filename,
        contentType=ev.content_type,
        fileFormat=ev.file_format,
        sizeBytes=ev.size_bytes,
        sha256Hash=ev.sha256_hash,
        integrityStatus="sha256_recorded",
        authenticityStatus=ev.authenticity_status,
        authenticityNote=(
            "Integrity (SHA-256) confirms bytes match upload. "
            "Authenticity is 'unverified_self_submitted' — not independently certified."
        ),
        validationSummary=dict(ev.validation_summary or {}),
        uploadedBy=ev.uploaded_by,
        uploadedAt=iso_utc(ev.uploaded_at) or "",
    )


def _get_or_init_assessment(db: Session, org_id: str, ctrl: RegulatoryControl) -> ControlAssessment:
    db.execute(select(Organization.id).where(Organization.id == org_id).with_for_update()).scalar_one()
    ca = db.execute(
        select(ControlAssessment).where(
            ControlAssessment.org_id == org_id,
            ControlAssessment.control_id == ctrl.id,
        )
    ).scalar_one_or_none()
    if ca is None:
        ca = ControlAssessment(
            id=new_id("CLM"),
            org_id=org_id,
            control_id=ctrl.id,
            organizational_claim="",
            claim_status="unassessed",
            verification_status="unverified",
            automated_validation_result={},
            regulatory_reference=f"{ctrl.framework} · {ctrl.clause}",
        )
        db.add(ca)
        db.flush()
    return ca


def _build_control_claim_out(
    ctrl: RegulatoryControl,
    ca: ControlAssessment | None,
    ev: EvidenceArtifact | None,
    ev_count: int,
) -> ControlClaimProofOut:
    return ControlClaimProofOut(
        controlId=ctrl.id,
        framework=ctrl.framework,
        clause=ctrl.clause,
        title=ctrl.title,
        category=ctrl.category,
        maxPenaltyLabel=ctrl.max_penalty_label,
        maxPenaltyCr=ctrl.max_penalty_cr,
        evidenceProfile=ctrl.evidence_profile,
        expectedEvidenceHint=ctrl.expected_evidence_hint,
        regulatoryReference=f"{ctrl.framework} · {ctrl.clause}",
        organizationalClaim=ca.organizational_claim if ca else "",
        claimStatus=ca.claim_status if ca else "unassessed",
        verificationStatus=ca.verification_status if ca else "unverified",  # type: ignore[arg-type]
        automatedValidationResult=dict(ca.automated_validation_result or {}) if ca else {},
        latestEvidence=_serialize_evidence(ev) if ev else None,
        evidenceCount=ev_count,
        verifiedAt=iso_utc(ca.verified_at) if ca else None,
        updatedAt=iso_utc(ca.updated_at) if ca else None,
        integrityVsAuthenticityNote=INTEGRITY_VS_AUTHENTICITY_NOTE,
    )


@router.get("", response_model=ApiResponse[List[ControlClaimProofOut]])
def list_claim_proof_controls(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    controls = list(db.scalars(select(RegulatoryControl).order_by(RegulatoryControl.framework, RegulatoryControl.id)))
    assessments: Dict[str, ControlAssessment] = {
        ca.control_id: ca
        for ca in db.scalars(select(ControlAssessment).where(ControlAssessment.org_id == org.id))
    }
    ev_ids = [ca.latest_evidence_id for ca in assessments.values() if ca.latest_evidence_id]
    ev_map: Dict[str, EvidenceArtifact] = {}
    if ev_ids:
        for ev in db.scalars(select(EvidenceArtifact).where(EvidenceArtifact.id.in_(ev_ids))):
            ev_map[ev.id] = ev

    counts = dict(
        db.execute(
            select(EvidenceArtifact.control_id, func.count(EvidenceArtifact.id))
            .where(EvidenceArtifact.org_id == org.id)
            .group_by(EvidenceArtifact.control_id)
        ).all()
    )

    data = []
    for ctrl in controls:
        ca = assessments.get(ctrl.id)
        ev = ev_map.get(ca.latest_evidence_id) if (ca and ca.latest_evidence_id) else None
        data.append(_build_control_claim_out(ctrl, ca, ev, counts.get(ctrl.id, 0)))
    return ApiResponse(data=data, disclaimer=METRIC_DISCLAIMER)


@router.put("/{control_id}/claim", response_model=ApiResponse[ControlClaimProofOut])
def upsert_claim(
    control_id: str,
    payload: ClaimUpsertRequest,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    ctrl = db.get(RegulatoryControl, control_id)
    if ctrl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regulatory control not found.")

    ca = _get_or_init_assessment(db, org.id, ctrl)
    prev_status = ca.verification_status
    if payload.claimStatus == "not_applicable" and not payload.organizationalClaim.strip():
        raise HTTPException(422, "Provide a justification for not applicable.")
    ca.organizational_claim = payload.organizationalClaim.strip()
    ca.verified_at = None
    ca.automated_validation_result = {}
    ca.verification_status = "unverified"
    ca.claim_status = payload.claimStatus
    ca.updated_by = user.id

    if payload.claimStatus == "not_applicable":
        ca.verification_status = "not_applicable"
        ca.verified_at = utcnow()
    elif ca.latest_evidence_id:
        ev = db.get(EvidenceArtifact, ca.latest_evidence_id)
        raw = read_evidence_bytes(ev.storage_key) if ev else None
        if ev and raw is not None and sha256_bytes(raw) == ev.sha256_hash:
            val_res = validate_evidence_against_claim(
                control_id=ctrl.id,
                evidence_profile=ctrl.evidence_profile,
                organizational_claim=ca.organizational_claim,
                claim_status=ca.claim_status,
                raw_bytes=raw,
                file_format=ev.file_format,
            )
            ca.automated_validation_result = val_res
            ca.verification_status = val_res["verificationStatus"]
            ca.verified_at = utcnow()
            if val_res.get("contradictionDetected"):
                create_contradiction_drift(db, org_id=org.id, control_id=ctrl.id, framework=ctrl.framework, clause=ctrl.clause, control_title=ctrl.title, evidence_id=ev.id, evidence_filename=ev.original_filename, summary=val_res["summary"], max_penalty_cr=ctrl.max_penalty_cr)
        else:
            ca.automated_validation_result = {"summary": "Evidence missing or integrity mismatch; upload again."}
    else:
        ca.verification_status = "unverified"

    ev_obj = db.get(EvidenceArtifact, ca.latest_evidence_id) if ca.latest_evidence_id else None
    ev_count = int(
        db.execute(
            select(func.count(EvidenceArtifact.id)).where(
                EvidenceArtifact.org_id == org.id, EvidenceArtifact.control_id == ctrl.id
            )
        ).scalar()
        or 0
    )

    append_claim_proof_history(
        db,
        org_id=org.id,
        control_id=ctrl.id,
        evidence_id=ca.latest_evidence_id,
        event_type="claim_updated",
        previous_status=prev_status,
        new_status=ca.verification_status,
        claim_snapshot=ca.organizational_claim,
        validation_snapshot=dict(ca.automated_validation_result or {}),
        sha256_fingerprint=ev_obj.sha256_hash if ev_obj else None,
        actor=user,
    )
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="claim_proof.claim_updated",
        resource_type="control_assessment",
        resource_id=ca.id,
        details={"controlId": ctrl.id, "claimStatus": ca.claim_status, "verificationStatus": ca.verification_status},
    )
    record_readiness_snapshot(db, org.id, reason="claim_updated")
    db.commit()
    db.refresh(ca)
    return ApiResponse(
        data=_build_control_claim_out(ctrl, ca, ev_obj, ev_count),
        message="Organizational claim saved. Upload evidence to verify.",
    )


@router.post("/{control_id}/evidence", response_model=ApiResponse[ControlClaimProofOut], status_code=status.HTTP_201_CREATED)
async def upload_evidence(
    control_id: str,
    file: UploadFile = File(...),
    organizational_claim: str = Form(default=""),
    claim_status: str = Form(default=""),
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    """
    Upload structured evidence (JSON, CSV, YAML, INI, CONF, TOML, TXT),
    compute SHA-256 integrity fingerprint, validate what the file actually demonstrates,
    record append-only history, and automatically raise a Drift Alert on contradiction.
    """
    ctrl = db.get(RegulatoryControl, control_id)
    if ctrl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regulatory control not found.")

    if len(organizational_claim) > 4000:
        raise HTTPException(422, "Claim too long.")
    if claim_status and claim_status not in ("unassessed", "compliant", "partial", "gap", "not_applicable"):
        raise HTTPException(422, "Invalid claim status.")
    ca = _get_or_init_assessment(db, org.id, ctrl)
    if (claim_status or ca.claim_status) == "not_applicable" and not (organizational_claim.strip() or ca.organizational_claim.strip()):
        raise HTTPException(422, "Provide a justification for not applicable.")
    safe_name, file_format, content_type, raw, digest = await read_and_validate_evidence_upload(file)
    ext = Path(safe_name).suffix.lower() or ".txt"
    storage_key = store_evidence_bytes(org.id, ext, raw)
    prev_status = ca.verification_status
    if organizational_claim.strip():
        ca.organizational_claim = organizational_claim.strip()
    if claim_status in ("unassessed", "compliant", "partial", "gap", "not_applicable"):
        ca.claim_status = claim_status
    # Do not silently invent a compliant organizational claim.

    validation = validate_evidence_against_claim(
        control_id=ctrl.id,
        evidence_profile=ctrl.evidence_profile,
        organizational_claim=ca.organizational_claim,
        claim_status=ca.claim_status,
        raw_bytes=raw,
        file_format=file_format,
    )

    ev = EvidenceArtifact(
        id=new_id("EVD"),
        org_id=org.id,
        control_id=ctrl.id,
        original_filename=safe_name,
        storage_key=storage_key,
        content_type=content_type,
        file_format=file_format,
        size_bytes=len(raw),
        sha256_hash=digest,
        authenticity_status="unverified_self_submitted",
        validation_summary=validation,
        uploaded_by=user.id,
        uploaded_at=utcnow(),
    )
    db.add(ev)
    db.flush()

    ca.latest_evidence_id = ev.id
    ca.automated_validation_result = validation
    ca.verification_status = validation["verificationStatus"]
    ca.verified_at = utcnow()
    ca.updated_by = user.id

    if validation.get("contradictionDetected"):
        create_contradiction_drift(
            db,
            org_id=org.id,
            control_id=ctrl.id,
            framework=ctrl.framework,
            clause=ctrl.clause,
            control_title=ctrl.title,
            evidence_id=ev.id,
            evidence_filename=safe_name,
            summary=validation["summary"],
            max_penalty_cr=ctrl.max_penalty_cr,
        )

    append_claim_proof_history(
        db,
        org_id=org.id,
        control_id=ctrl.id,
        evidence_id=ev.id,
        event_type="evidence_uploaded",
        previous_status=prev_status,
        new_status=ca.verification_status,
        claim_snapshot=ca.organizational_claim,
        validation_snapshot=validation,
        sha256_fingerprint=digest,
        actor=user,
    )
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="claim_proof.evidence_uploaded",
        resource_type="evidence_artifact",
        resource_id=ev.id,
        details={
            "controlId": ctrl.id,
            "filename": safe_name,
            "sha256": digest,
            "verificationStatus": ca.verification_status,
            "contradictionDetected": validation.get("contradictionDetected", False),
            "authenticityStatus": "unverified_self_submitted",
        },
    )
    record_readiness_snapshot(db, org.id, reason="evidence_uploaded")
    db.commit()
    db.refresh(ca)
    db.refresh(ev)

    ev_count = int(
        db.execute(
            select(func.count(EvidenceArtifact.id)).where(
                EvidenceArtifact.org_id == org.id, EvidenceArtifact.control_id == ctrl.id
            )
        ).scalar()
        or 0
    )

    msg = f"Evidence validated: {validation['verificationStatus'].upper().replace('_', ' ')}."
    if validation.get("contradictionDetected"):
        msg += " Drift Alert raised in Drift Radar."
    return ApiResponse(data=_build_control_claim_out(ctrl, ca, ev, ev_count), message=msg)


@router.get("/{control_id}/history", response_model=ApiResponse[List[ClaimProofHistoryOut]])
def control_history(
    control_id: str,
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(ClaimProofHistory)
            .where(ClaimProofHistory.org_id == org.id, ClaimProofHistory.control_id == control_id)
            .order_by(desc(ClaimProofHistory.created_at))
        )
    )
    return ApiResponse(
        data=[
            ClaimProofHistoryOut(
                id=r.id,
                controlId=r.control_id,
                evidenceId=r.evidence_id,
                eventType=r.event_type,
                previousStatus=r.previous_status,
                newStatus=r.new_status,
                claimSnapshot=r.claim_snapshot,
                validationSnapshot=dict(r.validation_snapshot or {}),
                sha256Fingerprint=r.sha256_fingerprint,
                actorEmail=r.actor_email,
                prevEntryHash=r.prev_entry_hash,
                entryHash=r.entry_hash,
                createdAt=iso_utc(r.created_at) or "",
            )
            for r in rows
        ]
    )


@router.get("/evidence/{evidence_id}/verify-integrity", response_model=ApiResponse[IntegrityVerificationOut])
def verify_evidence_integrity(
    evidence_id: str,
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.execute(
        select(EvidenceArtifact).where(EvidenceArtifact.id == evidence_id, EvidenceArtifact.org_id == org.id)
    ).scalar_one_or_none()
    if ev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evidence artifact not found.")

    raw = read_evidence_bytes(ev.storage_key)
    if raw is None:
        return ApiResponse(
            data=IntegrityVerificationOut(
                evidenceId=ev.id,
                controlId=ev.control_id,
                originalFilename=ev.original_filename,
                recordedSha256=ev.sha256_hash,
                computedSha256=None,
                integrityValid=False,
                integrityStatus="artifact_missing",
                authenticityStatus=ev.authenticity_status,
                explanation="Stored evidence bytes could not be found at expected storage key.",
                checkedAt=iso_utc(utcnow()) or "",
            )
        )

    computed = sha256_bytes(raw)
    valid = computed == ev.sha256_hash
    return ApiResponse(
        data=IntegrityVerificationOut(
            evidenceId=ev.id,
            controlId=ev.control_id,
            originalFilename=ev.original_filename,
            recordedSha256=ev.sha256_hash,
            computedSha256=computed,
            integrityValid=valid,
            integrityStatus="integrity_verified" if valid else "integrity_mismatch",
            authenticityStatus=ev.authenticity_status,
            explanation=(
                "SHA-256 matches recorded upload fingerprint (bytes unaltered). "
                "NOTE: This verifies INTEGRITY only, NOT independent AUTHENTICITY."
                if valid
                else "WARNING: Computed SHA-256 does NOT match the recorded fingerprint! Evidence file may have been tampered with."
            ),
            checkedAt=iso_utc(utcnow()) or "",
        )
    )


@router.post("/evidence/{evidence_id}/verify-integrity", response_model=ApiResponse[IntegrityVerificationOut])
def recheck_evidence_integrity(
    evidence_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    db.execute(select(Organization.id).where(Organization.id == org.id).with_for_update()).scalar_one()
    result = verify_evidence_integrity(evidence_id, org, user, db)
    if not result.data.integrityValid:
        ca = db.scalar(select(ControlAssessment).where(
            ControlAssessment.org_id == org.id, ControlAssessment.latest_evidence_id == evidence_id))
        if ca and ca.verification_status != "unverified":
            previous = ca.verification_status
            ca.verification_status = "unverified"
            ca.verified_at = None
            ca.automated_validation_result = {"summary": result.data.explanation}
            append_claim_proof_history(db, org_id=org.id, control_id=ca.control_id, evidence_id=evidence_id,
                event_type="integrity_failed", previous_status=previous, new_status="unverified",
                claim_snapshot=ca.organizational_claim, validation_snapshot=ca.automated_validation_result,
                sha256_fingerprint=result.data.recordedSha256, actor=user)
            record_audit_event(db, org_id=org.id, actor=user, action="evidence.integrity_failed",
                resource_type="evidence_artifact", resource_id=evidence_id)
            record_readiness_snapshot(db, org.id, reason="evidence_integrity_failed")
            db.commit()
    return result
