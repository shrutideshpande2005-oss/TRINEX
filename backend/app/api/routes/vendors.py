from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.db.models import Organization, User, Vendor
from app.db.session import get_db
from app.schemas.common import ApiResponse, MessageResponse
from app.schemas.governance import VendorCreate, VendorOut, VendorUpdate
from app.services.audit import record_audit_event
from app.services.compliance_engine import compute_vendor_risk, record_readiness_snapshot
from app.services.drift_detector import run_automated_drift_detection

router = APIRouter(prefix="/vendors", tags=["Vendor Risk (TPRM)"])


def _serialize_vendor(v: Vendor) -> VendorOut:
    score = compute_vendor_risk(v)
    return VendorOut(
        id=v.id,
        name=v.name,
        category=v.category,
        country=v.country,
        dataShared=list(v.data_shared or []),
        principalsImpacted=v.principals_impacted,
        dpaSigned=v.dpa_signed,
        breachSlaHours=v.breach_sla_hours,
        certStatus=v.cert_status,
        residencyCompliant=v.residency_compliant,
        subProcessorCount=v.sub_processor_count,
        lastAudited=iso_utc(v.last_audited_at) or "",
        dpdpSection=v.dpdp_section,
        offboardingFlagged=v.offboarding_flagged,
        riskScore=score,
    )


@router.get("", response_model=ApiResponse[List[VendorOut]])
def list_vendors(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(db.scalars(select(Vendor).where(Vendor.org_id == org.id).order_by(desc(Vendor.created_at))))
    return ApiResponse(data=[_serialize_vendor(v) for v in rows])


@router.post("", response_model=ApiResponse[VendorOut], status_code=status.HTTP_201_CREATED)
def create_vendor(
    payload: VendorCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    v = Vendor(
        id=new_id("VND"),
        org_id=org.id,
        name=payload.name.strip(),
        category=payload.category.strip(),
        country=payload.country.strip(),
        data_shared=payload.dataShared,
        principals_impacted=payload.principalsImpacted,
        dpa_signed=payload.dpaSigned,
        breach_sla_hours=payload.breachSlaHours,
        cert_status=payload.certStatus,
        residency_compliant=payload.residencyCompliant,
        sub_processor_count=payload.subProcessorCount,
        dpdp_section=payload.dpdpSection,
        offboarding_flagged=payload.offboardingFlagged,
        last_audited_at=utcnow(),
    )
    v.computed_risk_score = compute_vendor_risk(v)
    db.add(v)
    db.flush()

    run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="vendor_created")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="vendor.created",
        resource_type="vendor",
        resource_id=v.id,
        details={"name": v.name, "riskScore": v.computed_risk_score},
    )
    db.commit()
    db.refresh(v)
    return ApiResponse(data=_serialize_vendor(v), message="Vendor processor registered.")


@router.patch("/{vendor_id}", response_model=ApiResponse[VendorOut])
def update_vendor(
    vendor_id: str,
    payload: VendorUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    v = db.execute(select(Vendor).where(Vendor.id == vendor_id, Vendor.org_id == org.id)).scalar_one_or_none()
    if v is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found.")

    mapping = {
        "name": "name",
        "category": "category",
        "country": "country",
        "dataShared": "data_shared",
        "principalsImpacted": "principals_impacted",
        "dpaSigned": "dpa_signed",
        "breachSlaHours": "breach_sla_hours",
        "certStatus": "cert_status",
        "residencyCompliant": "residency_compliant",
        "subProcessorCount": "sub_processor_count",
        "dpdpSection": "dpdp_section",
        "offboardingFlagged": "offboarding_flagged",
    }
    updates = payload.model_dump(exclude_unset=True)
    for k, val in updates.items():
        setattr(v, mapping[k], val)
    v.computed_risk_score = compute_vendor_risk(v)
    v.last_audited_at = utcnow()
    db.flush()

    run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="vendor_updated")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="vendor.updated",
        resource_type="vendor",
        resource_id=v.id,
        details={**updates, "riskScore": v.computed_risk_score},
    )
    db.commit()
    db.refresh(v)
    return ApiResponse(data=_serialize_vendor(v), message="Vendor posture updated.")


@router.delete("/{vendor_id}", response_model=MessageResponse)
def delete_vendor(
    vendor_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    v = db.execute(select(Vendor).where(Vendor.id == vendor_id, Vendor.org_id == org.id)).scalar_one_or_none()
    if v is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendor not found.")
    name = v.name
    db.delete(v)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="vendor_deleted")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="vendor.deleted",
        resource_type="vendor",
        resource_id=vendor_id,
        details={"name": name},
    )
    db.commit()
    return MessageResponse(message=f"Vendor '{name}' deleted.")
