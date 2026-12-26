from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.ids import iso_utc, new_id, utcnow
from app.db.models import (
    Consent,
    ControlAssessment,
    DataAsset,
    DriftAlert,
    DsrRequest,
    FlowEdge,
    Incident,
    ReadinessSnapshot,
    RegulatoryControl,
    Vendor,
)
from app.schemas.common import METRIC_DISCLAIMER

CRITICAL_CONTROL_WEIGHT = 12


def compute_vendor_risk(v: Vendor) -> int:
    risk = 10
    if not v.dpa_signed:
        risk += 32
    if not v.residency_compliant:
        risk += 22
    if v.breach_sla_hours > 6:
        risk += 18 if v.breach_sla_hours >= 24 else 10
    if v.cert_status == "Expired":
        risk += 22
    elif v.cert_status == "Self-Attested":
        risk += 12
    elif v.cert_status == "SOC2 Type II":
        risk += 4
    if v.sub_processor_count >= 5:
        risk += 6
    if v.offboarding_flagged:
        risk = max(risk - 15, 12)
    return min(99, risk)


def compute_org_metrics(db: Session, org_id: str) -> Dict[str, Any]:
    assets = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org_id)))
    vendors = list(db.scalars(select(Vendor).where(Vendor.org_id == org_id)))
    drifts = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org_id)))
    dsrs = list(db.scalars(select(DsrRequest).where(DsrRequest.org_id == org_id)))
    consents = list(db.scalars(select(Consent).where(Consent.org_id == org_id)))
    incidents = list(db.scalars(select(Incident).where(Incident.org_id == org_id)))
    edges = list(db.scalars(select(FlowEdge).where(FlowEdge.org_id == org_id)))
    assessments = list(db.scalars(select(ControlAssessment).where(ControlAssessment.org_id == org_id)))
    controls = list(db.scalars(select(RegulatoryControl)))
    assessment_by_control = {assessment.control_id: assessment for assessment in assessments}

    open_drifts_list = [d for d in drifts if not d.resolved and not d.is_simulated]
    open_drifts = len(open_drifts_list)
    critical_drifts = sum(1 for d in open_drifts_list if d.severity == "critical")
    unencrypted_assets = sum(1 for a in assets if not a.encrypted)
    unmapped_assets = sum(1 for a in assets if not a.consent_mapped)
    ntp_unsynced = sum(1 for a in assets if not a.ntp_synced)
    logs_gap = sum(1 for a in assets if not a.logs_in_india_180d)
    high_risk_vendors = sum(1 for v in vendors if compute_vendor_risk(v) >= 55 and not v.offboarding_flagged)
    pending_dsrs = sum(1 for r in dsrs if r.status != "resolved")
    dark_patterns_count = sum(1 for c in consents if c.dark_pattern_flag)
    # Distinguish real incidents from simulated drills
    active_incidents = sum(1 for i in incidents if i.status == "active" and not i.is_simulated)
    active_drills = sum(1 for i in incidents if i.status == "active" and i.is_simulated)
    unencrypted_edges = sum(1 for e in edges if not e.encrypted or not e.consent_verified)

    total_principals = sum(a.record_count for a in assets)
    total_consent_tokens = sum(c.active_count for c in consents)

    claim_summary = {
        "verified": 0,
        "contradicted": 0,
        "partially_verified": 0,
        "unverified": 0,
        "not_applicable": 0,
    }
    status_points = {
        "verified": 1.0,
        "partially_verified": 0.5,
        "unverified": 0.0,
        "contradicted": 0.0,
    }
    framework_weights = {"DPDP 2023": 0.0, "CERT-In 2022": 0.0}
    framework_points = {"DPDP 2023": 0.0, "CERT-In 2022": 0.0}
    framework_coverage = {"DPDP 2023": 0.0, "CERT-In 2022": 0.0}
    critical_contradiction = False

    for ctrl in controls:
        assessment = assessment_by_control.get(ctrl.id)
        status = assessment.verification_status if assessment else "unverified"
        if status not in claim_summary:
            status = "unverified"
        claim_summary[status] += 1

        if status == "not_applicable":
            continue

        weight = max(0, ctrl.weight)
        framework_weights[ctrl.framework] = framework_weights.get(ctrl.framework, 0.0) + weight
        framework_points[ctrl.framework] = framework_points.get(ctrl.framework, 0.0) + (
            weight * status_points.get(status, 0.0)
        )
        if assessment and status != "unverified":
            framework_coverage[ctrl.framework] = framework_coverage.get(ctrl.framework, 0.0) + weight
        if status == "contradicted" and weight >= CRITICAL_CONTROL_WEIGHT:
            critical_contradiction = True

    has_data = any(
        [
            assets,
            vendors,
            drifts,
            dsrs,
            consents,
            incidents,
            edges,
            assessments,
        ]
    )

    def _as_utc(dt: datetime) -> datetime:
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)

    timestamps = [
        _as_utc(dt)
        for dt in [
            *[a.updated_at for a in assets],
            *[v.updated_at for v in vendors],
            *[d.detected_at for d in drifts],
            *[c.last_updated_at for c in consents],
            *[i.updated_at for i in incidents],
            *[ca.updated_at for ca in assessments],
        ]
        if dt is not None
    ]
    last_audit_stamp = iso_utc(max(timestamps)) if timestamps else None

    if not has_data:
        return {
            "hasData": False,
            "overallScore": None,
            "dpdpScore": None,
            "certInScore": None,
            "defconLevel": None,
            "defconLabel": "Not assessed",
            "defconTone": "neutral",
            "evidenceCoverage": 0,
            "penaltyExposureCr": 0.0,
            "openDrifts": 0,
            "criticalDrifts": 0,
            "unencryptedAssets": 0,
            "highRiskVendors": 0,
            "pendingDsrs": 0,
            "darkPatternsCount": 0,
            "activeIncidents": 0,
            "activeDrills": 0,
            "totalPrincipals": 0,
            "totalConsentTokens": 0,
            "assetCount": 0,
            "vendorCount": 0,
            "consentCount": 0,
            "ntpCompliantAssets": 0,
            "logsCompliantAssets": 0,
            "claimProofSummary": claim_summary,
            "lastAuditStamp": last_audit_stamp,
            "disclaimer": METRIC_DISCLAIMER,
        }

    contradicted_evidence_ids = {
        assessment.latest_evidence_id
        for assessment in assessments
        if assessment.verification_status == "contradicted" and assessment.latest_evidence_id
    }
    score_drifts = [d for d in open_drifts_list if d.linked_evidence_id not in contradicted_evidence_ids]
    dpdp_drifts = sum(1 for d in score_drifts if d.framework == "DPDP 2023")
    cert_drifts = sum(1 for d in score_drifts if d.framework == "CERT-In 2022")

    dpdp_deduction = (
        dpdp_drifts * 6
        + unencrypted_assets * 5
        + unmapped_assets * 3.5
        + high_risk_vendors * 4.5
        + dark_patterns_count * 4.5
        + max(0, pending_dsrs - 1) * 1.5
        + min(6, unencrypted_edges)
    )
    cert_deduction = (
        cert_drifts * 8
        + ntp_unsynced * 4.5
        + logs_gap * 5.5
        + active_incidents * 6
        + sum(1 for v in vendors if v.breach_sla_hours > 6 and not v.offboarding_flagged) * 3
    )

    dpdp_weight = framework_weights.get("DPDP 2023", 0.0)
    cert_weight = framework_weights.get("CERT-In 2022", 0.0)
    applicable_weight = dpdp_weight + cert_weight
    evidence_weight = sum(framework_coverage.values())
    evidence_coverage = round(100 * evidence_weight / applicable_weight) if applicable_weight else 0

    dpdp_base = 100 * framework_points.get("DPDP 2023", 0.0) / dpdp_weight if dpdp_weight else 0.0
    cert_base = 100 * framework_points.get("CERT-In 2022", 0.0) / cert_weight if cert_weight else 0.0
    dpdp_adjusted = max(0.0, dpdp_base - dpdp_deduction)
    cert_adjusted = max(0.0, cert_base - cert_deduction)
    dpdp_score = round(dpdp_adjusted) if dpdp_weight else None
    cert_score = round(cert_adjusted) if cert_weight else None
    overall_score = (
        round((dpdp_adjusted * dpdp_weight + cert_adjusted * cert_weight) / applicable_weight)
        if applicable_weight
        else 0
    )
    if critical_contradiction:
        overall_score = min(overall_score, 59)

    penalty_exposure = 0.0
    penalty_exposure += sum(d.penalty_exposure_cr for d in open_drifts_list)
    penalty_exposure += unencrypted_assets * 18
    penalty_exposure += high_risk_vendors * 22
    penalty_exposure += dark_patterns_count * 15
    penalty_exposure = float(min(650, round(penalty_exposure)))

    unresolved_controls = claim_summary["contradicted"] + claim_summary["unverified"]
    if evidence_coverage == 0:
        defcon_level, defcon_label, defcon_tone = None, "Not assessed", "neutral"
    elif critical_contradiction or overall_score < 48 or active_incidents > 1:
        defcon_level, defcon_label, defcon_tone = 1, "Critical gaps", "crimson"
    elif overall_score < 78 or critical_drifts >= 3 or open_drifts >= 3:
        defcon_level, defcon_label, defcon_tone = 2, "Needs work", "amber"
    elif overall_score < 90 or unresolved_controls:
        defcon_level, defcon_label, defcon_tone = 4, "Mostly ready", "amber"
    else:
        defcon_level, defcon_label, defcon_tone = 5, "Evidence complete", "emerald"

    return {
        "hasData": True,
        "overallScore": overall_score,
        "dpdpScore": dpdp_score,
        "certInScore": cert_score,
        "defconLevel": defcon_level,
        "defconLabel": defcon_label,
        "defconTone": defcon_tone,
        "evidenceCoverage": evidence_coverage,
        "penaltyExposureCr": penalty_exposure,
        "openDrifts": open_drifts,
        "criticalDrifts": critical_drifts,
        "unencryptedAssets": unencrypted_assets,
        "highRiskVendors": high_risk_vendors,
        "pendingDsrs": pending_dsrs,
        "darkPatternsCount": dark_patterns_count,
        "activeIncidents": active_incidents,
        "activeDrills": active_drills,
        "totalPrincipals": total_principals,
        "totalConsentTokens": total_consent_tokens,
        "assetCount": len(assets),
        "vendorCount": len(vendors),
        "consentCount": len(consents),
        "ntpCompliantAssets": len(assets) - ntp_unsynced,
        "logsCompliantAssets": len(assets) - logs_gap,
        "claimProofSummary": claim_summary,
        "lastAuditStamp": last_audit_stamp,
        "disclaimer": METRIC_DISCLAIMER,
    }


