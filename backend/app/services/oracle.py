from __future__ import annotations

from typing import Dict, Any
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.ids import iso_utc, utcnow
from app.db.models import Consent, ControlAssessment, DataAsset, DriftAlert, Vendor
from app.schemas.common import METRIC_DISCLAIMER
from app.services.compliance_engine import compute_org_metrics, compute_vendor_risk


def answer_oracle_query(db: Session, org_id: str, query: str) -> Dict[str, Any]:
    """Deterministic live-DB reasoning co-pilot — never fabricates compliance findings."""
    m = compute_org_metrics(db, org_id)
    now_iso = iso_utc(utcnow())

    if not m["hasData"]:
        return {
            "title": "No Operational Telemetry Yet",
            "body": (
                "This organization workspace is currently empty. Register data assets, vendors, "
                "consent notices, or upload Claim vs Proof evidence so Pramaanix Oracle can analyze "
                "real posture gaps."
            ),
            "bullets": [
                "Add a data store in PII Inventory & Scan.",
                "Add processors in Vendor Risk (TPRM).",
                "Submit structured evidence in Regulatory Matrix (Claim vs Proof).",
            ],
            "actionLabel": "Open PII Inventory",
            "actionView": "inventory",
            "generatedAt": now_iso,
            "disclaimer": METRIC_DISCLAIMER,
        }

    low = query.lower()
    assets = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org_id)))
    vendors = list(db.scalars(select(Vendor).where(Vendor.org_id == org_id)))
    consents = list(db.scalars(select(Consent).where(Consent.org_id == org_id)))
    drifts = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org_id, DriftAlert.resolved.is_(False))))
    contradicted = list(
        db.scalars(
            select(ControlAssessment).where(
                ControlAssessment.org_id == org_id,
                ControlAssessment.verification_status == "contradicted",
            )
        )
    )

    if any(k in low for k in ("claim", "proof", "evidence", "contradict")):
        return {
            "title": f"Claim vs Proof Summary ({m['claimProofSummary']['contradicted']} Contradicted)",
            "body": (
                f"Verified: {m['claimProofSummary']['verified']}, "
                f"Partially Verified: {m['claimProofSummary']['partially_verified']}, "
                f"Contradicted: {m['claimProofSummary']['contradicted']}, "
                f"Unverified: {m['claimProofSummary']['unverified']}."
            ),
            "bullets": [
                f"{ca.control_id} ({ca.regulatory_reference}): Claim '{ca.claim_status}' contradicted by uploaded evidence."
                for ca in contradicted[:4]
            ]
            or ["No contradicted claims detected. Upload JSON/CSV/YAML evidence to verify additional controls."],
            "actionLabel": "Open Regulatory Matrix",
            "actionView": "matrix",
            "generatedAt": now_iso,
            "disclaimer": METRIC_DISCLAIMER,
        }

    if any(k in low for k in ("cert", "ntp", "log", "6h")):
        cert_drifts = [d for d in drifts if d.framework == "CERT-In 2022"]
        no_log = [a for a in assets if not a.logs_in_india_180d]
        no_ntp = [a for a in assets if not a.ntp_synced]
        return {
            "title": f"CERT-In Internal Readiness: {m['certInScore']}%",
            "body": (
                f"Found {len(cert_drifts)} active CERT-In drift alert(s), {len(no_log)} asset(s) missing "
                f"180-day India log residency confirmation, and {len(no_ntp)} asset(s) missing NTP sync confirmation."
            ),
            "bullets": [
                *[f"{d.id}: {d.title} ({d.clause})" for d in cert_drifts[:3]],
                *[f"Log gap flagged on {a.name} ({a.residency})" for a in no_log[:3]],
                *[f"NTP sync missing on {a.name}" for a in no_ntp[:3]],
            ]
            or ["No CERT-In gaps currently flagged across registered assets."],
            "actionLabel": "Open CERT-In & Incidents",
            "actionView": "incidents",
            "generatedAt": now_iso,
            "disclaimer": METRIC_DISCLAIMER,
        }

    if any(k in low for k in ("vendor", "dpa", "tprm", "third", "processor")):
        missing = [v for v in vendors if not v.dpa_signed and not v.offboarding_flagged]
        slow = [v for v in vendors if v.breach_sla_hours > 6 and not v.offboarding_flagged]
        sorted_v = sorted(vendors, key=compute_vendor_risk, reverse=True)
        return {
            "title": f"Vendor Risk Analysis ({m['highRiskVendors']} High-Risk)",
            "body": (
                f"{len(missing)} active processor(s) lack signed DPAs and {len(slow)} exceed the "
                "6-hour CERT-In supporting SLA."
            ),
            "bullets": [
                f"{v.name} — Risk {compute_vendor_risk(v)}/100 · DPA: {'Yes' if v.dpa_signed else 'MISSING'} · SLA: {v.breach_sla_hours}h"
                for v in sorted_v[:5]
            ]
            or ["No vendors registered yet."],
            "actionLabel": "Open Vendor Risk (TPRM)",
            "actionView": "vendors",
            "generatedAt": now_iso,
            "disclaimer": METRIC_DISCLAIMER,
        }

    if any(k in low for k in ("exposure", "penalty", "crore", "highest", "risk")):
        sorted_d = sorted(drifts, key=lambda d: d.penalty_exposure_cr, reverse=True)
        return {
            "title": f"Modeled Penalty Exposure: ₹{int(m['penaltyExposureCr'])} Cr",
            "body": (
                f"Highest open finding is {sorted_d[0].id} ({sorted_d[0].clause}) with up to "
                f"₹{int(sorted_d[0].penalty_exposure_cr)} Cr modeled exposure."
                if sorted_d
                else "Zero open drift alerts currently recorded."
            ),
            "bullets": [f"{d.id} · ₹{int(d.penalty_exposure_cr)} Cr · {d.title}" for d in sorted_d[:5]],
            "actionLabel": "Open Drift Radar",
            "actionView": "drift",
            "generatedAt": now_iso,
            "disclaimer": METRIC_DISCLAIMER,
        }

    if any(k in low for k in ("plan", "defcon", "boost", "remediat", "roadmap")):
        dark = [c for c in consents if c.dark_pattern_flag]
        bullets = []
        if contradicted:
            bullets.append(f"1. Resolve {len(contradicted)} Claim vs Proof contradiction(s) with valid evidence.")
        if drifts:
            top = sorted(drifts, key=lambda d: d.penalty_exposure_cr, reverse=True)[0]
            bullets.append(f"2. Remediate {top.id} ({top.title}) — modeled exposure ₹{int(top.penalty_exposure_cr)} Cr.")
        if dark:
            bullets.append(f"3. Patch {len(dark)} consent notice(s) flagged for dark patterns.")
        if m["highRiskVendors"] > 0:
            bullets.append(f"4. Remediate DPAs / ≤6h breach SLAs for {m['highRiskVendors']} high-risk vendor(s).")
        if not bullets:
            bullets.append("No urgent gaps flagged in current database state.")
        return {
            "title": f"Prioritized Hardening Plan (Current: {m['overallScore']}%)",
            "body": "Ordered by modeled exposure and verified Claim vs Proof findings:",
            "bullets": bullets,
            "actionLabel": "Generate Readiness Report",
            "actionView": "reports",
            "generatedAt": now_iso,
            "disclaimer": METRIC_DISCLAIMER,
        }

    return {
        "title": f"Live Governance Snapshot — {m['overallScore']}% Internal Readiness",
        "body": (
            f"{m['openDrifts']} open drift(s), {m['unencryptedAssets']} unencrypted asset(s), "
            f"{m['highRiskVendors']} high-risk vendor(s), {m['darkPatternsCount']} dark-pattern notice(s), "
            f"and {m['pendingDsrs']} pending DSR ticket(s)."
        ),
        "bullets": [
            f"DPDP Act 2023 Readiness: {m['dpdpScore']}%",
            f"CERT-In 2022 Readiness: {m['certInScore']}%",
            f"Claim vs Proof Contradictions: {m['claimProofSummary']['contradicted']}",
            f"Active Real Incidents: {m['activeIncidents']} (Simulated Drills: {m['activeDrills']})",
        ],
        "actionLabel": "Inspect Regulatory Matrix",
        "actionView": "matrix",
        "generatedAt": now_iso,
        "disclaimer": METRIC_DISCLAIMER,
    }
