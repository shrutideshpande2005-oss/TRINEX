from __future__ import annotations

from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.ids import new_id, utcnow
from app.db.models import Consent, DataAsset, DriftAlert, Vendor


def _ensure_open_drift(
    db: Session,
    *,
    org_id: str,
    rule_key: str,
    title: str,
    source: str,
    framework: str,
    clause: str,
    severity: str,
    category: str,
    description: str,
    penalty_exposure_cr: float,
    remediation_cmd: str,
    remediation_action: str,
    linked_asset_id: Optional[str] = None,
    linked_control_id: Optional[str] = None,
    linked_evidence_id: Optional[str] = None,
) -> Optional[DriftAlert]:
    existing = db.execute(
        select(DriftAlert).where(
            DriftAlert.org_id == org_id,
            DriftAlert.rule_key == rule_key,
            DriftAlert.resolved.is_(False),
        )
    ).scalar_one_or_none()
    if existing:
        return None
    drift = DriftAlert(
        id=new_id("DRF"),
        org_id=org_id,
        rule_key=rule_key,
        linked_asset_id=linked_asset_id,
        linked_control_id=linked_control_id,
        linked_evidence_id=linked_evidence_id,
        title=title,
        source=source,
        framework=framework,
        clause=clause,
        severity=severity,
        category=category,
        description=description,
        penalty_exposure_cr=penalty_exposure_cr,
        remediation_cmd=remediation_cmd,
        remediation_action=remediation_action,
        resolved=False,
        remediation_status="open",
        remediation_note="",
        external_verified=False,
        is_simulated=False,
        detected_at=utcnow(),
    )
    db.add(drift)
    return drift


