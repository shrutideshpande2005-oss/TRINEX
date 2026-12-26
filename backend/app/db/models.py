from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.ids import utcnow
from app.db.base import Base


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    domain: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    industry: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    dpo_name: Mapped[Optional[str]] = mapped_column(String(140), nullable=True)
    dpo_email: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    cert_in_poc_name: Mapped[Optional[str]] = mapped_column(String(140), nullable=True)
    cert_in_poc_email: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    ntp_reference: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    users: Mapped[List["User"]] = relationship(back_populates="organization", cascade="all, delete-orphan")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(200), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(140), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(40), nullable=False, default="viewer")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    organization: Mapped["Organization"] = relationship(back_populates="users")


class DataAsset(Base):
    __tablename__ = "data_assets"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    system_type: Mapped[str] = mapped_column(String(60), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False)
    owner: Mapped[str] = mapped_column(String(140), nullable=False)
    record_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pii_categories: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    sensitivity: Mapped[str] = mapped_column(String(30), nullable=False)
    residency: Mapped[str] = mapped_column(String(60), nullable=False)
    encrypted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consent_mapped: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    retention_days: Mapped[int] = mapped_column(Integer, default=365, nullable=False)
    required_retention_days: Mapped[int] = mapped_column(Integer, default=180, nullable=False)
    ntp_synced: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    logs_in_india_180d: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    linked_rules: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    last_scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class PiiScanSummary(Base):
    """Stores ONLY masked scan metadata — never raw sensitive identifiers."""
    __tablename__ = "pii_scan_summaries"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    asset_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("data_assets.id", ondelete="SET NULL"), nullable=True)
    source_label: Mapped[str] = mapped_column(String(160), nullable=False, default="Manual Scan Input")
    payload_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    total_findings: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    counts_by_type: Mapped[Dict[str, int]] = mapped_column(JSON, default=dict, nullable=False)
    verhoeff_valid_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    verhoeff_invalid_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    risk_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    masked_excerpt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_by: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Vendor(Base):
    __tablename__ = "vendors"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(120), nullable=False)
    country: Mapped[str] = mapped_column(String(80), nullable=False)
    data_shared: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    principals_impacted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    dpa_signed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    breach_sla_hours: Mapped[int] = mapped_column(Integer, default=24, nullable=False)
    cert_status: Mapped[str] = mapped_column(String(60), nullable=False, default="Self-Attested")
    residency_compliant: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sub_processor_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    dpdp_section: Mapped[str] = mapped_column(String(100), nullable=False, default="Sec 8(2)")
    offboarding_flagged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    computed_risk_score: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    last_audited_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Consent(Base):
    __tablename__ = "consents"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    purpose: Mapped[str] = mapped_column(String(220), nullable=False)
    channel: Mapped[str] = mapped_column(String(120), nullable=False)
    language: Mapped[str] = mapped_column(String(40), nullable=False, default="English")
    active_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    withdrawn_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notice_version: Mapped[str] = mapped_column(String(80), nullable=False, default="v1.0")
    dark_pattern_flag: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    itemized: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class DsrRequest(Base):
    __tablename__ = "dsr_requests"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    principal_masked: Mapped[str] = mapped_column(String(60), nullable=False)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    channel: Mapped[str] = mapped_column(String(60), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    sla_due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="pending")
    systems_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    erasure_proof_sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    erasure_proof_type: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    erasure_proof_reviewer_email: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    erasure_proof_reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class RegulatoryControl(Base):
    __tablename__ = "regulatory_controls"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    framework: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    clause: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    requirement: Mapped[str] = mapped_column(Text, nullable=False)
    max_penalty_label: Mapped[str] = mapped_column(String(80), nullable=False)
    max_penalty_cr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    remediation_guide: Mapped[str] = mapped_column(Text, nullable=False)
    weight: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    evidence_profile: Mapped[str] = mapped_column(String(60), nullable=False, default="general")
    expected_evidence_hint: Mapped[str] = mapped_column(Text, default="", nullable=False)


