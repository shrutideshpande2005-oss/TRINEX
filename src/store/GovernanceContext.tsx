import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_ASSETS,
  INITIAL_CONSENTS,
  INITIAL_DRIFTS,
  INITIAL_DSR,
  INITIAL_FLOW_EDGES,
  INITIAL_FLOW_NODES,
  INITIAL_INCIDENTS,
  INITIAL_VENDORS,
  SIMULATED_DRIFT_TEMPLATES,
} from '../data/initialData';
import type {
  ConsentRecord,
  DataAsset,
  DriftAlert,
  DsrRequest,
  FlowEdge,
  FlowNode,
  IncidentRecord,
  ToastItem,
  VendorRecord,
} from '../types/governance';

interface GovernanceState {
  assets: DataAsset[];
  vendors: VendorRecord[];
  drifts: DriftAlert[];
  dsrs: DsrRequest[];
  consents: ConsentRecord[];
  incidents: IncidentRecord[];
  flowNodes: FlowNode[];
  flowEdges: FlowEdge[];
  lastAuditStamp: string;
}

export interface ComputedMetrics {
  overallScore: number;
  dpdpScore: number;
  certInScore: number;
  defconLevel: 1 | 2 | 3 | 4 | 5;
  defconLabel: string;
  defconTone: 'crimson' | 'amber' | 'emerald';
  penaltyExposureCr: number;
  openDrifts: number;
  criticalDrifts: number;
  unencryptedAssets: number;
  highRiskVendors: number;
  pendingDsrs: number;
  darkPatternsCount: number;
  activeIncidents: number;
  totalPrincipals: number;
}

interface GovernanceContextValue extends GovernanceState {
  metrics: ComputedMetrics;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pushToast: (title: string, message: string, tone?: ToastItem['tone']) => void;
  remediateDrift: (id: string) => void;
  simulateDrift: () => void;
  addAsset: (asset: Omit<DataAsset, 'id' | 'lastScanned'>) => void;
  toggleAssetProp: (id: string, prop: 'encrypted' | 'consentMapped' | 'ntpSynced' | 'logsInIndia180d') => void;
  updateVendor: (id: string, patch: Partial<VendorRecord>, toastMsg?: string) => void;
  advanceDsr: (id: string) => void;
  patchConsent: (id: string) => void;
  toggleFlowEdge: (id: string, prop: 'encrypted' | 'consentVerified') => void;
  toggleFlowNode: (id: string, prop: 'encrypted' | 'consentBound' | 'ntpSynced') => void;
  toggleIncidentCheck: (incidentId: string, checkId: string) => void;
  triggerIncidentDrill: () => void;
  markIncidentReported: (incidentId: string) => void;
  resetDemoState: () => void;
  vendorRiskScore: (v: VendorRecord) => number;
}

const STORAGE_KEY = 'trinex_zero_governance_v1';

const DEFAULT_STATE: GovernanceState = {
  assets: INITIAL_ASSETS,
  vendors: INITIAL_VENDORS,
  drifts: INITIAL_DRIFTS,
  dsrs: INITIAL_DSR,
  consents: INITIAL_CONSENTS,
  incidents: INITIAL_INCIDENTS,
  flowNodes: INITIAL_FLOW_NODES,
  flowEdges: INITIAL_FLOW_EDGES,
  lastAuditStamp: new Date().toISOString(),
};

function computeVendorRisk(v: VendorRecord): number {
  let risk = 10;
  if (!v.dpaSigned) risk += 32;
  if (!v.residencyCompliant) risk += 22;
  if (v.breachSlaHours > 6) risk += v.breachSlaHours >= 24 ? 18 : 10;
  if (v.certStatus === 'Expired') risk += 22;
  else if (v.certStatus === 'Self-Attested') risk += 12;
  else if (v.certStatus === 'SOC2 Type II') risk += 4;
  if (v.subProcessorCount >= 5) risk += 6;
  if (v.offboardingFlagged) risk = Math.max(risk - 15, 12);
  return Math.min(99, risk);
}

const GovernanceContext = createContext<GovernanceContextValue | null>(null);