def run_automated_drift_detection(db: Session, org_id: str) -> List[DriftAlert]:
    """
    Evaluate real organizational inventory, vendors, and consents for compliance drift.
    Idempotent by (org_id, rule_key, resolved=False). Never fabricates fake alerts.
    """
    created: List[DriftAlert] = []
    assets = list(db.scalars(select(DataAsset).where(DataAsset.org_id == org_id)))
    vendors = list(db.scalars(select(Vendor).where(Vendor.org_id == org_id)))
    consents = list(db.scalars(select(Consent).where(Consent.org_id == org_id)))

    for a in assets:
        if not a.encrypted:
            d = _ensure_open_drift(
                db,
                org_id=org_id,
                rule_key=f"asset:{a.id}:unencrypted",
                title=f"Encryption Disabled on {a.name}",
                source=a.name,
                framework="DPDP 2023",
                clause="Section 8(5)",
                severity="critical" if a.sensitivity == "Critical" else "high",
                category="Configuration",
                description=(
                    f"Data store '{a.name}' ({a.system_type}) holding {a.record_count:,} records "
                    "is flagged unencrypted at rest."
                ),
                penalty_exposure_cr=250.0 if a.sensitivity == "Critical" else 50.0,
                remediation_cmd=f"# Enable KMS/AES-256 encryption on '{a.name}' and upload updated config proof.",
                remediation_action="Enable Encryption & Verify Proof",
                linked_asset_id=a.id,
                linked_control_id="DPDP-S8-5",
            )
            if d:
                created.append(d)

        if not a.logs_in_india_180d:
            d = _ensure_open_drift(
                db,
                org_id=org_id,
                rule_key=f"asset:{a.id}:logs_180d",
                title=f"180-Day India Log Residency Gap on {a.name}",
                source=a.name,
                framework="CERT-In 2022",
                clause="Directions 2022 (iv)",
                severity="high",
                category="Log Integrity",
                description=(
                    f"Asset '{a.name}' does not confirm rolling 180-day ICT log retention within Indian jurisdiction."
                ),
                penalty_exposure_cr=0.0,
                remediation_cmd=f"# Configure 180-day immutable log retention in ap-south-1/ap-south-2 for '{a.name}'.",
                remediation_action="Restore 180d India Logs",
                linked_asset_id=a.id,
                linked_control_id="CERT-180D",
            )
            if d:
                created.append(d)

        if not a.ntp_synced:
            d = _ensure_open_drift(
                db,
                org_id=org_id,
                rule_key=f"asset:{a.id}:ntp_unsynced",
                title=f"NIC/NPL NTP Clock Sync Missing on {a.name}",
                source=a.name,
                framework="CERT-In 2022",
                clause="Directions 2022 (i)",
                severity="high",
                category="Configuration",
                description=(
                    f"Asset '{a.name}' is not confirmed synchronized to NIC (samay1.nic.in) or NPL NTP references."
                ),
                penalty_exposure_cr=0.0,
                remediation_cmd="chronyc add server samay1.nic.in iburst && chronyc makestep",
                remediation_action="Sync to NIC/NPL NTP",
                linked_asset_id=a.id,
                linked_control_id="CERT-NTP",
            )
            if d:
                created.append(d)

        if a.residency.startswith("Cross-Border") and not a.consent_mapped:
            d = _ensure_open_drift(
                db,
                org_id=org_id,
                rule_key=f"asset:{a.id}:cross_border_unmapped",
                title=f"Unmapped Cross-Border Data Store: {a.name}",
                source=a.name,
                framework="DPDP 2023",
                clause="Section 16",
                severity="critical" if a.sensitivity == "Critical" else "high",
                category="Residency",
                description=f"Asset '{a.name}' resides in {a.residency} without mapped consent/ROPA binding.",
                penalty_exposure_cr=150.0 if a.sensitivity == "Critical" else 50.0,
                remediation_cmd=f"# Review cross-border transfer basis & consent mapping for '{a.name}'.",
                remediation_action="Map Consent & Transfer Basis",
                linked_asset_id=a.id,
                linked_control_id="DPDP-S10",
            )
            if d:
                created.append(d)

    for v in vendors:
        if not v.dpa_signed and not v.offboarding_flagged:
            d = _ensure_open_drift(
                db,
                org_id=org_id,
                rule_key=f"vendor:{v.id}:missing_dpa",
                title=f"Unsigned DPA with Active Processor: {v.name}",
                source=v.name,
                framework="DPDP 2023",
                clause="Section 8(2)",
                severity="high",
                category="Process",
                description=f"Active processor '{v.name}' lacks a signed Data Processing Agreement under DPDP Sec 8(2).",
                penalty_exposure_cr=22.0,
                remediation_cmd=f"# Execute DPDP Sec 8(2) DPA addendum with '{v.name}' and upload signed register proof.",
                remediation_action="Execute DPA",
                linked_control_id="DPDP-S8-2",
            )
            if d:
                created.append(d)

    for c in consents:
        if c.dark_pattern_flag:
            d = _ensure_open_drift(
                db,
                org_id=org_id,
                rule_key=f"consent:{c.id}:dark_pattern",
                title=f"Dark Pattern Flagged on Consent Purpose: {c.purpose}",
                source=c.channel,
                framework="DPDP 2023",
                clause="Section 6(1)",
                severity="high",
                category="Consent / UI",
                description=f"Consent record '{c.id}' ({c.purpose}) is flagged for bundled or pre-selected dark patterns.",
                penalty_exposure_cr=50.0,
                remediation_cmd=f"# Unbundle notice '{c.id}', set default_checked=false, and re-verify UI config.",
                remediation_action="Patch Notice & Unbundle",
                linked_control_id="DPDP-S6",
            )
            if d:
                created.append(d)

    return created


def create_contradiction_drift(
    db: Session,
    *,
    org_id: str,
    control_id: str,
    framework: str,
    clause: str,
    control_title: str,
    evidence_id: str,
    evidence_filename: str,
    summary: str,
    max_penalty_cr: float,
) -> DriftAlert:
    """Track one unresolved contradiction per organization and control."""
    existing = db.scalar(select(DriftAlert).where(DriftAlert.org_id == org_id, DriftAlert.linked_control_id == control_id, DriftAlert.rule_key.like("claim_proof:%"), DriftAlert.resolved.is_(False)).limit(1))
    if existing:
        existing.linked_evidence_id = evidence_id
        existing.description = summary
        return existing
    drift = DriftAlert(
        id=new_id("DRF"),
        org_id=org_id,
        rule_key=f"claim_proof:{control_id}",
        linked_control_id=control_id,
        linked_evidence_id=evidence_id,
        title=f"Claim vs Proof Contradiction: {control_title}",
        source=f"Evidence: {evidence_filename}",
        framework=framework,
        clause=clause,
        severity="critical" if max_penalty_cr >= 150 else "high",
        category="Process",
        description=summary,
        penalty_exposure_cr=float(min(max_penalty_cr, 250.0)),
        remediation_cmd=f"# Inspect control {control_id} in Regulatory Matrix, remediate root gap, and upload updated evidence.",
        remediation_action="Resolve Claim Contradiction",
        resolved=False,
        remediation_status="open",
        remediation_note="",
        external_verified=False,
        is_simulated=False,
        detected_at=utcnow(),
    )
    db.add(drift)
    return drift
