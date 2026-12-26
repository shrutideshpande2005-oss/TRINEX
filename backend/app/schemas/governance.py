from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import Field

from app.schemas.common import ApiModel

Severity = Literal["critical", "high", "medium", "low"]
Framework = Literal["DPDP 2023", "CERT-In 2022"]
ComplianceStatus = Literal["compliant", "partial", "gap"]

SystemType = Literal["Database", "Object Storage", "SaaS / CRM", "API Vault", "Data Lake", "Analytics"]
Sensitivity = Literal["Critical", "High", "Moderate"]
Residency = Literal["India (Mumbai)", "India (Hyderabad)", "India (On-Prem)", "Cross-Border (EU)", "Cross-Border (US)"]
CertStatus = Literal["ISO 27001 + SOC2", "SOC2 Type II", "Self-Attested", "Expired"]
DriftCategory = Literal["Configuration", "Process", "Consent / UI", "Log Integrity", "Residency", "Shadow PII"]
DsrType = Literal["Erasure", "Access", "Correction", "Grievance", "Consent Withdrawal"]
DsrChannel = Literal["Web Portal", "Mobile App", "Branch / Offline", "Email"]
DsrStatus = Literal["pending", "in_progress", "cascading", "resolved"]
ConsentLanguage = Literal["English", "Hindi", "Tamil", "Marathi", "Bengali", "Telugu"]
IncidentStatus = Literal["active", "contained", "reported"]
FilingStatus = Literal["not_submitted", "draft_prepared", "submitted_unverified", "submitted_verified"]


# --- Data Assets ---
class DataAssetCreate(ApiModel):
    name: str = Field(..., min_length=2, max_length=200)
    systemType: SystemType = Field(..., alias="system_type")
    department: str = Field(..., min_length=1, max_length=120)
    owner: str = Field(default="Unassigned", max_length=140)
    recordCount: int = Field(default=0, alias="record_count", ge=0)
    piiCategories: List[str] = Field(default_factory=list, alias="pii_categories")
    sensitivity: Sensitivity
    residency: Residency
    encrypted: bool = False
    consentMapped: bool = Field(default=False, alias="consent_mapped")
    retentionDays: int = Field(default=365, alias="retention_days", ge=0)
    requiredRetentionDays: int = Field(default=180, alias="required_retention_days", ge=0)
    ntpSynced: bool = Field(default=False, alias="ntp_synced")
    logsInIndia180d: bool = Field(default=False, alias="logs_in_india_180d")
    linkedRules: List[str] = Field(default_factory=list, alias="linked_rules")


