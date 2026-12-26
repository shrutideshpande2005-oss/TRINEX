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
export type ComplianceStatus = 'compliant' | 'partial' | 'gap';
export type Framework = 'DPDP 2023' | 'CERT-In 2022';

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
  breachSlaHours: number; // CERT-In requires supporting 6h internal readiness
  certStatus: 'ISO 27001 + SOC2' | 'SOC2 Type II' | 'Self-Attested' | 'Expired';
  residencyCompliant: boolean;
  subProcessorCount: number;
  lastAudited: string;
  dpdpSection: string;
  offboardingFlagged: boolean;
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
  linkedAssetId?: string;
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
  detectedAtMs: number;
  certInWindowHours: number; // 6 hours
  dpbWindowHours: number; // 72 hours
  affectedPrincipals: number;
  dataExposed: string[];
  status: 'active' | 'contained' | 'reported';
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

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  tone: 'emerald' | 'crimson' | 'amber' | 'neutral';
}

