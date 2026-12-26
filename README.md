# TRINEX // ZERO

**DPDP Act 2023 & CERT-In 2022 Privacy Governance & Regulatory Risk Readiness Platform** (`TRK-05`)

An enterprise-grade, dark-mode privacy governance command platform designed for Indian organizations and public institutions to continuously map personal-data inventories, monitor vendor processor risk, detect configuration/process drift, run 6-hour CERT-In & 72-hour DPBI breach countdowns, and export structured compliance readiness dossiers.

---

## Core Architecture

1. **Executive Showcase Landing Page**
   - Live readiness dial, DEFCON threat indicator, modeled `₹ Cr` statutory penalty exposure counter, interactive 3-pillar overview, and statutory DPDP/CERT-In penalty matrix.
2. **Interactive Governance Console (10 Live Modules)**
   - **Command Overview (War Room)** — Composite DPDP/CERT-In readiness trajectory, exposure charts, clickable risk heatmap, and one-click priority fixes.
   - **PII Inventory & Live Scanner** — Searchable ROPA registry, new asset intake drawer, and client-side Indian PII scanner with real **Verhoeff Aadhaar checksum validation**, PAN, UPI, IFSC, Passport, Email, and mobile detection plus PETs auto-masking.
   - **Data Flow Lineage** — Animated SVG node-link graph highlighting encrypted, unencrypted, and cross-border flows with interactive node/edge remediation toggles.
   - **Consent & Rights (DPRM)** — Dark-pattern notice patching, multilingual DPDP Rule 3 notice preview (*English, Hindi, Tamil, Marathi, Bengali, Telugu*), and DSR/erasure SLA queue.
   - **Vendor Risk (TPRM)** — DPDP Sec 8(2) processor risk scoring, DPA execution, ≤ 6-hour breach SLA enforcement, ISO/SOC2 attestation, and offboarding controls.
   - **Drift Radar** — Continuous config/process/UI/log drift detection with live simulation, expandable CLI remediation playbooks, and one-click remediation.
   - **CERT-In & Incidents** — Live ticking **6-hour CERT-In** & **72-hour DPBI** SLA countdown clocks, NIC/NPL NTP sync status, containment checklist, drill trigger, and Annexure-I draft preview.
   - **Regulatory Matrix** — Dynamic clause-by-clause mapping across DPDP Act 2023 & CERT-In Directions 2022.
   - **TRINEX Oracle AI** — In-browser local reasoning co-pilot querying live application telemetry.
   - **Readiness Reports** — Dynamic dossier with 30/60/90-day roadmap, **JSON Audit Bundle**, **CSV Gap Register**, and **Print / Save PDF** stylesheet.

---

## Tech Stack

- **React 19 + TypeScript + Vite 8**
- **Tailwind CSS v4**
- **Framer Motion** (spring transitions, animated layout tabs, micro-interactions)
- **Recharts** (trajectory & statutory exposure visualizations)
- **Lucide React** (crisp iconography)

---

## Getting Started

```bash
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:5173/`.

### Scripts

- `npm run dev` — Start local development server
- `npm run build` — Type-check and build production bundle (`dist/`)
- `npm run preview` — Preview production build locally
- `npm run lint` — Run `oxlint` static analysis

---

> **Note:** All telemetry, data inventories, vendors, and PII scans run locally in the browser using simulated enterprise data (`BharatGrid Financial Corp`) with `localStorage` persistence. No external API keys are required.