def record_readiness_snapshot(db: Session, org_id: str, reason: str = "evaluation") -> Optional[ReadinessSnapshot]:
    """Persist a real readiness snapshot when the organization has assessment data."""
    m = compute_org_metrics(db, org_id)
    if not m["hasData"]:
        return None
    now = utcnow()
    assessment_details = _build_assessment_details(db, org_id)
    digest_payload = {
        "org_id": org_id,
        "overall": m["overallScore"],
        "dpdp": m["dpdpScore"],
        "certIn": m["certInScore"],
        "exposure": m["penaltyExposureCr"],
        "openDrifts": m["openDrifts"],
        "assessmentDetails": assessment_details,
        "reason": reason,
        "at": now.isoformat(),
    }
    snap_hash = hashlib.sha256(json.dumps(digest_payload, sort_keys=True).encode("utf-8")).hexdigest()
    snap = ReadinessSnapshot(
        id=new_id("SNP"),
        org_id=org_id,
        overall_score=int(m["overallScore"]),
        dpdp_score=int(m["dpdpScore"] or 0),
        cert_in_score=int(m["certInScore"] or 0),
        defcon_level=int(m["defconLevel"] or 0),
        penalty_exposure_cr=float(m["penaltyExposureCr"]),
        open_drifts=int(m["openDrifts"]),
        snapshot_reason=reason,
        snapshot_sha256=snap_hash,
        assessment_details=assessment_details,
        created_at=now,
    )
    db.add(snap)
    return snap


