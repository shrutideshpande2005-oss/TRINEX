import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError, setAccessToken } from '../services/api';
import type {
  AuditLogEntry,
  AssessmentChanges,
  ClaimProofControl,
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
  ToastItem,
  UserProfile,
  VendorRecord,
} from '../types/governance';

const EMPTY_METRICS: ComputedMetrics = {
  hasData: false,
  overallScore: null,
  dpdpScore: null,
  certInScore: null,
  defconLevel: null,
  defconLabel: 'Not assessed',
  defconTone: 'neutral',
  evidenceCoverage: 0,
  assessmentChanges: {
    hasPreviousAssessment: false,
    currentScore: null,
    previousScore: null,
    scoreChange: null,
    latestAssessmentAt: null,
    previousAssessmentAt: null,
    newlyFailed: [],
    newlyFixed: [],
    newVendorRisks: [],
  } satisfies AssessmentChanges,
  penaltyExposureCr: 0,
  openDrifts: 0,
  criticalDrifts: 0,
  unencryptedAssets: 0,
  highRiskVendors: 0,
  pendingDsrs: 0,
  darkPatternsCount: 0,
  activeIncidents: 0,
  activeDrills: 0,
  totalPrincipals: 0,
  totalConsentTokens: 0,
  assetCount: 0,
  vendorCount: 0,
  consentCount: 0,
  ntpCompliantAssets: 0,
  logsCompliantAssets: 0,
  claimProofSummary: {
    verified: 0,
    contradicted: 0,
    partially_verified: 0,
    unverified: 0,
    not_applicable: 0,
  },
  lastAuditStamp: null,
  disclaimer:
    'Readiness scores are internal assessment metrics based on organization-entered telemetry and submitted evidence — not legal certification.',
};