class EvidenceArtifact(Base):
    __tablename__ = "evidence_artifacts"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    control_id: Mapped[str] = mapped_column(String(48), ForeignKey("regulatory_controls.id", ondelete="CASCADE"), nullable=False, index=True)
    original_filename: Mapped[str] = mapped_column(String(200), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(260), nullable=False, unique=True)
    content_type: Mapped[str] = mapped_column(String(120), nullable=False)
    file_format: Mapped[str] = mapped_column(String(20), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    authenticity_status: Mapped[str] = mapped_column(String(48), nullable=False, default="unverified_self_submitted")
    validation_summary: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    uploaded_by: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ControlAssessment(Base):
    """Claim vs Proof record per organization & regulatory control."""
    __tablename__ = "control_assessments"
    __table_args__ = (UniqueConstraint("org_id", "control_id", name="uq_control_assessment_org_ctrl"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    control_id: Mapped[str] = mapped_column(String(48), ForeignKey("regulatory_controls.id", ondelete="CASCADE"), nullable=False, index=True)
    organizational_claim: Mapped[str] = mapped_column(Text, default="", nullable=False)
    claim_status: Mapped[str] = mapped_column(String(30), default="unassessed", nullable=False)
    verification_status: Mapped[str] = mapped_column(String(30), default="unverified", nullable=False)
    automated_validation_result: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    regulatory_reference: Mapped[str] = mapped_column(String(120), nullable=False)
    latest_evidence_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("evidence_artifacts.id", ondelete="SET NULL"), nullable=True)
    verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_by: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class ClaimProofHistory(Base):
    """Append-only hash-chained audit history for Claim vs Proof."""
    __tablename__ = "claim_proof_history"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    control_id: Mapped[str] = mapped_column(String(48), ForeignKey("regulatory_controls.id", ondelete="CASCADE"), nullable=False, index=True)
    evidence_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("evidence_artifacts.id", ondelete="SET NULL"), nullable=True)
    event_type: Mapped[str] = mapped_column(String(50), nullable=False)
    previous_status: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    new_status: Mapped[str] = mapped_column(String(30), nullable=False)
    claim_snapshot: Mapped[str] = mapped_column(Text, default="", nullable=False)
    validation_snapshot: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    sha256_fingerprint: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    actor_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_email: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    prev_entry_hash: Mapped[str] = mapped_column(String(64), nullable=False, default="GENESIS")
    entry_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class DriftAlert(Base):
    __tablename__ = "drift_alerts"
    __table_args__ = (Index("ix_drift_org_rule_resolved", "org_id", "rule_key", "resolved"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    linked_asset_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("data_assets.id", ondelete="SET NULL"), nullable=True)
    linked_control_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("regulatory_controls.id", ondelete="SET NULL"), nullable=True)
    linked_evidence_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("evidence_artifacts.id", ondelete="SET NULL"), nullable=True)
    rule_key: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    source: Mapped[str] = mapped_column(String(200), nullable=False)
    framework: Mapped[str] = mapped_column(String(40), nullable=False)
    clause: Mapped[str] = mapped_column(String(80), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    penalty_exposure_cr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    remediation_cmd: Mapped[str] = mapped_column(Text, nullable=False, default="")
    remediation_action: Mapped[str] = mapped_column(String(160), nullable=False, default="Review & Remediate")
    resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    remediation_status: Mapped[str] = mapped_column(String(50), nullable=False, default="open")
    remediation_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    external_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    vector: Mapped[str] = mapped_column(String(220), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    incident_kind: Mapped[str] = mapped_column(String(20), nullable=False, default="real")  # real | drill
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    cert_in_window_hours: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    dpb_window_hours: Mapped[int] = mapped_column(Integer, default=72, nullable=False)
    affected_principals: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    data_exposed: Mapped[List[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="active", nullable=False)  # active | contained | reported
    # Never claim external submission unless verified
    filing_status: Mapped[str] = mapped_column(String(48), default="not_submitted", nullable=False)
    cert_in_filing_ref: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    dpbi_filing_ref: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    filing_verified_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    checklist: Mapped[List["IncidentChecklistItem"]] = relationship(
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="IncidentChecklistItem.sort_order",
    )


class IncidentChecklistItem(Base):
    __tablename__ = "incident_checklist_items"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    incident_id: Mapped[str] = mapped_column(String(48), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(240), nullable=False)
    done: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    incident: Mapped["Incident"] = relationship(back_populates="checklist")


class FlowNode(Base):
    __tablename__ = "flow_nodes"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    sublabel: Mapped[str] = mapped_column(String(140), nullable=False, default="")
    tier: Mapped[str] = mapped_column(String(20), nullable=False)  # source | process | store | vendor
    x: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    y: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    encrypted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consent_bound: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    residency: Mapped[str] = mapped_column(String(80), nullable=False, default="India")
    pii_count: Mapped[str] = mapped_column(String(60), nullable=False, default="0 records")
    ntp_synced: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class FlowEdge(Base):
    __tablename__ = "flow_edges"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    from_node_id: Mapped[str] = mapped_column(String(48), ForeignKey("flow_nodes.id", ondelete="CASCADE"), nullable=False)
    to_node_id: Mapped[str] = mapped_column(String(48), ForeignKey("flow_nodes.id", ondelete="CASCADE"), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    encrypted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consent_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    cross_border: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    drift_flag: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ReadinessSnapshot(Base):
    __tablename__ = "readiness_snapshots"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    overall_score: Mapped[int] = mapped_column(Integer, nullable=False)
    dpdp_score: Mapped[int] = mapped_column(Integer, nullable=False)
    cert_in_score: Mapped[int] = mapped_column(Integer, nullable=False)
    defcon_level: Mapped[int] = mapped_column(Integer, nullable=False)
    penalty_exposure_cr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    open_drifts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    snapshot_reason: Mapped[str] = mapped_column(String(120), nullable=False, default="evaluation")
    snapshot_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    assessment_details: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class AuditLog(Base):
    """Append-only hash-chained organization audit log."""
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    org_id: Mapped[str] = mapped_column(String(48), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_id: Mapped[Optional[str]] = mapped_column(String(48), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_email: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(60), nullable=False)
    resource_id: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    details: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False, default="GENESIS")
    entry_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