class DataAssetUpdate(ApiModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    systemType: Optional[SystemType] = Field(default=None, alias="system_type")
    department: Optional[str] = Field(default=None, max_length=120)
    owner: Optional[str] = Field(default=None, max_length=140)
    recordCount: Optional[int] = Field(default=None, alias="record_count", ge=0)
    piiCategories: Optional[List[str]] = Field(default=None, alias="pii_categories")
    sensitivity: Optional[Sensitivity] = None
    residency: Optional[Residency] = None
    encrypted: Optional[bool] = None
    consentMapped: Optional[bool] = Field(default=None, alias="consent_mapped")
    retentionDays: Optional[int] = Field(default=None, alias="retention_days", ge=0)
    requiredRetentionDays: Optional[int] = Field(default=None, alias="required_retention_days", ge=0)
    ntpSynced: Optional[bool] = Field(default=None, alias="ntp_synced")
    logsInIndia180d: Optional[bool] = Field(default=None, alias="logs_in_india_180d")
    linkedRules: Optional[List[str]] = Field(default=None, alias="linked_rules")


class DataAssetOut(ApiModel):
    id: str
    name: str
    systemType: str
    department: str
    owner: str
    recordCount: int
    piiCategories: List[str]
    sensitivity: str
    residency: str
    encrypted: bool
    consentMapped: bool
    retentionDays: int
    requiredRetentionDays: int
    ntpSynced: bool
    logsInIndia180d: bool
    lastScanned: str
    linkedRules: List[str]


# --- PII Scanner ---
class PiiScanRequest(ApiModel):
    text: str = Field(..., min_length=1, max_length=200_000)
    sourceLabel: str = Field(default="Manual Scan Input", alias="source_label", max_length=160)
    assetId: Optional[str] = Field(default=None, alias="asset_id")
    persistSummary: bool = Field(default=True, alias="persist_summary")


class PiiFindingOut(ApiModel):
    id: str
    type: str
    masked: str
    validChecksum: Optional[bool] = None
    sensitivity: str
    dpdpNote: str
    start: int
    end: int


class PiiScanSummaryOut(ApiModel):
    id: str
    assetId: Optional[str] = None
    sourceLabel: str
    payloadSha256: str
    totalFindings: int
    countsByType: Dict[str, int]
    verhoeffValidCount: int
    verhoeffInvalidCount: int
    riskScore: int
    maskedExcerpt: str
    createdAt: str


class PiiScanResultOut(ApiModel):
    findings: List[PiiFindingOut]
    maskedText: str
    riskScore: int
    countsByType: Dict[str, int]
    verhoeffValidCount: int
    verhoeffInvalidCount: int
    payloadSha256: str
    summaryId: Optional[str] = None
    rawPersisted: bool = False


class PiiFileFindingOut(ApiModel):
    type: str
    masked: str
    sensitivity: str
    validChecksum: Optional[bool] = None
    line: int
    column: int
    endLine: int
    endColumn: int


class PiiFileScanResultOut(ApiModel):
    fileType: Literal["csv", "json", "txt"]
    totalFindings: int
    countsByType: Dict[str, int]
    findings: List[PiiFileFindingOut]
    riskScore: int
    payloadSha256: str
    summaryId: str
    rawPersisted: bool = False


# --- Vendors ---
class VendorCreate(ApiModel):
    name: str = Field(..., min_length=2, max_length=200)
    category: str = Field(..., min_length=2, max_length=120)
    country: str = Field(..., min_length=2, max_length=80)
    dataShared: List[str] = Field(default_factory=list, alias="data_shared")
    principalsImpacted: int = Field(default=0, alias="principals_impacted", ge=0)
    dpaSigned: bool = Field(default=False, alias="dpa_signed")
    breachSlaHours: int = Field(default=24, alias="breach_sla_hours", ge=1, le=720)
    certStatus: CertStatus = Field(default="Self-Attested", alias="cert_status")
    residencyCompliant: bool = Field(default=True, alias="residency_compliant")
    subProcessorCount: int = Field(default=0, alias="sub_processor_count", ge=0)
    dpdpSection: str = Field(default="Sec 8(2)", alias="dpdp_section", max_length=100)
    offboardingFlagged: bool = Field(default=False, alias="offboarding_flagged")


class VendorUpdate(ApiModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    category: Optional[str] = None
    country: Optional[str] = None
    dataShared: Optional[List[str]] = Field(default=None, alias="data_shared")
    principalsImpacted: Optional[int] = Field(default=None, alias="principals_impacted", ge=0)
    dpaSigned: Optional[bool] = Field(default=None, alias="dpa_signed")
    breachSlaHours: Optional[int] = Field(default=None, alias="breach_sla_hours", ge=1, le=720)
    certStatus: Optional[CertStatus] = Field(default=None, alias="cert_status")
    residencyCompliant: Optional[bool] = Field(default=None, alias="residency_compliant")
    subProcessorCount: Optional[int] = Field(default=None, alias="sub_processor_count", ge=0)
    dpdpSection: Optional[str] = Field(default=None, alias="dpdp_section")
    offboardingFlagged: Optional[bool] = Field(default=None, alias="offboarding_flagged")


class VendorOut(ApiModel):
    id: str
    name: str
    category: str
    country: str
    dataShared: List[str]
    principalsImpacted: int
    dpaSigned: bool
    breachSlaHours: int
    certStatus: str
    residencyCompliant: bool
    subProcessorCount: int
    lastAudited: str
    dpdpSection: str
    offboardingFlagged: bool
    riskScore: int


# --- Consents ---
class ConsentCreate(ApiModel):
    purpose: str = Field(..., min_length=2, max_length=220)
    channel: str = Field(..., min_length=2, max_length=120)
    language: ConsentLanguage = "English"
    activeCount: int = Field(default=0, alias="active_count", ge=0)
    withdrawnCount: int = Field(default=0, alias="withdrawn_count", ge=0)
    noticeVersion: str = Field(default="v1.0", alias="notice_version", max_length=80)
    darkPatternFlag: bool = Field(default=False, alias="dark_pattern_flag")
    itemized: bool = True


class ConsentUpdate(ApiModel):
    purpose: Optional[str] = None
    channel: Optional[str] = None
    language: Optional[ConsentLanguage] = None
    activeCount: Optional[int] = Field(default=None, alias="active_count", ge=0)
    withdrawnCount: Optional[int] = Field(default=None, alias="withdrawn_count", ge=0)
    noticeVersion: Optional[str] = Field(default=None, alias="notice_version")
    darkPatternFlag: Optional[bool] = Field(default=None, alias="dark_pattern_flag")
    itemized: Optional[bool] = None


class ConsentOut(ApiModel):
    id: str
    purpose: str
    channel: str
    language: str
    activeCount: int
    withdrawnCount: int
    noticeVersion: str
    darkPatternFlag: bool
    itemized: bool
    lastUpdated: str


# --- DSR Requests ---
class DsrCreate(ApiModel):
    principalMasked: str = Field(..., alias="principal_masked", min_length=3, max_length=60)
    name: str = Field(..., min_length=1, max_length=140)
    type: DsrType
    channel: DsrChannel
    slaHours: int = Field(default=72, alias="sla_hours", ge=1, le=2160)
    systemsCount: int = Field(default=1, alias="systems_count", ge=1)
    note: str = Field(default="", max_length=1000)


class DsrUpdate(ApiModel):
    status: Optional[DsrStatus] = None
    note: Optional[str] = None
    systemsCount: Optional[int] = Field(default=None, alias="systems_count", ge=1)


class DsrOut(ApiModel):
    id: str
    principalMasked: str
    name: str
    type: str
    channel: str
    receivedAt: str
    slaHoursRemaining: int
    status: str
    systemsCount: int
    note: str
    erasureProofSha256: Optional[str] = None
    erasureProofType: Optional[str] = None
    erasureProofReviewer: Optional[str] = None
    erasureProofReviewedAt: Optional[str] = None
    erasureProofLabel: Optional[str] = None


# --- Drift Alerts ---
class DriftCreate(ApiModel):
    title: str = Field(..., min_length=3, max_length=240)
    source: str = Field(..., min_length=1, max_length=200)
    framework: Framework
    clause: str = Field(..., min_length=1, max_length=80)
    severity: Severity
    category: DriftCategory
    description: str = Field(..., min_length=3, max_length=2000)
    penaltyExposureCr: float = Field(default=0.0, alias="penalty_exposure_cr", ge=0)
    remediationCmd: str = Field(default="", alias="remediation_cmd")
    remediationAction: str = Field(default="Review & Remediate", alias="remediation_action")
    linkedAssetId: Optional[str] = Field(default=None, alias="linked_asset_id")
    linkedControlId: Optional[str] = Field(default=None, alias="linked_control_id")
    isSimulated: bool = Field(default=False, alias="is_simulated")


class DriftRemediateRequest(ApiModel):
    remediationNote: str = Field(default="", alias="remediation_note", max_length=1000)
    externalVerified: bool = Field(default=False, alias="external_verified")


class DriftOut(ApiModel):
    id: str
    title: str
    source: str
    framework: str
    clause: str
    severity: str
    detectedAt: str
    category: str
    description: str
    penaltyExposureCr: float
    remediationCmd: str
    remediationAction: str
    resolved: bool
    remediationStatus: str
    remediationNote: str
    externalVerified: bool
    isSimulated: bool
    linkedAssetId: Optional[str] = None
    linkedControlId: Optional[str] = None
    linkedEvidenceId: Optional[str] = None


# --- Incidents ---
class IncidentChecklistItemOut(ApiModel):
    id: str
    label: str
    done: bool


class IncidentCreate(ApiModel):
    title: str = Field(..., min_length=3, max_length=240)
    vector: str = Field(..., min_length=2, max_length=220)
    severity: Severity
    incidentKind: Literal["real", "drill"] = Field(default="real", alias="incident_kind")
    affectedPrincipals: int = Field(default=0, alias="affected_principals", ge=0)
    dataExposed: List[str] = Field(default_factory=list, alias="data_exposed")
    certInWindowHours: int = Field(default=6, alias="cert_in_window_hours", ge=1, le=72)
    dpbWindowHours: int = Field(default=72, alias="dpb_window_hours", ge=1, le=720)
    checklistLabels: Optional[List[str]] = Field(default=None, alias="checklist_labels")


class IncidentFilingUpdate(ApiModel):
    filingStatus: FilingStatus = Field(..., alias="filing_status")
    certInFilingRef: Optional[str] = Field(default=None, alias="cert_in_filing_ref", max_length=120)
    dpbiFilingRef: Optional[str] = Field(default=None, alias="dpbi_filing_ref", max_length=120)
    externalVerified: bool = Field(default=False, alias="external_verified")


class IncidentOut(ApiModel):
    id: str
    title: str
    vector: str
    severity: str
    incidentKind: str
    isSimulated: bool
    detectedAtMs: int
    detectedAt: str
    certInWindowHours: int
    dpbWindowHours: int
    affectedPrincipals: int
    dataExposed: List[str]
    status: str
    filingStatus: str
    certInFilingRef: Optional[str] = None
    dpbiFilingRef: Optional[str] = None
    filingVerifiedAt: Optional[str] = None
    checklist: List[IncidentChecklistItemOut]


# --- Lineage ---
class FlowNodeCreate(ApiModel):
    label: str = Field(..., min_length=1, max_length=120)
    sublabel: str = Field(default="", max_length=140)
    tier: Literal["source", "process", "store", "vendor"]
    x: float = 120.0
    y: float = 120.0
    encrypted: bool = False
    consentBound: bool = Field(default=False, alias="consent_bound")
    residency: str = "India"
    piiCount: str = Field(default="0 records", alias="pii_count")
    ntpSynced: bool = Field(default=False, alias="ntp_synced")


class FlowNodeUpdate(ApiModel):
    label: Optional[str] = None
    sublabel: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None
    encrypted: Optional[bool] = None
    consentBound: Optional[bool] = Field(default=None, alias="consent_bound")
    residency: Optional[str] = None
    piiCount: Optional[str] = Field(default=None, alias="pii_count")
    ntpSynced: Optional[bool] = Field(default=None, alias="ntp_synced")


class FlowNodeOut(ApiModel):
    id: str
    label: str
    sublabel: str
    tier: str
    x: float
    y: float
    encrypted: bool
    consentBound: bool
    residency: str
    piiCount: str
    ntpSynced: bool


class FlowEdgeCreate(ApiModel):
    fromNode: str = Field(..., alias="from")
    toNode: str = Field(..., alias="to")
    label: str = Field(..., min_length=1, max_length=120)
    encrypted: bool = False
    consentVerified: bool = Field(default=False, alias="consent_verified")
    crossBorder: bool = Field(default=False, alias="cross_border")


class FlowEdgeUpdate(ApiModel):
    label: Optional[str] = None
    encrypted: Optional[bool] = None
    consentVerified: Optional[bool] = Field(default=None, alias="consent_verified")
    crossBorder: Optional[bool] = Field(default=None, alias="cross_border")


class FlowEdgeOut(ApiModel):
    id: str
    from_: str = Field(..., alias="from")
    to: str
    label: str
    encrypted: bool
    consentVerified: bool
    crossBorder: bool
    driftFlag: bool


class LineageOut(ApiModel):
    nodes: List[FlowNodeOut]
    edges: List[FlowEdgeOut]


# --- Controls & Dashboard ---
class RegulatoryControlOut(ApiModel):
    id: str
    framework: str
    clause: str
    title: str
    requirement: str
    maxPenaltyLabel: str
    maxPenaltyCr: float
    category: str
    remediationGuide: str
    weight: int
    evidenceProfile: str
    expectedEvidenceHint: str
    status: str
    statusReason: str


class AssessmentControlChangeOut(ApiModel):
    id: str
    title: str
    framework: str


class AssessmentVendorRiskOut(ApiModel):
    id: str
    name: str
    riskScore: int


class AssessmentChangesOut(ApiModel):
    hasPreviousAssessment: bool
    currentScore: Optional[int] = None
    previousScore: Optional[int] = None
    scoreChange: Optional[int] = None
    latestAssessmentAt: Optional[str] = None
    previousAssessmentAt: Optional[str] = None
    newlyFailed: List[AssessmentControlChangeOut] = Field(default_factory=list)
    newlyFixed: List[AssessmentControlChangeOut] = Field(default_factory=list)
    newVendorRisks: List[AssessmentVendorRiskOut] = Field(default_factory=list)


class ComputedMetricsOut(ApiModel):
    hasData: bool
    overallScore: Optional[int]
    dpdpScore: Optional[int]
    certInScore: Optional[int]
    defconLevel: Optional[int]
    defconLabel: str
    defconTone: Literal["crimson", "amber", "emerald", "neutral"]
    evidenceCoverage: int
    assessmentChanges: AssessmentChangesOut
    penaltyExposureCr: float
    openDrifts: int
    criticalDrifts: int
    unencryptedAssets: int
    highRiskVendors: int
    pendingDsrs: int
    darkPatternsCount: int
    activeIncidents: int
    activeDrills: int
    totalPrincipals: int
    totalConsentTokens: int
    assetCount: int
    vendorCount: int
    consentCount: int
    ntpCompliantAssets: int
    logsCompliantAssets: int
    claimProofSummary: Dict[str, int]
    lastAuditStamp: Optional[str]
    disclaimer: str


class SnapshotPointOut(ApiModel):
    id: str
    day: str
    createdAt: str
    overall: int
    dpdp: int
    certIn: int
    defconLevel: int
    penaltyExposureCr: float
    openDrifts: int
    reason: str
    snapshotSha256: str


class AuditLogOut(ApiModel):
    id: str
    actorEmail: Optional[str] = None
    action: str
    resourceType: str
    resourceId: Optional[str] = None
    details: Dict[str, Any]
    isSimulated: bool
    prevHash: str
    entryHash: str
    createdAt: str


class OracleQueryRequest(ApiModel):
    query: str = Field(..., min_length=1, max_length=1000)


class OracleResponseOut(ApiModel):
    title: str
    body: str
    bullets: List[str]
    actionLabel: Optional[str] = None
    actionView: Optional[str] = None
    generatedAt: str
    disclaimer: str
