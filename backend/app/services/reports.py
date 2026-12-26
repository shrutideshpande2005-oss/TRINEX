from __future__ import annotations

import csv
import hashlib
import io
import json
from typing import Any, Dict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.ids import iso_utc, utcnow
from app.db.models import (
    Consent,
    ControlAssessment,
    DataAsset,
    DriftAlert,
    DsrRequest,
    Incident,
    Organization,
    Vendor,
)
from app.schemas.common import METRIC_DISCLAIMER
from app.services.compliance_engine import compute_org_metrics, compute_vendor_risk


def build_readiness_dossier(db: Session, org: Organization) -> Dict[str, Any]:
    now = utcnow()
    metrics = compute_org_metrics(db, org.id)
    assets = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org.id)))
    vendors = list(db.scalars(select(Vendor).where(Vendor.org_id == org.id)))
    drifts = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org.id)))
    dsrs = list(db.scalars(select(DsrRequest).where(DsrRequest.org_id == org.id)))
    consents = list(db.scalars(select(Consent).where(Consent.org_id == org.id)))
    incidents = list(db.scalars(select(Incident).where(Incident.org_id == org.id)))
    assessments = list(db.scalars(select(ControlAssessment).where(ControlAssessment.org_id == org.id)))

    generated_at = iso_utc(now)
    payload: Dict[str, Any] = {
        "reportId": f"PRAMAANIX-DOSSIER-{org.slug.upper()[:16]}-{now.strftime('%Y%m%d%H%M')}",
        "generatedAt": generated_at,
        "entity": org.name,
        "domain": org.domain,
        "dpo": {"name": org.dpo_name, "email": org.dpo_email},
        "certInPoc": {"name": org.cert_in_poc_name, "email": org.cert_in_poc_email},
        "frameworks": ["DPDP Act 2023 (India)", "CERT-In Directions 2022 (IT Act Sec 70B(6))"],
        "disclaimer": METRIC_DISCLAIMER,
        "summary": metrics,
        "openDrifts": [
            {
                "id": d.id,
                "title": d.title,
                "framework": d.framework,
                "clause": d.clause,
                "severity": d.severity,
                "penaltyExposureCr": d.penalty_exposure_cr,
                "remediationAction": d.remediation_action,
                "remediationStatus": d.remediation_status,
                "externalVerified": d.external_verified,
                "isSimulated": d.is_simulated,
            }
            for d in drifts
            if not d.resolved
        ],
        "highRiskVendors": [
            {
                "id": v.id,
                "name": v.name,
                "riskScore": compute_vendor_risk(v),
                "dpaSigned": v.dpa_signed,
                "breachSlaHours": v.breach_sla_hours,
                "certStatus": v.cert_status,
            }
            for v in vendors
            if compute_vendor_risk(v) >= 55 and not v.offboarding_flagged
        ],
        "unencryptedAssets": [
            {"id": a.id, "name": a.name, "residency": a.residency}
            for a in assets
            if not a.encrypted
        ],
        "claimVsProof": [
            {
                "controlId": ca.control_id,
                "claimStatus": ca.claim_status,
                "verificationStatus": ca.verification_status,
                "verifiedAt": iso_utc(ca.verified_at),
            }
            for ca in assessments
        ],
        "pendingDsrs": sum(1 for r in dsrs if r.status != "resolved"),
        "darkPatternNotices": sum(1 for c in consents if c.dark_pattern_flag),
        "activeRealIncidents": sum(1 for i in incidents if i.status == "active" and not i.is_simulated),
        "activeSimulatedDrills": sum(1 for i in incidents if i.status == "active" and i.is_simulated),
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    payload["snapshotSha256"] = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return payload


def build_gap_register_csv(db: Session, org: Organization) -> str:
    drifts = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org.id)))
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "ID",
            "Title",
            "Framework",
            "Clause",
            "Severity",
            "Status",
            "RemediationStatus",
            "ExternalVerified",
            "IsSimulated",
            "PenaltyExposureCr",
            "RemediationAction",
            "DetectedAtUTC",
        ]
    )
    def safe_cell(value):
        if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@", "\t", "\r", "\n")):
            return "\x27" + value
        return value
    for d in drifts:
        writer.writerow(
            [safe_cell(value) for value in [
                d.id,
                d.title,
                d.framework,
                d.clause,
                d.severity,
                "RESOLVED" if d.resolved else "OPEN",
                d.remediation_status,
                str(d.external_verified),
                str(d.is_simulated),
                d.penalty_exposure_cr,
                d.remediation_action,
                iso_utc(d.detected_at),
            ]]
        )
    return buf.getvalue()