interface GovernanceContextValue {
  // Auth
  authLoading: boolean;
  isAuthenticated: boolean;
  user: UserProfile | null;
  organization: OrganizationProfile | null;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { organizationName: string; fullName: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;

  // Data loading & errors
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;

  // Domain state (database-backed — ZERO localStorage business data)
  assets: DataAsset[];
  vendors: VendorRecord[];
  drifts: DriftAlert[];
  dsrs: DsrRequest[];
  consents: ConsentRecord[];
  incidents: IncidentRecord[];
  controls: RegulatoryControl[];
  claimProofControls: ClaimProofControl[];
  flowNodes: FlowNode[];
  flowEdges: FlowEdge[];
  history: SnapshotPoint[];
  scanHistory: PiiScanSummary[];
  auditLogs: AuditLogEntry[];
  metrics: ComputedMetrics;
  lastAuditStamp: string | null;

  // Toasts
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pushToast: (title: string, message: string, tone?: ToastItem['tone']) => void;

  // Mutations
  remediateDrift: (id: string, opts?: { remediationNote?: string; externalVerified?: boolean }) => Promise<void>;
  simulateDrift: () => Promise<void>;
  runDriftDetection: () => Promise<void>;
  runAssessmentNow: () => Promise<void>;
  addAsset: (asset: Omit<DataAsset, 'id' | 'lastScanned'>) => Promise<void>;
  toggleAssetProp: (id: string, prop: 'encrypted' | 'consentMapped' | 'ntpSynced' | 'logsInIndia180d') => Promise<void>;
  addVendor: (vendor: Omit<VendorRecord, 'id' | 'lastAudited' | 'riskScore'>) => Promise<void>;
  updateVendor: (id: string, patch: Partial<VendorRecord>, toastMsg?: string) => Promise<void>;
  addConsent: (consent: Omit<ConsentRecord, 'id' | 'lastUpdated'>) => Promise<void>;
  patchConsent: (id: string) => Promise<void>;
  addDsr: (payload: {
    principalMasked: string;
    name: string;
    type: DsrRequest['type'];
    channel: DsrRequest['channel'];
    slaHours?: number;
    systemsCount?: number;
    note?: string;
  }) => Promise<void>;
  advanceDsr: (id: string) => Promise<void>;
  resolveErasureDsr: (id: string, proofType: 'rescan' | 'deletion_record', file: File) => Promise<void>;
  addFlowNode: (node: Omit<FlowNode, 'id'>) => Promise<void>;
  addFlowEdge: (edge: { from: string; to: string; label: string; encrypted: boolean; consentVerified: boolean; crossBorder?: boolean }) => Promise<void>;
  toggleFlowEdge: (id: string, prop: 'encrypted' | 'consentVerified') => Promise<void>;
  toggleFlowNode: (id: string, prop: 'encrypted' | 'consentBound' | 'ntpSynced') => Promise<void>;
  toggleIncidentCheck: (incidentId: string, checkId: string) => Promise<void>;
  triggerIncidentDrill: () => Promise<void>;
  createRealIncident: (payload: {
    title: string;
    vector: string;
    severity: IncidentRecord['severity'];
    affectedPrincipals: number;
    dataExposed: string[];
  }) => Promise<void>;
  updateIncidentFiling: (
    incidentId: string,
    payload: {
      filingStatus: IncidentRecord['filingStatus'];
      certInFilingRef?: string;
      dpbiFilingRef?: string;
      externalVerified?: boolean;
    }
  ) => Promise<void>;
  saveControlClaim: (controlId: string, claim: string, status: ClaimStatus) => Promise<ClaimProofControl>;
  uploadControlEvidence: (
    controlId: string,
    file: File,
    claim?: string,
    claimStatus?: ClaimStatus
  ) => Promise<ClaimProofControl>;
  vendorRiskScore: (v: VendorRecord) => number;
}

const GovernanceContext = createContext<GovernanceContextValue | null>(null);

export const GovernanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [organization, setOrganization] = useState<OrganizationProfile | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [assets, setAssets] = useState<DataAsset[]>([]);
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [drifts, setDrifts] = useState<DriftAlert[]>([]);
  const [dsrs, setDsrs] = useState<DsrRequest[]>([]);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [controls, setControls] = useState<RegulatoryControl[]>([]);
  const [claimProofControls, setClaimProofControls] = useState<ClaimProofControl[]>([]);
  const [flowNodes, setFlowNodes] = useState<FlowNode[]>([]);
  const [flowEdges, setFlowEdges] = useState<FlowEdge[]>([]);
  const [history, setHistory] = useState<SnapshotPoint[]>([]);
  const [scanHistory, setScanHistory] = useState<PiiScanSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [metrics, setMetrics] = useState<ComputedMetrics>(EMPTY_METRICS);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((title: string, message: string, tone: ToastItem['tone'] = 'neutral') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const clearDomainState = useCallback(() => {
    setAssets([]);
    setVendors([]);
    setDrifts([]);
    setDsrs([]);
    setConsents([]);
    setIncidents([]);
    setControls([]);
    setClaimProofControls([]);
    setFlowNodes([]);
    setFlowEdges([]);
    setHistory([]);
    setScanHistory([]);
    setAuditLogs([]);
    setMetrics(EMPTY_METRICS);
    setError(null);
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        summaryRes,
        histRes,
        assetsRes,
        vendorsRes,
        driftsRes,
        dsrsRes,
        consentsRes,
        incidentsRes,
        lineageRes,
        controlsRes,
        cpRes,
        scanHistRes,
        auditRes,
      ] = await Promise.all([
        api.getSummary(),
        api.getHistory(),
        api.listAssets(),
        api.listVendors(),
        api.listDrifts(),
        api.listDsrs(),
        api.listConsents(),
        api.listIncidents(),
        api.getLineage(),
        api.listControls(),
        api.listClaimProof(),
        api.scanHistory(),
        api.listAuditLogs(100),
      ]);

      setMetrics(summaryRes.data);
      setHistory(histRes.data);
      setAssets(assetsRes.data);
      setVendors(vendorsRes.data);
      setDrifts(driftsRes.data);
      setDsrs(dsrsRes.data);
      setConsents(consentsRes.data);
      setIncidents(incidentsRes.data);
      setFlowNodes(lineageRes.data.nodes);
      setFlowEdges(lineageRes.data.edges);
      setControls(controlsRes.data);
      setClaimProofControls(cpRes.data);
      setScanHistory(scanHistRes.data);
      setAuditLogs(auditRes.data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setOrganization(null);
        setAccessToken(null);
        clearDomainState();
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load governance data from backend API.');
      }
    } finally {
      setLoading(false);
    }
  }, [clearDomainState]);

  // Restore HttpOnly cookie session on initial load
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.me();
        if (!active) return;
        setUser(res.data.user);
        setOrganization(res.data.organization);
        await refreshAll();
      } catch {
        if (!active) return;
        setUser(null);
        setOrganization(null);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshAll]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.login({ email, password });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      setOrganization(res.data.organization);
      await refreshAll();
      pushToast('Signed In', `Connected to ${res.data.organization.name}`, 'emerald');
    },
    [refreshAll, pushToast]
  );

  const register = useCallback(
    async (payload: { organizationName: string; fullName: string; email: string; password: string }) => {
      const res = await api.register(payload);
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      setOrganization(res.data.organization);
      await refreshAll();
      pushToast('Workspace Ready', `${res.data.organization.name} initialized with clean state`, 'emerald');
    },
    [refreshAll, pushToast]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
    setOrganization(null);
    clearDomainState();
    pushToast('Signed Out', 'Session terminated.', 'neutral');
  }, [clearDomainState, pushToast]);

  const runAction = useCallback(
    async <T,>(fn: () => Promise<T>, onErrorTitle = 'Action Failed'): Promise<T | undefined> => {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected API error.';
        pushToast(onErrorTitle, msg, 'crimson');
        throw err;
      }
    },
    [pushToast]
  );

  const remediateDrift = useCallback(
    async (id: string, opts?: { remediationNote?: string; externalVerified?: boolean }) => {
      const res = await runAction(() => api.remediateDrift(id, opts), 'Remediation Failed');
      if (res) {
        await refreshAll();
        pushToast('Remediation Recorded', res.message || `${id} updated.`, res.data.isSimulated ? 'amber' : 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const simulateDrift = useCallback(async () => {
    const res = await runAction(() => api.simulateDrift(), 'Simulation Failed');
    if (res) {
      await refreshAll();
      pushToast('Simulated Drill Created', res.data.title, 'amber');
    }
  }, [refreshAll, pushToast, runAction]);

  const runDriftDetection = useCallback(async () => {
    const res = await runAction(() => api.detectDrifts(), 'Detection Failed');
    if (res) {
      await refreshAll();
      pushToast('Drift Detection Complete', res.message || 'Scan completed.', 'emerald');
    }
  }, [refreshAll, pushToast, runAction]);

  const runAssessmentNow = useCallback(async () => {
    const res = await runAction(() => api.evaluate(), 'Assessment Failed');
    if (res) {
      await refreshAll();
      pushToast('Assessment Complete', res.message || 'A new readiness snapshot was recorded.', 'emerald');
    }
  }, [refreshAll, pushToast, runAction]);

  const addAsset = useCallback(
    async (asset: Omit<DataAsset, 'id' | 'lastScanned'>) => {
      const res = await runAction(() => api.createAsset(asset), 'Asset Intake Failed');
      if (res) {
        await refreshAll();
        pushToast('Asset Registered', res.message || `${asset.name} saved to database.`, asset.encrypted ? 'emerald' : 'amber');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const toggleAssetProp = useCallback(
    async (id: string, prop: 'encrypted' | 'consentMapped' | 'ntpSynced' | 'logsInIndia180d') => {
      const current = assets.find((a) => a.id === id);
      if (!current) return;
      const res = await runAction(() => api.updateAsset(id, { [prop]: !current[prop] }), 'Asset Update Failed');
      if (res) {
        await refreshAll();
        pushToast('Control Flag Updated', `${prop} updated on ${current.name}`, 'neutral');
      }
    },
    [assets, refreshAll, pushToast, runAction]
  );

  const addVendor = useCallback(
    async (vendor: Omit<VendorRecord, 'id' | 'lastAudited' | 'riskScore'>) => {
      const res = await runAction(() => api.createVendor(vendor), 'Vendor Intake Failed');
      if (res) {
        await refreshAll();
        pushToast('Processor Added', `${vendor.name} added to TPRM register.`, 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const updateVendor = useCallback(
    async (id: string, patch: Partial<VendorRecord>, toastMsg?: string) => {
      const res = await runAction(() => api.updateVendor(id, patch), 'Vendor Update Failed');
      if (res) {
        await refreshAll();
        pushToast('Vendor Posture Updated', toastMsg || 'Risk score recalculated server-side.', 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const addConsent = useCallback(
    async (consent: Omit<ConsentRecord, 'id' | 'lastUpdated'>) => {
      const res = await runAction(() => api.createConsent(consent), 'Consent Creation Failed');
      if (res) {
        await refreshAll();
        pushToast('Consent Purpose Added', consent.purpose, 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const patchConsent = useCallback(
    async (id: string) => {
      const res = await runAction(() => api.patchConsentNotice(id), 'Patch Failed');
      if (res) {
        await refreshAll();
        pushToast('Notice Flag Updated', res.message || 'Internal notice status updated.', 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const addDsr = useCallback(
    async (payload: {
      principalMasked: string;
      name: string;
      type: DsrRequest['type'];
      channel: DsrRequest['channel'];
      slaHours?: number;
      systemsCount?: number;
      note?: string;
    }) => {
      const res = await runAction(() => api.createDsr(payload), 'DSR Intake Failed');
      if (res) {
        await refreshAll();
        pushToast('DSR Ticket Logged', `${res.data.id} queued`, 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const advanceDsr = useCallback(
    async (id: string) => {
      const res = await runAction(() => api.advanceDsr(id), 'DSR Update Failed');
      if (res) {
        await refreshAll();
        pushToast('DSR Workflow Advanced', res.message || id, 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const resolveErasureDsr = useCallback(
    async (id: string, proofType: 'rescan' | 'deletion_record', file: File) => {
      const res = await runAction(
        () => api.resolveErasureDsr(id, proofType, file),
        'Erasure Resolution Failed'
      );
      if (res) {
        await refreshAll();
        pushToast('Erasure Request Resolved', 'Self-submitted evidence recorded for review.', 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const addFlowNode = useCallback(
    async (node: Omit<FlowNode, 'id'>) => {
      const res = await runAction(() => api.createNode(node), 'Node Creation Failed');
      if (res) {
        await refreshAll();
        pushToast('Lineage Node Added', node.label, 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const addFlowEdge = useCallback(
    async (edge: { from: string; to: string; label: string; encrypted: boolean; consentVerified: boolean; crossBorder?: boolean }) => {
      const res = await runAction(() => api.createEdge(edge), 'Edge Creation Failed');
      if (res) {
        await refreshAll();
        pushToast('Data Flow Added', edge.label, 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const toggleFlowEdge = useCallback(
    async (id: string, prop: 'encrypted' | 'consentVerified') => {
      const cur = flowEdges.find((e) => e.id === id);
      if (!cur) return;
      const res = await runAction(() => api.updateEdge(id, { [prop]: !cur[prop] }), 'Edge Update Failed');
      if (res) {
        await refreshAll();
        pushToast('Data Flow Updated', `Edge ${id} ${prop} updated.`, 'neutral');
      }
    },
    [flowEdges, refreshAll, pushToast, runAction]
  );

  const toggleFlowNode = useCallback(
    async (id: string, prop: 'encrypted' | 'consentBound' | 'ntpSynced') => {
      const cur = flowNodes.find((n) => n.id === id);
      if (!cur) return;
      const res = await runAction(() => api.updateNode(id, { [prop]: !cur[prop] }), 'Node Update Failed');
      if (res) {
        await refreshAll();
        pushToast('Node Updated', `${cur.label} safeguard toggled.`, 'emerald');
      }
    },
    [flowNodes, refreshAll, pushToast, runAction]
  );

  const toggleIncidentCheck = useCallback(
    async (incidentId: string, checkId: string) => {
      await runAction(() => api.toggleIncidentCheck(incidentId, checkId), 'Checklist Update Failed');
      await refreshAll();
    },
    [refreshAll, runAction]
  );

  const triggerIncidentDrill = useCallback(async () => {
    const res = await runAction(() => api.triggerDrill(), 'Drill Launch Failed');
    if (res) {
      await refreshAll();
      pushToast('Simulated Drill Started', `${res.data.id} (tagged SIMULATED)`, 'amber');
    }
  }, [refreshAll, pushToast, runAction]);

  const createRealIncident = useCallback(
    async (payload: {
      title: string;
      vector: string;
      severity: IncidentRecord['severity'];
      affectedPrincipals: number;
      dataExposed: string[];
    }) => {
      const res = await runAction(() => api.createIncident({ ...payload, incidentKind: 'real' }), 'Incident Log Failed');
      if (res) {
        await refreshAll();
        pushToast('Real Incident Logged', `${res.data.id} started with 6h / 72h tracking clocks`, 'crimson');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const updateIncidentFiling = useCallback(
    async (
      incidentId: string,
      payload: {
        filingStatus: IncidentRecord['filingStatus'];
        certInFilingRef?: string;
        dpbiFilingRef?: string;
        externalVerified?: boolean;
      }
    ) => {
      const res = await runAction(() => api.updateIncidentFiling(incidentId, payload), 'Filing Update Failed');
      if (res) {
        await refreshAll();
        pushToast('Filing Tracking Updated', res.message || 'Status updated.', 'emerald');
      }
    },
    [refreshAll, pushToast, runAction]
  );

  const saveControlClaim = useCallback(
    async (controlId: string, claim: string, status: ClaimStatus) => {
      const res = await runAction(() => api.upsertClaim(controlId, claim, status), 'Claim Save Failed');
      if (!res) throw new Error('Claim save failed');
      await refreshAll();
      pushToast('Claim Saved', `${controlId} organizational claim updated.`, 'emerald');
      return res.data;
    },
    [refreshAll, pushToast, runAction]
  );

  const uploadControlEvidence = useCallback(
    async (controlId: string, file: File, claim?: string, claimStatus?: ClaimStatus) => {
      const res = await runAction(
        () => api.uploadEvidence(controlId, file, claim, claimStatus),
        'Evidence Upload Failed'
      );
      if (!res) throw new Error('Evidence upload failed');
      await refreshAll();
      const tone =
        res.data.verificationStatus === 'contradicted'
          ? 'crimson'
          : res.data.verificationStatus === 'verified'
          ? 'emerald'
          : 'amber';
      pushToast('Claim vs Proof Updated', res.message || `${controlId} validated.`, tone);
      return res.data;
    },
    [refreshAll, pushToast, runAction]
  );

  const vendorRiskScore = useCallback((v: VendorRecord) => v.riskScore, []);

  const value: GovernanceContextValue = {
    authLoading,
    isAuthenticated: Boolean(user),
    user,
    organization,
    login,
    register,
    logout,
    loading,
    error,
    refreshAll,
    assets,
    vendors,
    drifts,
    dsrs,
    consents,
    incidents,
    controls,
    claimProofControls,
    flowNodes,
    flowEdges,
    history,
    scanHistory,
    auditLogs,
    metrics,
    lastAuditStamp: metrics.lastAuditStamp,
    toasts,
    dismissToast,
    pushToast,
    remediateDrift,
    simulateDrift,
    runDriftDetection,
    runAssessmentNow,
    addAsset,
    toggleAssetProp,
    addVendor,
    updateVendor,
    addConsent,
    patchConsent,
    addDsr,
    advanceDsr,
    resolveErasureDsr,
    addFlowNode,
    addFlowEdge,
    toggleFlowEdge,
    toggleFlowNode,
    toggleIncidentCheck,
    triggerIncidentDrill,
    createRealIncident,
    updateIncidentFiling,
    saveControlClaim,
    uploadControlEvidence,
    vendorRiskScore,
  };

  return <GovernanceContext.Provider value={value}>{children}</GovernanceContext.Provider>;
};

export function useGovernance() {
  const ctx = useContext(GovernanceContext);
  if (!ctx) throw new Error('useGovernance must be used inside GovernanceProvider');
  return ctx;
}
