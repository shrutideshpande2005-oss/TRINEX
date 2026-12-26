from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import WRITE_ROLES
from app.db.models import DataAsset, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse, MessageResponse
from app.schemas.governance import DataAssetCreate, DataAssetOut, DataAssetUpdate
from app.services.audit import record_audit_event
from app.services.compliance_engine import record_readiness_snapshot
from app.services.drift_detector import run_automated_drift_detection

router = APIRouter(prefix="/assets", tags=["PII Asset Inventory"])


def _serialize_asset(a: DataAsset) -> DataAssetOut:
    return DataAssetOut(
        id=a.id,
        name=a.name,
        systemType=a.system_type,
        department=a.department,
        owner=a.owner,
        recordCount=a.record_count,
        piiCategories=list(a.pii_categories or []),
        sensitivity=a.sensitivity,
        residency=a.residency,
        encrypted=a.encrypted,
        consentMapped=a.consent_mapped,
        retentionDays=a.retention_days,
        requiredRetentionDays=a.required_retention_days,
        ntpSynced=a.ntp_synced,
        logsInIndia180d=a.logs_in_india_180d,
        lastScanned=iso_utc(a.last_scanned_at) or "",
        linkedRules=list(a.linked_rules or []),
    )


@router.get("", response_model=ApiResponse[List[DataAssetOut]])
def list_assets(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org.id).order_by(desc(DataAsset.created_at))))
    return ApiResponse(data=[_serialize_asset(a) for a in rows])


@router.get("/{asset_id}", response_model=ApiResponse[DataAssetOut])
def get_asset(
    asset_id: str,
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    asset = db.execute(select(DataAsset).where(DataAsset.id == asset_id, DataAsset.org_id == org.id)).scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found.")
    return ApiResponse(data=_serialize_asset(asset))


@router.post("", response_model=ApiResponse[DataAssetOut], status_code=status.HTTP_201_CREATED)
def create_asset(
    payload: DataAssetCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    now = utcnow()
    asset = DataAsset(
        id=new_id("AST"),
        org_id=org.id,
        name=payload.name.strip(),
        system_type=payload.systemType,
        department=payload.department.strip(),
        owner=payload.owner.strip() or "Unassigned",
        record_count=payload.recordCount,
        pii_categories=payload.piiCategories,
        sensitivity=payload.sensitivity,
        residency=payload.residency,
        encrypted=payload.encrypted,
        consent_mapped=payload.consentMapped,
        retention_days=payload.retentionDays,
        required_retention_days=payload.requiredRetentionDays,
        ntp_synced=payload.ntpSynced,
        logs_in_india_180d=payload.logsInIndia180d,
        linked_rules=payload.linkedRules or ["DPDP-S8-5", "CERT-180D"],
        last_scanned_at=now,
    )
    db.add(asset)
    db.flush()

    detected = run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="asset_created")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="asset.created",
        resource_type="data_asset",
        resource_id=asset.id,
        details={"name": asset.name, "encrypted": asset.encrypted, "driftsDetected": len(detected)},
    )
    db.commit()
    db.refresh(asset)
    return ApiResponse(
        data=_serialize_asset(asset),
        message=f"Asset registered ({len(detected)} drift finding(s) detected).",
    )


@router.patch("/{asset_id}", response_model=ApiResponse[DataAssetOut])
def update_asset(
    asset_id: str,
    payload: DataAssetUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    asset = db.execute(select(DataAsset).where(DataAsset.id == asset_id, DataAsset.org_id == org.id)).scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found.")

    updates = payload.model_dump(exclude_unset=True)
    mapping = {
        "name": "name",
        "systemType": "system_type",
        "department": "department",
        "owner": "owner",
        "recordCount": "record_count",
        "piiCategories": "pii_categories",
        "sensitivity": "sensitivity",
        "residency": "residency",
        "encrypted": "encrypted",
        "consentMapped": "consent_mapped",
        "retentionDays": "retention_days",
        "requiredRetentionDays": "required_retention_days",
        "ntpSynced": "ntp_synced",
        "logsInIndia180d": "logs_in_india_180d",
        "linkedRules": "linked_rules",
    }
    for k, v in updates.items():
        setattr(asset, mapping[k], v)
    asset.last_scanned_at = utcnow()
    db.flush()

    run_automated_drift_detection(db, org.id)
    record_readiness_snapshot(db, org.id, reason="asset_updated")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="asset.updated",
        resource_type="data_asset",
        resource_id=asset.id,
        details=updates,
    )
    db.commit()
    db.refresh(asset)
    return ApiResponse(data=_serialize_asset(asset), message="Asset updated and compliance recalculated.")


@router.delete("/{asset_id}", response_model=MessageResponse)
def delete_asset(
    asset_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    asset = db.execute(select(DataAsset).where(DataAsset.id == asset_id, DataAsset.org_id == org.id)).scalar_one_or_none()
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found.")
    name = asset.name
    db.delete(asset)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="asset_deleted")
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="asset.deleted",
        resource_type="data_asset",
        resource_id=asset_id,
        details={"name": name},
    )
    db.commit()
    return MessageResponse(message=f"Asset '{name}' deleted.")