export const GovernanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<GovernanceState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as GovernanceState;
        if (parsed && Array.isArray(parsed.assets) && Array.isArray(parsed.drifts)) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    return DEFAULT_STATE;
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [simIndex, setSimIndex] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, message: string, tone: ToastItem['tone'] = 'neutral') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const metrics = useMemo<ComputedMetrics>(() => {
    const openDriftsList = state.drifts.filter((d) => !d.resolved);
    const openDrifts = openDriftsList.length;
    const criticalDrifts = openDriftsList.filter((d) => d.severity === 'critical').length;
    const unencryptedAssets = state.assets.filter((a) => !a.encrypted).length;
    const unmappedAssets = state.assets.filter((a) => !a.consentMapped).length;
    const ntpUnsynced = state.assets.filter((a) => !a.ntpSynced).length;
    const logsGap = state.assets.filter((a) => !a.logsInIndia180d).length;
    const highRiskVendors = state.vendors.filter((v) => computeVendorRisk(v) >= 55 && !v.offboardingFlagged).length;
    const pendingDsrs = state.dsrs.filter((r) => r.status !== 'resolved').length;
    const darkPatternsCount = state.consents.filter((c) => c.darkPatternFlag).length;
    const activeIncidents = state.incidents.filter((i) => i.status === 'active').length;
    const unencryptedEdges = state.flowEdges.filter((e) => !e.encrypted || !e.consentVerified).length;

    const dpdpDrifts = openDriftsList.filter((d) => d.framework === 'DPDP 2023').length;
    const certDrifts = openDriftsList.filter((d) => d.framework === 'CERT-In 2022').length;

    let dpdpScore = 98;
    dpdpScore -= dpdpDrifts * 6;
    dpdpScore -= unencryptedAssets * 5;
    dpdpScore -= unmappedAssets * 3.5;
    dpdpScore -= highRiskVendors * 4.5;
    dpdpScore -= darkPatternsCount * 4.5;
    dpdpScore -= Math.max(0, pendingDsrs - 1) * 1.5;
    dpdpScore -= Math.min(6, unencryptedEdges) * 1;
    dpdpScore = Math.max(18, Math.min(99, Math.round(dpdpScore)));

    let certInScore = 99;
    certInScore -= certDrifts * 8;
    certInScore -= ntpUnsynced * 4.5;
    certInScore -= logsGap * 5.5;
    certInScore -= activeIncidents * 6;
    certInScore -= state.vendors.filter((v) => v.breachSlaHours > 6 && !v.offboardingFlagged).length * 3;
    certInScore = Math.max(20, Math.min(99, Math.round(certInScore)));

    const overallScore = Math.round(dpdpScore * 0.65 + certInScore * 0.35);

    let penaltyExposureCr = 0;
    penaltyExposureCr += openDriftsList.reduce((acc, d) => acc + d.penaltyExposureCr, 0);
    penaltyExposureCr += unencryptedAssets * 18;
    penaltyExposureCr += highRiskVendors * 22;
    penaltyExposureCr += darkPatternsCount * 15;
    // Cap neatly to a realistic multi-violation statutory ceiling display (max ₹650 Cr cumulative exposure across Schedule heads)
    penaltyExposureCr = Math.min(650, Math.round(penaltyExposureCr));

    let defconLevel: 1 | 2 | 3 | 4 | 5 = 4;
    let defconLabel = 'GUARDED';
    let defconTone: 'crimson' | 'amber' | 'emerald' = 'emerald';

    if (overallScore < 48 || activeIncidents > 1) {
      defconLevel = 1;
      defconLabel = 'CRITICAL BREACH';
      defconTone = 'crimson';
    } else if (overallScore < 64 || criticalDrifts >= 3) {
      defconLevel = 2;
      defconLabel = 'SEVERE EXPOSURE';
      defconTone = 'crimson';
    } else if (overallScore < 78 || openDrifts >= 3) {
      defconLevel = 3;
      defconLabel = 'ELEVATED DRIFT';
      defconTone = 'amber';
    } else if (overallScore < 90) {
      defconLevel = 4;
      defconLabel = 'HARDENED';
      defconTone = 'emerald';
    } else {
      defconLevel = 5;
      defconLabel = 'AUDIT LOCKED';
      defconTone = 'emerald';
    }

    const totalPrincipals = state.assets.reduce((acc, a) => acc + a.recordCount, 0);

    return {
      overallScore,
      dpdpScore,
      certInScore,
      defconLevel,
      defconLabel,
      defconTone,
      penaltyExposureCr,
      openDrifts,
      criticalDrifts,
      unencryptedAssets,
      highRiskVendors,
      pendingDsrs,
      darkPatternsCount,
      activeIncidents,
      totalPrincipals,
    };
  }, [state]);

  const remediateDrift = useCallback(
    (id: string) => {
      let target: DriftAlert | undefined;
      setState((prev) => {
        target = prev.drifts.find((d) => d.id === id);
        if (!target || target.resolved) return prev;
        const nextDrifts = prev.drifts.map((d) => (d.id === id ? { ...d, resolved: true } : d));
        const nextAssets = prev.assets.map((a) => {
          if (a.id !== target?.linkedAssetId) return a;
          return {
            ...a,
            encrypted: target.category === 'Configuration' || target.category === 'Shadow PII' ? true : a.encrypted,
            logsInIndia180d: target.category === 'Log Integrity' ? true : a.logsInIndia180d,
            retentionDays: target.category === 'Log Integrity' ? Math.max(a.retentionDays, 180) : a.retentionDays,
            ntpSynced: target.clause.includes('ii') ? true : a.ntpSynced,
            consentMapped: target.category === 'Process' || target.category === 'Shadow PII' ? true : a.consentMapped,
            lastScanned: 'just now',
          };
        });
        const nextConsents = prev.consents.map((c) =>
          target?.category === 'Consent / UI' && c.id === 'CNS-202'
            ? { ...c, darkPatternFlag: false, itemized: true, noticeVersion: 'v3.5 (Patched)', lastUpdated: 'just now' }
            : c
        );
        return {
          ...prev,
          drifts: nextDrifts,
          assets: nextAssets,
          consents: nextConsents,
          lastAuditStamp: new Date().toISOString(),
        };
      });
      if (target && !target.resolved) {
        pushToast(
          'Drift Remediated',
          `${target.id} neutralized · -₹${target.penaltyExposureCr} Cr modeled exposure`,
          'emerald'
        );
      }
    },
    [pushToast]
  );

  const simulateDrift = useCallback(() => {
    const tpl = SIMULATED_DRIFT_TEMPLATES[simIndex % SIMULATED_DRIFT_TEMPLATES.length];
    const newId = `DRF-${910 + simIndex}`;
    setSimIndex((i) => i + 1);
    setState((prev) => ({
      ...prev,
      drifts: [
        {
          ...tpl,
          id: newId,
          detectedAt: 'just now',
          resolved: false,
        },
        ...prev.drifts,
      ],
      lastAuditStamp: new Date().toISOString(),
    }));
    pushToast('New Drift Detected', `${newId}: ${tpl.title}`, 'crimson');
  }, [simIndex, pushToast]);

  const addAsset = useCallback(
    (asset: Omit<DataAsset, 'id' | 'lastScanned'>) => {
      const id = `AST-${String(state.assets.length + 1).padStart(3, '0')}`;
      setState((prev) => ({
        ...prev,
        assets: [{ ...asset, id, lastScanned: 'just now' }, ...prev.assets],
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('Asset Registered', `${asset.name} added to ROPA inventory`, asset.encrypted ? 'emerald' : 'amber');
    },
    [state.assets.length, pushToast]
  );

  const toggleAssetProp = useCallback(
    (id: string, prop: 'encrypted' | 'consentMapped' | 'ntpSynced' | 'logsInIndia180d') => {
      setState((prev) => ({
        ...prev,
        assets: prev.assets.map((a) =>
          a.id === id ? { ...a, [prop]: !a[prop], lastScanned: 'just now' } : a
        ),
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('Control Updated', `Toggled ${prop} on ${id}`, 'neutral');
    },
    [pushToast]
  );

  const updateVendor = useCallback(
    (id: string, patch: Partial<VendorRecord>, toastMsg?: string) => {
      setState((prev) => ({
        ...prev,
        vendors: prev.vendors.map((v) =>
          v.id === id ? { ...v, ...patch, lastAudited: 'just now' } : v
        ),
        lastAuditStamp: new Date().toISOString(),
      }));
      if (toastMsg) pushToast('Vendor Posture Updated', toastMsg, 'emerald');
    },
    [pushToast]
  );

  const advanceDsr = useCallback(
    (id: string) => {
      const order: DsrRequest['status'][] = ['pending', 'in_progress', 'cascading', 'resolved'];
      let nextLabel = '';
      setState((prev) => ({
        ...prev,
        dsrs: prev.dsrs.map((r) => {
          if (r.id !== id) return r;
          const idx = order.indexOf(r.status);
          const next = order[Math.min(order.length - 1, idx + 1)];
          nextLabel = next;
          return { ...r, status: next };
        }),
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('DSR Workflow Advanced', `${id} moved to ${nextLabel.replace('_', ' ').toUpperCase()}`, 'emerald');
    },
    [pushToast]
  );

  const patchConsent = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        consents: prev.consents.map((c) =>
          c.id === id
            ? {
                ...c,
                darkPatternFlag: false,
                itemized: true,
                noticeVersion: 'v3.5 (DPDP Rule 3 Verified)',
                lastUpdated: 'just now',
              }
            : c
        ),
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('Notice Hardened', `${id} dark pattern cleared & itemized`, 'emerald');
    },
    [pushToast]
  );

  const toggleFlowEdge = useCallback(
    (id: string, prop: 'encrypted' | 'consentVerified') => {
      setState((prev) => ({
        ...prev,
        flowEdges: prev.flowEdges.map((e) => {
          if (e.id !== id) return e;
          const updated = { ...e, [prop]: !e[prop] };
          updated.driftFlag = !(updated.encrypted && updated.consentVerified);
          return updated;
        }),
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('Data Flow Updated', `Edge ${id} ${prop} state recalculated`, 'neutral');
    },
    [pushToast]
  );

  const toggleFlowNode = useCallback(
    (id: string, prop: 'encrypted' | 'consentBound' | 'ntpSynced') => {
      setState((prev) => ({
        ...prev,
        flowNodes: prev.flowNodes.map((n) => (n.id === id ? { ...n, [prop]: !n[prop] } : n)),
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('Node Control Updated', `System node ${id} safeguard toggled`, 'emerald');
    },
    [pushToast]
  );

  const toggleIncidentCheck = useCallback((incidentId: string, checkId: string) => {
    setState((prev) => ({
      ...prev,
      incidents: prev.incidents.map((inc) =>
        inc.id !== incidentId
          ? inc
          : {
              ...inc,
              checklist: inc.checklist.map((c) => (c.id === checkId ? { ...c, done: !c.done } : c)),
            }
      ),
    }));
  }, []);

  const triggerIncidentDrill = useCallback(() => {
    const newId = `INC-DRILL-${Math.floor(100 + Math.random() * 899)}`;
    const drill: IncidentRecord = {
      id: newId,
      title: 'Simulated Ransomware Lateral Movement Drill',
      vector: 'Tabletop Exercise · Compromised VPN Endpoint',
      severity: 'critical',
      detectedAtMs: Date.now() - 1000 * 60 * 6,
      certInWindowHours: 6,
      dpbWindowHours: 72,
      affectedPrincipals: 15400,
      dataExposed: ['Email', 'Mobile', 'Session Tokens'],
      status: 'active',
      checklist: [
        { id: 'd1', label: 'Isolate affected VPN subnet & kill active tokens', done: false },
        { id: 'd2', label: 'Verify NIC/NPL clock integrity on SIEM ingress', done: false },
        { id: 'd3', label: 'Dispatch CERT-In 6-hour initial Annexure-I filing', done: false },
        { id: 'd4', label: 'Brief DPO & legal counsel for DPBI 72-hour notice', done: false },
      ],
    };
    setState((prev) => ({
      ...prev,
      incidents: [drill, ...prev.incidents],
      lastAuditStamp: new Date().toISOString(),
    }));
    pushToast('Incident Drill Initiated', `${newId} launched with live 6h / 72h SLA clocks`, 'crimson');
  }, [pushToast]);

  const markIncidentReported = useCallback(
    (incidentId: string) => {
      setState((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) =>
          inc.id === incidentId
            ? {
                ...inc,
                status: 'reported',
                checklist: inc.checklist.map((c) => ({ ...c, done: true })),
              }
            : inc
        ),
        lastAuditStamp: new Date().toISOString(),
      }));
      pushToast('CERT-In & DPBI Filing Logged', `${incidentId} marked REPORTED with audit hash`, 'emerald');
    },
    [pushToast]
  );

  const resetDemoState = useCallback(() => {
    setState({ ...DEFAULT_STATE, lastAuditStamp: new Date().toISOString() });
    localStorage.removeItem(STORAGE_KEY);
    pushToast('Simulation Reset', 'All telemetry restored to baseline snapshot', 'neutral');
  }, [pushToast]);

  const value: GovernanceContextValue = {
    ...state,
    metrics,
    toasts,
    dismissToast,
    pushToast,
    remediateDrift,
    simulateDrift,
    addAsset,
    toggleAssetProp,
    updateVendor,
    advanceDsr,
    patchConsent,
    toggleFlowEdge,
    toggleFlowNode,
    toggleIncidentCheck,
    triggerIncidentDrill,
    markIncidentReported,
    resetDemoState,
    vendorRiskScore: computeVendorRisk,
  };

  return <GovernanceContext.Provider value={value}>{children}</GovernanceContext.Provider>;
};

export function useGovernance() {
  const ctx = useContext(GovernanceContext);
  if (!ctx) throw new Error('useGovernance must be used inside GovernanceProvider');
  return ctx;
}