def evaluate_control_status(
    ctrl: RegulatoryControl,
    *,
    assets: List[DataAsset],
    vendors: List[Vendor],
    consents: List[Consent],
    drifts: List[DriftAlert],
    dsrs: List[DsrRequest],
    incidents: List[Incident],
    assessment: Optional[ControlAssessment] = None,
) -> Tuple[str, str]:
    """Server-side automated compliance rule evaluation per regulatory control."""
    if assessment and assessment.verification_status == "not_applicable":
        return "not_applicable", "Marked Not Applicable by organization."
    if assessment and assessment.verification_status == "contradicted":
        return "gap", "Claim vs Proof evidence CONTRADICTS stated compliance claim."

    has_any_ops = bool(assets or vendors or consents or drifts or dsrs or incidents)
    if not has_any_ops and not (assessment and assessment.verification_status == "verified"):
        return "unassessed", "No operational telemetry or verified evidence submitted yet."

    open_drifts = [d for d in drifts if not d.resolved]
    cid = ctrl.id

    if cid == "DPDP-S5":
        if not consents:
            return "unassessed", "No consent notices registered yet."
        non_item = sum(1 for c in consents if not c.itemized)
        return ("partial", f"{non_item} notice(s) lack full itemization.") if non_item else ("compliant", "All registered notices are itemized.")

    if cid == "DPDP-S6":
        dp = sum(1 for c in consents if c.dark_pattern_flag)
        d6 = sum(1 for d in open_drifts if "6(" in d.clause or d.linked_control_id == "DPDP-S6")
        if dp > 0 or d6 > 0:
            return "gap", f"{dp} dark-pattern notice(s) and {d6} consent drift(s) open."
        if not consents:
            return "unassessed", "No consent flows registered yet."
        return "compliant", "No dark patterns flagged across registered consent records."

    if cid == "DPDP-S8-2":
        if not vendors:
            return "unassessed", "No external processors registered yet."
        missing = sum(1 for v in vendors if not v.dpa_signed and not v.offboarding_flagged)
        risky = sum(1 for v in vendors if compute_vendor_risk(v) >= 60 and not v.offboarding_flagged)
        if missing > 0:
            return "gap", f"{missing} active processor(s) missing signed DPAs."
        if risky > 0:
            return "partial", f"{risky} processor(s) carry elevated residual risk."
        return "compliant", "All registered processors governed under signed DPAs."

    if cid == "DPDP-S8-5":
        unenc = sum(1 for a in assets if not a.encrypted)
        d85 = sum(1 for d in open_drifts if "8(5)" in d.clause or d.linked_control_id == "DPDP-S8-5")
        if unenc > 0 or d85 > 0:
            return "gap", f"{unenc} unencrypted asset(s) & {d85} open security drift(s)."
        if not assets:
            return "unassessed", "No data assets registered yet."
        return "compliant", "All registered assets report encryption enabled and zero open security drifts."

    if cid == "DPDP-S8-6":
        real_active = [i for i in incidents if i.status == "active" and not i.is_simulated]
        if real_active:
            return "partial", f"{len(real_active)} active real incident(s) awaiting DPBI notification."
        return "compliant", "No active real breaches pending DPBI notification."

    if cid == "DPDP-S8-7":
        if not assets:
            return "unassessed", "No data assets registered yet."
        over = sum(1 for a in assets if a.required_retention_days > 0 and a.retention_days > a.required_retention_days * 2)
        if over > 0:
            return "partial", f"{over} dataset(s) exceed configured retention target by >2×."
        return "compliant", "Registered asset retention policies are within policy thresholds."

    if cid == "DPDP-S9":
        d9 = sum(1 for d in open_drifts if "9(" in d.clause or d.linked_control_id == "DPDP-S9")
        if d9 > 0:
            return "gap", f"{d9} children's data / parental consent drift(s) open."
        return "unassessed" if not (assessment and assessment.verification_status == "verified") else "compliant", (
            "Submit SDK config evidence to verify parental consent & non-tracking controls."
            if not (assessment and assessment.verification_status == "verified")
            else "Evidence-backed check passed for children's data safeguards."
        )

    if cid == "DPDP-S10":
        d10 = sum(1 for d in open_drifts if d.clause == "Section 10" or "10" in d.clause.split() or d.linked_control_id == "DPDP-S10")
        if d10 > 0:
            return "gap", f"{d10} SDF/DPIA/shadow data drift(s) open."
        return "unassessed" if not (assessment and assessment.verification_status == "verified") else "compliant", (
            "Submit SDF governance evidence (DPO/DPIA/auditor) to verify."
            if not (assessment and assessment.verification_status == "verified")
            else "Evidence-backed check passed for SDF controls."
        )

    if cid == "DPDP-S11":
        if not dsrs:
            return "unassessed", "No DSR requests logged yet."
        pending = sum(1 for r in dsrs if r.status != "resolved")
        if pending > 2:
            return "partial", f"{pending} pending DSR/grievance ticket(s) active."
        return "compliant", "DSR queue operating within SLA threshold."

    if cid == "CERT-6H":
        real_active = [i for i in incidents if i.status == "active" and not i.is_simulated]
        if real_active:
            return "partial", f"{len(real_active)} active real incident(s) require CERT-In filing within 6h."
        return "compliant", "No active real incidents pending 6-hour filing."

    if cid == "CERT-NTP":
        if not assets:
            return "unassessed", "No assets registered yet."
        skew = sum(1 for a in assets if not a.ntp_synced)
        d_ntp = sum(1 for d in open_drifts if "(ii)" in d.clause or d.linked_control_id == "CERT-NTP")
        if skew > 0 or d_ntp > 0:
            return "gap", f"{skew} asset(s) not flagged NIC/NPL NTP-synced; {d_ntp} drift(s) open."
        return "compliant", "All registered assets report NTP sync enabled."

    if cid == "CERT-180D":
        if not assets:
            return "unassessed", "No assets registered yet."
        gap = sum(1 for a in assets if not a.logs_in_india_180d)
        d_log = sum(1 for d in open_drifts if "(iv)" in d.clause or d.linked_control_id == "CERT-180D")
        if gap > 0 or d_log > 0:
            return "gap", f"{gap} asset(s) missing 180-day India log flag; {d_log} drift(s) open."
        return "compliant", "All registered assets report 180-day India log residency."

    if assessment and assessment.verification_status == "verified":
        return "compliant", "Supported by submitted evidence checks (self-reported integrity verified)."
    return "unassessed", "No automated findings or verified evidence submitted yet."


