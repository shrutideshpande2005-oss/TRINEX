import type {
  AuditLogEntry,
  ClaimProofControl,
  ClaimProofHistoryEntry,
  ClaimStatus,
  ComputedMetrics,
  ConsentRecord,
  DataAsset,
  DriftAlert,
  DsrRequest,
  FlowEdge,
  FlowNode,
  IncidentRecord,
  OrganizationProfile,
  PiiScanSummary,
  RegulatoryControl,
  SnapshotPoint,
  UserProfile,
  VendorRecord,
} from '../types/governance';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1';

// In-memory bearer token mirror; primary session uses HttpOnly SameSite cookie set by FastAPI.
let memoryToken: string | null = null;

export function setAccessToken(token: string | null) {
  memoryToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface Envelope<T> {
  ok: boolean;
  data: T;
  message?: string;
  disclaimer?: string;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<Envelope<T>> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (typeof errJson?.detail === 'string') {
        message = errJson.detail;
      } else if (Array.isArray(errJson?.detail) && errJson.detail[0]?.msg) {
        message = errJson.detail[0].msg;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as Envelope<T>;
}

export interface AuthSessionResponse {
  accessToken: string;
  tokenType: string;
  user: UserProfile;
  organization: OrganizationProfile;
}

export interface ScanApiResponse {
  findings: Array<{
    id: string;
    type: string;
    masked: string;
    validChecksum: boolean | null;
    sensitivity: 'Critical' | 'High' | 'Moderate';
    dpdpNote: string;
    start: number;
    end: number;
  }>;
  maskedText: string;
  riskScore: number;
  countsByType: Record<string, number>;
  verhoeffValidCount: number;
  verhoeffInvalidCount: number;
  payloadSha256: string;
  summaryId: string | null;
  rawPersisted: boolean;
}

export interface PiiFileScanApiResponse {
  fileType: 'csv' | 'json' | 'txt';
  totalFindings: number;
  countsByType: Record<string, number>;
  findings: Array<{
    type: string;
    masked: string;
    sensitivity: 'Critical' | 'High' | 'Moderate';
    validChecksum: boolean | null;
    line: number;
    column: number;
    endLine: number;
    endColumn: number;
  }>;
  riskScore: number;
  payloadSha256: string;
  summaryId: string;
  rawPersisted: boolean;
}

export async function downloadReport(kind: "json" | "csv"): Promise<Blob> {
  const headers = new Headers();
  if (memoryToken) headers.set("Authorization", `Bearer ${memoryToken}`);
  const response = await fetch(`${API_BASE}/reports/export/${kind}`, { headers, credentials: "include" });
  if (!response.ok) throw new ApiError(`Export failed (${response.status})`, response.status);
  return response.blob();
}

export const api = {
  // Auth
  register: (payload: { organizationName: string; fullName: string; email: string; password: string; industry?: string }) =>
    request<AuthSessionResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<AuthSessionResponse>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => request<{ user: UserProfile; organization: OrganizationProfile }>('/auth/me'),

  // Dashboard
  getSummary: () => request<ComputedMetrics>('/dashboard/summary'),
  getHistory: () => request<SnapshotPoint[]>('/dashboard/history'),
  evaluate: () => request<ComputedMetrics>('/dashboard/evaluate', { method: 'POST' }),

  // Assets
  listAssets: () => request<DataAsset[]>('/assets'),
  createAsset: (payload: Omit<DataAsset, 'id' | 'lastScanned'>) =>
    request<DataAsset>('/assets', { method: 'POST', body: JSON.stringify(payload) }),
  updateAsset: (id: string, patch: Partial<DataAsset>) =>
    request<DataAsset>(`/assets/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteAsset: (id: string) => request<unknown>(`/assets/${id}`, { method: 'DELETE' }),

  // Scanner (masked summary only — zero raw PII persisted)
  scanPii: (text: string, sourceLabel = 'Interactive Scanner', persistSummary = true) =>
    request<ScanApiResponse>('/scanner/scan', {
      method: 'POST',
      body: JSON.stringify({ text, sourceLabel, persistSummary }),
    }),
  scanPiiFile: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<PiiFileScanApiResponse>('/scanner/scan-file', {
      method: 'POST',
      body: formData,
    });
  },
  scanHistory: () => request<PiiScanSummary[]>('/scanner/history'),

  // Lineage
  getLineage: () => request<{ nodes: FlowNode[]; edges: FlowEdge[] }>('/lineage'),
  createNode: (payload: Omit<FlowNode, 'id'>) =>
    request<FlowNode>('/lineage/nodes', { method: 'POST', body: JSON.stringify(payload) }),
  updateNode: (id: string, patch: Partial<FlowNode>) =>
    request<FlowNode>(`/lineage/nodes/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  createEdge: (payload: { from: string; to: string; label: string; encrypted: boolean; consentVerified: boolean; crossBorder?: boolean }) =>
    request<FlowEdge>('/lineage/edges', { method: 'POST', body: JSON.stringify(payload) }),
  updateEdge: (id: string, patch: Partial<FlowEdge>) =>
    request<FlowEdge>(`/lineage/edges/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  // Consents
  listConsents: () => request<ConsentRecord[]>('/consents'),
  createConsent: (payload: Omit<ConsentRecord, 'id' | 'lastUpdated'>) =>
    request<ConsentRecord>('/consents', { method: 'POST', body: JSON.stringify(payload) }),
  patchConsentNotice: (id: string) => request<ConsentRecord>(`/consents/${id}/patch-notice`, { method: 'POST' }),
  noticeTemplates: () =>
    request<Record<ConsentRecord['language'], { title: string; body: string; ctaAccept: string; ctaWithdraw: string }>>(
      '/consents/notice-templates'
    ),

  // DSRs
  listDsrs: () => request<DsrRequest[]>('/dsrs'),
  createDsr: (payload: {
    principalMasked: string;
    name: string;
    type: DsrRequest['type'];
    channel: DsrRequest['channel'];
    slaHours?: number;
    systemsCount?: number;
    note?: string;
  }) => request<DsrRequest>('/dsrs', { method: 'POST', body: JSON.stringify(payload) }),
  advanceDsr: (id: string) => request<DsrRequest>(`/dsrs/${id}/advance`, { method: 'POST' }),
  resolveErasureDsr: (id: string, proofType: 'rescan' | 'deletion_record', file: File) => {
    const body = new FormData();
    body.append('proof_type', proofType);
    body.append('file', file);
    return request<DsrRequest>(`/dsrs/${id}/resolve-with-proof`, { method: 'POST', body });
  },

  // Vendors
  listVendors: () => request<VendorRecord[]>('/vendors'),
  createVendor: (payload: Omit<VendorRecord, 'id' | 'lastAudited' | 'riskScore'>) =>
    request<VendorRecord>('/vendors', { method: 'POST', body: JSON.stringify(payload) }),
  updateVendor: (id: string, patch: Partial<VendorRecord>) =>
    request<VendorRecord>(`/vendors/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  // Drifts
  listDrifts: () => request<DriftAlert[]>('/drifts'),
  detectDrifts: () => request<DriftAlert[]>('/drifts/detect', { method: 'POST' }),
  simulateDrift: () => request<DriftAlert>('/drifts/simulate', { method: 'POST' }),
  remediateDrift: (id: string, opts?: { remediationNote?: string; externalVerified?: boolean }) =>
    request<DriftAlert>(`/drifts/${id}/remediate`, { method: 'POST', body: JSON.stringify(opts || {}) }),

  // Incidents
  listIncidents: () => request<IncidentRecord[]>('/incidents'),
  createIncident: (payload: {
    title: string;
    vector: string;
    severity: IncidentRecord['severity'];
    incidentKind: 'real' | 'drill';
    affectedPrincipals: number;
    dataExposed: string[];
  }) => request<IncidentRecord>('/incidents', { method: 'POST', body: JSON.stringify(payload) }),
  triggerDrill: () => request<IncidentRecord>('/incidents/drill', { method: 'POST' }),
  toggleIncidentCheck: (incidentId: string, checkId: string) =>
    request<IncidentRecord>(`/incidents/${incidentId}/checklist/${checkId}`, { method: 'PATCH' }),
  updateIncidentFiling: (
    incidentId: string,
    payload: {
      filingStatus: IncidentRecord['filingStatus'];
      certInFilingRef?: string;
      dpbiFilingRef?: string;
      externalVerified?: boolean;
    }
  ) => request<IncidentRecord>(`/incidents/${incidentId}/filing`, { method: 'POST', body: JSON.stringify(payload) }),
  getAnnexureDraft: (incidentId: string) =>
    request<{ incidentId: string; isSimulated: boolean; draft: string }>(`/incidents/${incidentId}/annexure-draft`),

  // Controls & Claim vs Proof
  listControls: () => request<RegulatoryControl[]>('/controls'),
  listClaimProof: () => request<ClaimProofControl[]>('/claim-proof'),
  upsertClaim: (controlId: string, organizationalClaim: string, claimStatus: ClaimStatus) =>
    request<ClaimProofControl>(`/claim-proof/${controlId}/claim`, {
      method: 'PUT',
      body: JSON.stringify({ organizationalClaim, claimStatus }),
    }),
  uploadEvidence: (controlId: string, file: File, organizationalClaim?: string, claimStatus?: ClaimStatus) => {
    const fd = new FormData();
    fd.append('file', file);
    if (organizationalClaim) fd.append('organizational_claim', organizationalClaim);
    if (claimStatus) fd.append('claim_status', claimStatus);
    return request<ClaimProofControl>(`/claim-proof/${controlId}/evidence`, { method: 'POST', body: fd });
  },
  getClaimHistory: (controlId: string) => request<ClaimProofHistoryEntry[]>(`/claim-proof/${controlId}/history`),
  verifyIntegrity: (evidenceId: string) =>
    request<{
      evidenceId: string;
      recordedSha256: string;
      computedSha256: string | null;
      integrityValid: boolean;
      integrityStatus: string;
      authenticityStatus: string;
      explanation: string;
      checkedAt: string;
    }>(`/claim-proof/evidence/${evidenceId}/verify-integrity`, { method: "POST" }),

  // Audit, Reports & Oracle
  listAuditLogs: (limit = 100) => request<AuditLogEntry[]>(`/audit?limit=${limit}`),
  getDossier: () => request<Record<string, unknown>>('/reports/dossier'),
  queryOracle: (query: string) =>
    request<{
      title: string;
      body: string;
      bullets: string[];
      actionLabel?: string;
      actionView?: string;
      generatedAt: string;
      disclaimer: string;
    }>('/oracle/query', { method: 'POST', body: JSON.stringify({ query }) }),

  exportDownloadUrl: (kind: 'json' | 'csv') => `${API_BASE}/reports/export/${kind}`,
};
