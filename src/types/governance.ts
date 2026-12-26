export type ConsoleView =
  | 'overview'
  | 'inventory'
  | 'lineage'
  | 'consent'
  | 'vendors'
  | 'drift'
  | 'incidents'
  | 'matrix'
  | 'copilot'
  | 'reports';

export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type ComplianceStatus = 'compliant' | 'partial' | 'gap' | 'unassessed' | 'not_applicable';
export type Framework = 'DPDP 2023' | 'CERT-In 2022';
export type VerificationStatus = 'verified' | 'contradicted' | 'partially_verified' | 'unverified' | 'not_applicable';
export type ClaimStatus = 'unassessed' | 'compliant' | 'partial' | 'gap' | 'not_applicable';

export interface UserProfile {
  id: string;
  orgId: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface OrganizationProfile {
  id: string;
  name: string;
  slug: string;
  domain?: string | null;
  industry?: string | null;
  dpoName?: string | null;
  dpoEmail?: string | null;
  certInPocName?: string | null;
  certInPocEmail?: string | null;
  ntpReference?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DataAsset {
  id: string;
  name: string;
  systemType: 'Database' | 'Object Storage' | 'SaaS / CRM' | 'API Vault' | 'Data Lake' | 'Analytics';
  department: string;
  owner: string;
  recordCount: number;
  piiCategories: string[];
  sensitivity: 'Critical' | 'High' | 'Moderate';
  residency: 'India (Mumbai)' | 'India (Hyderabad)' | 'India (On-Prem)' | 'Cross-Border (EU)' | 'Cross-Border (US)';
  encrypted: boolean;
  consentMapped: boolean;
  retentionDays: number;
  requiredRetentionDays: number;
  ntpSynced: boolean;
  logsInIndia180d: boolean;
  lastScanned: string;
  linkedRules: string[];
}

export interface VendorRecord {
  id: string;
  name: string;
  category: string;
  country: string;
  dataShared: string[];
  principalsImpacted: number;
  dpaSigned: boolean;
  breachSlaHours: number;
  certStatus: 'ISO 27001 + SOC2' | 'SOC2 Type II' | 'Self-Attested' | 'Expired';
  residencyCompliant: boolean;
  subProcessorCount: number;
  lastAudited: string;
  dpdpSection: string;
  offboardingFlagged: boolean;
  riskScore: number;
}

export interface DriftAlert {
  id: string;
  title: string;
  source: string;
  framework: Framework;
  clause: string;
  severity: Severity;
  detectedAt: string;
  category: 'Configuration' | 'Process' | 'Consent / UI' | 'Log Integrity' | 'Residency' | 'Shadow PII';
  description: string;
  penaltyExposureCr: number;
  remediationCmd: string;
  remediationAction: string;
  resolved: boolean;
  remediationStatus: string;
  remediationNote: string;
  externalVerified: boolean;
  isSimulated: boolean;
  linkedAssetId?: string | null;
  linkedControlId?: string | null;
  linkedEvidenceId?: string | null;
}

export interface DsrRequest {
  id: string;
  principalMasked: string;
  name: string;
  type: 'Erasure' | 'Access' | 'Correction' | 'Grievance' | 'Consent Withdrawal';
  channel: 'Web Portal' | 'Mobile App' | 'Branch / Offline' | 'Email';
  receivedAt: string;
  slaHoursRemaining: number;
  status: 'pending' | 'in_progress' | 'cascading' | 'resolved';
  systemsCount: number;
  note: string;
  erasureProofSha256?: string | null;
  erasureProofType?: 'rescan' | 'deletion_record' | null;
  erasureProofReviewer?: string | null;
  erasureProofReviewedAt?: string | null;
  erasureProofLabel?: string | null;
}

export interface ConsentRecord {
  id: string;
  purpose: string;
  channel: string;
  language: 'English' | 'Hindi' | 'Tamil' | 'Marathi' | 'Bengali' | 'Telugu';
  activeCount: number;
  withdrawnCount: number;
  noticeVersion: string;
  darkPatternFlag: boolean;
  itemized: boolean;
  lastUpdated: string;
}

export interface IncidentRecord {
  id: string;
  title: string;
  vector: string;
  severity: Severity;
  incidentKind: 'real' | 'drill';
  isSimulated: boolean;
  detectedAtMs: number;
  detectedAt: string;
  certInWindowHours: number;
  dpbWindowHours: number;
  affectedPrincipals: number;
  dataExposed: string[];
  status: 'active' | 'contained' | 'reported';
  filingStatus: 'not_submitted' | 'draft_prepared' | 'submitted_unverified' | 'submitted_verified';
  certInFilingRef?: string | null;
  dpbiFilingRef?: string | null;
  filingVerifiedAt?: string | null;
  checklist: {
    id: string;
    label: string;
    done: boolean;
  }[];
}

export interface RegulatoryControl {
  id: string;
  framework: Framework;
  clause: string;
  title: string;
  requirement: string;
  maxPenaltyLabel: string;
  maxPenaltyCr: number;
  category: string;
  remediationGuide: string;
  weight: number;
  evidenceProfile: string;
  expectedEvidenceHint: string;
  status: ComplianceStatus;
  statusReason: string;
}

export interface EvidenceArtifact {
  id: string;
  controlId: string;
  originalFilename: string;
  contentType: string;
  fileFormat: string;
  sizeBytes: number;
  sha256Hash: string;
  integrityStatus: string;
  authenticityStatus: string;
  authenticityNote: string;
  validationSummary: Record<string, unknown>;
  uploadedBy?: string | null;
  uploadedAt: string;
}

export interface ValidationCheckItem {
  check: string;
  result: 'pass' | 'fail' | 'warn';
  evidenceValue: unknown;
  detail: string;
}

export interface ClaimProofControl {
  controlId: string;
  framework: Framework;
  clause: string;
  title: string;
  category: string;
  maxPenaltyLabel: string;
  maxPenaltyCr: number;
  evidenceProfile: string;
  expectedEvidenceHint: string;
  regulatoryReference: string;
  organizationalClaim: string;
  claimStatus: ClaimStatus;
  verificationStatus: VerificationStatus;
  automatedValidationResult: {
    verificationStatus?: VerificationStatus;
    summary?: string;
    checks?: ValidationCheckItem[];
    passedCount?: number;
    failedCount?: number;
    warningCount?: number;
    contradictionDetected?: boolean;
    parseWarnings?: string[];
    integrityNote?: string;
  };
  latestEvidence: EvidenceArtifact | null;
  evidenceCount: number;
  verifiedAt: string | null;
  updatedAt: string | null;
  integrityVsAuthenticityNote: string;
}

export interface ClaimProofHistoryEntry {
  id: string;
  controlId: string;
  evidenceId?: string | null;
  eventType: string;
  previousStatus?: string | null;
  newStatus: string;
  claimSnapshot: string;
  validationSnapshot: Record<string, unknown>;
  sha256Fingerprint?: string | null;
  actorEmail?: string | null;
  prevEntryHash: string;
  entryHash: string;
  createdAt: string;
}

export interface FlowNode {
  id: string;
  label: string;
  sublabel: string;
  tier: 'source' | 'process' | 'store' | 'vendor';
  x: number;
  y: number;
  encrypted: boolean;
  consentBound: boolean;
  residency: string;
  piiCount: string;
  ntpSynced: boolean;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  encrypted: boolean;
  consentVerified: boolean;
  crossBorder?: boolean;
  driftFlag?: boolean;
}

export interface SnapshotPoint {
  id: string;
  day: string;
  createdAt: string;
  overall: number;
  dpdp: number;
  certIn: number;
  defconLevel: number;
  penaltyExposureCr: number;
  openDrifts: number;
  reason: string;
  snapshotSha256: string;
}

export interface PiiScanSummary {
  id: string;
  assetId?: string | null;
  sourceLabel: string;
  payloadSha256: string;
  totalFindings: number;
  countsByType: Record<string, number>;
  verhoeffValidCount: number;
  verhoeffInvalidCount: number;
  riskScore: number;
  maskedExcerpt: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details: Record<string, unknown>;
  isSimulated: boolean;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

export interface AssessmentControlChange {
  id: string;
  title: string;
  framework: string;
}

export interface AssessmentVendorRisk {
  id: string;
  name: string;
  riskScore: number;
}

export interface AssessmentChanges {
  hasPreviousAssessment: boolean;
  currentScore: number | null;
  previousScore: number | null;
  scoreChange: number | null;
  latestAssessmentAt: string | null;
  previousAssessmentAt: string | null;
  newlyFailed: AssessmentControlChange[];
  newlyFixed: AssessmentControlChange[];
  newVendorRisks: AssessmentVendorRisk[];
}

export interface ComputedMetrics {
  hasData: boolean;
  overallScore: number | null;
  dpdpScore: number | null;
  certInScore: number | null;
  defconLevel: 1 | 2 | 3 | 4 | 5 | null;
  defconLabel: string;
  defconTone: 'crimson' | 'amber' | 'emerald' | 'neutral';
  evidenceCoverage: number;
  assessmentChanges: AssessmentChanges;
  penaltyExposureCr: number;
  openDrifts: number;
  criticalDrifts: number;
  unencryptedAssets: number;
  highRiskVendors: number;
  pendingDsrs: number;
  darkPatternsCount: number;
  activeIncidents: number;
  activeDrills: number;
  totalPrincipals: number;
  totalConsentTokens: number;
  assetCount: number;
  vendorCount: number;
  consentCount: number;
  ntpCompliantAssets: number;
  logsCompliantAssets: number;
  claimProofSummary: Record<string, number>;
  lastAuditStamp: string | null;
  disclaimer: string;
}

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  tone: 'emerald' | 'crimson' | 'amber' | 'neutral';
}