def _build_assessment_details(db: Session, org_id: str) -> Dict[str, Any]:
    controls = list(db.scalars(select(RegulatoryControl).order_by(RegulatoryControl.id)))
    assets = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org_id)))
    vendors = list(db.scalars(select(Vendor).where(Vendor.org_id == org_id)))
    drifts = list(db.scalars(select(DriftAlert).where(DriftAlert.org_id == org_id)))
    dsrs = list(db.scalars(select(DsrRequest).where(DsrRequest.org_id == org_id)))
    consents = list(db.scalars(select(Consent).where(Consent.org_id == org_id)))
    incidents = list(db.scalars(select(Incident).where(Incident.org_id == org_id)))
    assessments = {
        assessment.control_id: assessment
        for assessment in db.scalars(select(ControlAssessment).where(ControlAssessment.org_id == org_id))
    }

    control_statuses = {
        control.id: evaluate_control_status(
            control,
            assets=assets,
            vendors=vendors,
            consents=consents,
            drifts=drifts,
            dsrs=dsrs,
            incidents=incidents,
            assessment=assessments.get(control.id),
        )[0]
        for control in controls
    }
    vendor_risks = {
        vendor.id: compute_vendor_risk(vendor)
        for vendor in vendors
        if compute_vendor_risk(vendor) >= 55 and not vendor.offboarding_flagged
    }
    return {"controlStatuses": control_statuses, "vendorRisks": vendor_risks}


