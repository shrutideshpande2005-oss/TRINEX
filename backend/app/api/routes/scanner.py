from __future__ import annotations

from pathlib import Path
from typing import List
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.core.ids import iso_utc, new_id, utcnow
from app.core.uploads import read_and_validate_evidence_upload
from app.db.models import DataAsset, Organization, PiiScanSummary, User
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.governance import PiiFileFindingOut, PiiFileScanResultOut, PiiScanRequest, PiiScanResultOut, PiiScanSummaryOut
from app.services.audit import record_audit_event
from app.services.pii_scanner import scan_indian_pii

router = APIRouter(prefix="/scanner", tags=["PII Scanning"])
SCANNER_UPLOAD_EXTENSIONS = {".csv", ".json", ".txt"}
SCANNER_UPLOAD_MAX_BYTES = 5 * 1024 * 1024


def _line_and_column(text: str, offset: int) -> tuple[int, int]:
    line = text.count("\n", 0, offset) + 1
    last_newline = text.rfind("\n", 0, offset)
    return line, offset - last_newline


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


@router.post("/scan-file", response_model=ApiResponse[PiiFileScanResultOut])
async def scan_uploaded_file(
    file: UploadFile = File(...),
    org: Organization = Depends(get_current_org),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    safe_name, _, _, raw, digest = await read_and_validate_evidence_upload(
        file,
        allowed_extensions=SCANNER_UPLOAD_EXTENSIONS,
        max_bytes=SCANNER_UPLOAD_MAX_BYTES,
    )
    file_type = Path(safe_name).suffix[1:].lower()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="Uploaded scanner file must contain valid UTF-8 text.") from exc

    scan = scan_indian_pii(text)
    summary = PiiScanSummary(
        id=new_id("SCN"),
        org_id=org.id,
        asset_id=None,
        source_label=f"File upload ({Path(safe_name).suffix[1:].upper()})",
        payload_sha256=digest,
        total_findings=len(scan["findings"]),
        counts_by_type=scan["countsByType"],
        verhoeff_valid_count=scan["verhoeffValidCount"],
        verhoeff_invalid_count=scan["verhoeffInvalidCount"],
        risk_score=scan["riskScore"],
        masked_excerpt="",
        created_by=user.id,
        created_at=utcnow(),
    )
    db.add(summary)
    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="scanner.file_scan_executed",
        resource_type="pii_scan_summary",
        resource_id=summary.id,
        details={
            "fileType": file_type,
            "totalFindings": summary.total_findings,
            "countsByType": summary.counts_by_type,
            "riskScore": summary.risk_score,
            "rawPersisted": False,
        },
    )
    db.commit()

    findings = []
    for finding in scan["findings"]:
        line, column = _line_and_column(text, finding["start"])
        end_line, end_column = _line_and_column(text, finding["end"])
        findings.append(
            PiiFileFindingOut(
                type=finding["type"],
                masked=finding["masked"],
                sensitivity=finding["sensitivity"],
                validChecksum=finding["validChecksum"],
                line=line,
                column=column,
                endLine=end_line,
                endColumn=end_column,
            )
        )

    return ApiResponse(
        data=PiiFileScanResultOut(
            fileType=file_type,
            totalFindings=len(findings),
            countsByType=scan["countsByType"],
            findings=findings,
            riskScore=scan["riskScore"],
            payloadSha256=digest,
            summaryId=summary.id,
            rawPersisted=False,
        ),
        message="File scanned. Only aggregate summary metadata was saved; uploaded bytes and raw text were not retained.",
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
