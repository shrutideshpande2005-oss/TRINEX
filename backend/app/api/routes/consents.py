from __future__ import annotations

from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.db.models import Consent, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse, MessageResponse
from app.schemas.governance import ConsentCreate, ConsentOut, ConsentUpdate
from app.services.audit import record_audit_event
from app.services.catalog import get_multilingual_notice_templates
from app.services.compliance_engine import record_readiness_snapshot
from app.services.drift_detector import run_automated_drift_detection

router = APIRouter(prefix="/consents", tags=["Consent Management"])


def _serialize_consent(c: Consent) -> ConsentOut:
    return ConsentOut(
        id=c.id,
        purpose=c.purpose,
        channel=c.channel,
        language=c.language,
        activeCount=c.active_count,
        withdrawnCount=c.withdrawn_count,
        noticeVersion=c.notice_version,
        darkPatternFlag=c.dark_pattern_flag,
        itemized=c.itemized,
        lastUpdated=iso_utc(c.last_updated_at) or "",
    )


@router.get("/notice-templates", response_model=ApiResponse[Dict[str, Dict[str, str]]])
def notice_templates(org: Organization = Depends(get_current_org)):
    return ApiResponse(data=get_multilingual_notice_templates(org.name))


@router.get("", response_model=ApiResponse[List[ConsentOut]])
def list_consents(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(db.scalars(select(Consent).where(Consent.org_id == org.id).order_by(desc(Consent.created_at))))
    return ApiResponse(data=[_serialize_consent(c) for c in rows])


@router.post("", response_model=ApiResponse[ConsentOut], status_code=status.HTTP_201_CREATED)
def create_consent(
    payload: ConsentCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    now = utcnow()
    c = Consent(
        id=new_id("CNS"),
        org_id=org.id,
        purpose=payload.purpose.strip(),
        channel=payload.channel.strip(),
        language=payload.language,
        active_count=payload.activeCount,
        withdrawn_count=payload.withdrawnCount,
        notice_version=payload.noticeVersion,
        dark_pattern_flag=payload.darkPatternFlag,
        itemized=payload.itemized,
        last_updated_at=now,
    )
    db.add(c)
    db.flush()
    run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="consent_created")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="consent.created",
        resource_type="consent",
        resource_id=c.id,
        details={"purpose": c.purpose, "darkPatternFlag": c.dark_pattern_flag},
    )
    db.commit()
    db.refresh(c)
    return ApiResponse(data=_serialize_consent(c), message="Consent purpose registered.")


@router.patch("/{consent_id}", response_model=ApiResponse[ConsentOut])
def update_consent(
    consent_id: str,
    payload: ConsentUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    c = db.execute(select(Consent).where(Consent.id == consent_id, Consent.org_id == org.id)).scalar_one_or_none()
    if c is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consent record not found.")

    mapping = {
        "purpose": "purpose",
        "channel": "channel",
        "language": "language",
        "activeCount": "active_count",
        "withdrawnCount": "withdrawn_count",
        "noticeVersion": "notice_version",
        "darkPatternFlag": "dark_pattern_flag",
        "itemized": "itemized",
    }
    updates = payload.model_dump(exclude_unset=True)
    for k, val in updates.items():
        setattr(c, mapping[k], val)
    c.last_updated_at = utcnow()
    db.flush()
    run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="consent_updated")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="consent.updated",
        resource_type="consent",
        resource_id=c.id,
        details=updates,
    )
    db.commit()
    db.refresh(c)
    return ApiResponse(data=_serialize_consent(c), message="Consent record updated.")


@router.post("/{consent_id}/patch-notice", response_model=ApiResponse[ConsentOut])
def patch_notice(
    consent_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    c = db.execute(select(Consent).where(Consent.id == consent_id, Consent.org_id == org.id)).scalar_one_or_none()
    if c is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consent record not found.")
    c.dark_pattern_flag = False
    c.itemized = True
    c.notice_version = f"{c.notice_version.split(' ')[0]} (Internal Notice Patched)"
    c.last_updated_at = utcnow()
    db.flush()
    record_readiness_snapshot(db, org.id, reason="consent_patched")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="consent.notice_patched",
        resource_type="consent",
        resource_id=c.id,
        details={"note": "Internal flag cleared. Deploy updated notice template to production UI to complete external remediation."},
    )
    db.commit()
    db.refresh(c)
    return ApiResponse(
        data=_serialize_consent(c),
        message="Internal record updated. Verify live UI deployment separately.",
    )


@router.delete("/{consent_id}", response_model=MessageResponse)
def delete_consent(
    consent_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    c = db.execute(select(Consent).where(Consent.id == consent_id, Consent.org_id == org.id)).scalar_one_or_none()
    if c is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consent record not found.")
    db.delete(c)
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="consent.deleted",
        resource_type="consent",
        resource_id=consent_id,
    )
    db.commit()
    return MessageResponse(message="Consent record deleted.")
