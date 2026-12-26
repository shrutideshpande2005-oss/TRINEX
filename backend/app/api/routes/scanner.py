from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.core.ids import iso_utc, new_id
from app.db.models import DataAsset, Organization, PiiScanSummary, User
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.governance import PiiScanRequest, PiiScanResultOut, PiiScanSummaryOut
from app.services.audit import record_audit_event
from app.services.pii_scanner import scan_indian_pii

router = APIRouter(prefix="/scanner", tags=["PII Scanning"])


@router.post("/scan", response_model=ApiResponse[PiiScanResultOut])
def run_pii_scan(
    payload: PiiScanRequest,
    org: Organization = Depends(get_current_org),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Scan text for Indian PII using regex + UIDAI Verhoeff checksum validation.
    Only aggregate counts and safe metadata are persisted; no scan input or text excerpts are saved.
    """
    if payload.assetId and not db.scalar(select(DataAsset.id).where(DataAsset.id == payload.assetId, DataAsset.org_id == org.id)):
        raise HTTPException(404, "Asset not found.")
    result = scan_indian_pii(payload.text)
    summary_id = None

    if payload.persistSummary:
        summary = PiiScanSummary(
            id=new_id("SCN"),
            org_id=org.id,
            asset_id=payload.assetId,
            source_label="Interactive Scanner",
            payload_sha256="",
            total_findings=len(result["findings"]),
            counts_by_type=result["countsByType"],
            verhoeff_valid_count=result["verhoeffValidCount"],
            verhoeff_invalid_count=result["verhoeffInvalidCount"],
            risk_score=result["riskScore"],
            masked_excerpt="",
            created_by=user.id,
        )
        db.add(summary)
        summary_id = summary.id
        record_audit_event(
            db,
            org_id=org.id,
            actor=user,
            action="scanner.executed",
            resource_type="pii_scan_summary",
            resource_id=summary_id,
            details={
                "sourceLabel": "Interactive Scanner",
                "totalFindings": summary.total_findings,
                "riskScore": summary.risk_score,
                "rawPersisted": False,
            },
        )
        db.commit()

    return ApiResponse(
        data=PiiScanResultOut(
            findings=result["findings"],
            maskedText=result["maskedText"],
            riskScore=result["riskScore"],
            countsByType=result["countsByType"],
            verhoeffValidCount=result["verhoeffValidCount"],
            verhoeffInvalidCount=result["verhoeffInvalidCount"],
            payloadSha256=result["payloadSha256"],
            summaryId=summary_id,
            rawPersisted=False,
        ),
        message="Scan completed. Only aggregate metadata was saved if requested; review masked output before sharing.",
    )


@router.get("/history", response_model=ApiResponse[List[PiiScanSummaryOut]])
def scan_history(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = list(
        db.scalars(
            select(PiiScanSummary)
            .where(PiiScanSummary.org_id == org.id)
            .order_by(desc(PiiScanSummary.created_at))
            .limit(50)
        )
    )
    return ApiResponse(
        data=[
            PiiScanSummaryOut(
                id=r.id,
                assetId=r.asset_id,
                sourceLabel=r.source_label,
                payloadSha256=r.payload_sha256,
                totalFindings=r.total_findings,
                countsByType=dict(r.counts_by_type or {}),
                verhoeffValidCount=r.verhoeff_valid_count,
                verhoeffInvalidCount=r.verhoeff_invalid_count,
                riskScore=r.risk_score,
                maskedExcerpt="",
                createdAt=iso_utc(r.created_at) or "",
            )
            for r in rows
        ]
    )