def get_readiness_assessment_changes(db: Session, org_id: str) -> Dict[str, Any]:
    snapshots = list(
        db.scalars(
            select(ReadinessSnapshot)
            .where(
                ReadinessSnapshot.org_id == org_id,
                ReadinessSnapshot.assessment_details.is_not(None),
            )
            .order_by(desc(ReadinessSnapshot.created_at), desc(ReadinessSnapshot.id))
            .limit(2)
        )
    )
    latest = snapshots[0] if snapshots else None
    previous = snapshots[1] if len(snapshots) > 1 else None
    base = {
        "hasPreviousAssessment": previous is not None,
        "currentScore": latest.overall_score if latest else None,
        "previousScore": previous.overall_score if previous else None,
        "scoreChange": latest.overall_score - previous.overall_score if previous and latest else None,
        "latestAssessmentAt": iso_utc(latest.created_at) if latest else None,
        "previousAssessmentAt": iso_utc(previous.created_at) if previous else None,
        "newlyFailed": [],
        "newlyFixed": [],
        "newVendorRisks": [],
    }
    if latest is None or previous is None:
        return base

    latest_details = latest.assessment_details or {}
    previous_details = previous.assessment_details or {}
    latest_statuses = latest_details.get("controlStatuses", {})
    previous_statuses = previous_details.get("controlStatuses", {})
    failed_ids = [
        control_id
        for control_id, control_status in latest_statuses.items()
        if control_status == "gap" and previous_statuses.get(control_id) != "gap"
    ]
    fixed_ids = [
        control_id
        for control_id, previous_status in previous_statuses.items()
        if previous_status == "gap"
        and latest_statuses.get(control_id) in {"compliant", "not_applicable"}
    ]
    controls = {
        control.id: control
        for control in db.scalars(
            select(RegulatoryControl).where(RegulatoryControl.id.in_(set(failed_ids + fixed_ids)))
        )
    } if failed_ids or fixed_ids else {}
    base["newlyFailed"] = [
        {"id": control_id, "title": controls[control_id].title, "framework": controls[control_id].framework}
        for control_id in failed_ids
        if control_id in controls
    ]
    base["newlyFixed"] = [
        {"id": control_id, "title": controls[control_id].title, "framework": controls[control_id].framework}
        for control_id in fixed_ids
        if control_id in controls
    ]

    latest_vendor_risks = latest_details.get("vendorRisks", {})
    previous_vendor_risks = previous_details.get("vendorRisks", {})
    new_vendor_ids = set(latest_vendor_risks) - set(previous_vendor_risks)
    vendors = {
        vendor.id: vendor
        for vendor in db.scalars(
            select(Vendor).where(Vendor.org_id == org_id, Vendor.id.in_(new_vendor_ids))
        )
    } if new_vendor_ids else {}
    base["newVendorRisks"] = [
        {
            "id": vendor_id,
            "name": vendors[vendor_id].name if vendor_id in vendors else vendor_id,
            "riskScore": latest_vendor_risks[vendor_id],
        }
        for vendor_id in sorted(new_vendor_ids)
    ]
    return base
