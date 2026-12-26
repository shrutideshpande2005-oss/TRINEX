from __future__ import annotations

from typing import Dict, List
from sqlalchemy.orm import Session

from app.db.models import RegulatoryControl

# Statutory DPDP Act 2023 & CERT-In Directions 2022 reference catalog.
# These are public statutory obligations — NOT fictional organizational data.
STATUTORY_CONTROLS: List[Dict] = [
    {
        "id": "DPDP-S5",
        "framework": "DPDP 2023",
        "clause": "Section 5 / Rule 3",
        "title": "Itemized Multilingual Notice",
        "requirement": (
            "Provide clear, standalone notice specifying personal data categories, purposes, rights "
            "& grievance mechanism in English + Eighth Schedule languages."
        ),
        "max_penalty_label": "₹50 Cr",
        "max_penalty_cr": 50.0,
        "category": "Consent & Transparency",
        "remediation_guide": "Deploy versioned multilingual notice templates across web, mobile, and offline journeys.",
        "weight": 10,
        "evidence_profile": "consent",
        "expected_evidence_hint": "JSON/CSV notice config with itemized (bool), languages (list), notice_version, dark_pattern_flag (bool).",
    },
    {
        "id": "DPDP-S6",
        "framework": "DPDP 2023",
        "clause": "Section 6",
        "title": "Free, Specific & Affirmative Consent",
        "requirement": (
            "Consent must be unambiguous, unbundled, free of dark patterns, and withdrawable as easily "
            "as it was granted."
        ),
        "max_penalty_label": "₹50 Cr",
        "max_penalty_cr": 50.0,
        "category": "Consent & Transparency",
        "remediation_guide": "Eliminate pre-checked boxes, tie every API flow to a live consent token, and broadcast withdrawals in real time.",
        "weight": 12,
        "evidence_profile": "consent",
        "expected_evidence_hint": "JSON/CSV UI audit report containing default_checked, pre_selected, bundled, dark_pattern_flag, itemized, withdrawal_enabled.",
    },
    {
        "id": "DPDP-S7",
        "framework": "DPDP 2023",
        "clause": "Section 7",
        "title": "Certain Legitimate Uses Governance",
        "requirement": (
            "Document statutory basis for non-consent processing such as employment records and state/legal mandates."
        ),
        "max_penalty_label": "₹50 Cr",
        "max_penalty_cr": 50.0,
        "category": "Governance",
        "remediation_guide": "Maintain defensible ROPA entries tagging Section 7 exemptions separately from consent-led datasets.",
        "weight": 6,
        "evidence_profile": "governance",
        "expected_evidence_hint": "JSON/CSV ROPA export containing lawful_basis, section_7_documented, purpose, owner.",
    },
    {
        "id": "DPDP-S8-2",
        "framework": "DPDP 2023",
        "clause": "Section 8(2)",
        "title": "Data Processor Accountability (TPRM)",
        "requirement": (
            "Engage external processors only under valid DPAs with strict breach reporting, sub-processor & erasure flow-down obligations."
        ),
        "max_penalty_label": "₹250 Cr",
        "max_penalty_cr": 250.0,
        "category": "Vendor Risk",
        "remediation_guide": "Remediate unsigned DPAs, enforce ≤ 6h processor breach SLAs, and run quarterly security attestations.",
        "weight": 12,
        "evidence_profile": "vendor",
        "expected_evidence_hint": "CSV/JSON vendor register with columns/keys: vendor, dpa_signed (bool), breach_sla_hours (int), cert_status, residency_compliant.",
    },
    {
        "id": "DPDP-S8-5",
        "framework": "DPDP 2023",
        "clause": "Section 8(5)",
        "title": "Reasonable Security Safeguards",
        "requirement": (
            "Implement encryption, tokenization, access controls, masking, and backup resilience to prevent personal data breaches."
        ),
        "max_penalty_label": "₹250 Cr",
        "max_penalty_cr": 250.0,
        "category": "Security Posture",
        "remediation_guide": "Enforce KMS encryption at rest, TLS 1.3 in transit, zero shadow PII stores, and automated drift remediation.",
        "weight": 16,
        "evidence_profile": "encryption",
        "expected_evidence_hint": "JSON/YAML/INI security config with encrypted/sse_enabled, sse_algorithm, kms_key_id, tls_version, public_access_blocked.",
    },
    {
        "id": "DPDP-S8-6",
        "framework": "DPDP 2023",
        "clause": "Section 8(6)",
        "title": "Breach Intimation (DPBI & Principals)",
        "requirement": (
            "Readiness for Rule 7: notify affected individuals and the Board without delay; provide the Board detailed follow-up within 72 hours, subject to an approved extension."
        ),
        "max_penalty_label": "₹200 Cr",
        "max_penalty_cr": 200.0,
        "category": "Incident Response",
        "remediation_guide": "Prepare immediate initial notices and a detailed Board follow-up dossier; confirm commencement and applicability before use.",
        "weight": 10,
        "evidence_profile": "incident",
        "expected_evidence_hint": "JSON/CSV incident playbook or drill report with dpb_window_hours (<=72), notification_template_ready, filing_ref, verified.",
    },
    {
        "id": "DPDP-S8-7",
        "framework": "DPDP 2023",
        "clause": "Section 8(7)",
        "title": "Purpose-Bound Retention & Erasure",
        "requirement": (
            "Erase personal data once consent is withdrawn or the specified purpose is no longer served, unless legally required."
        ),
        "max_penalty_label": "₹50 Cr",
        "max_penalty_cr": 50.0,
        "category": "Data Lifecycle",
        "remediation_guide": "Automate TTL purge jobs aligned with ROPA retention policies and cascade deletions to downstream processors.",
        "weight": 8,
        "evidence_profile": "retention",
        "expected_evidence_hint": "JSON/CSV retention policy with retention_days, required_retention_days, auto_purge_enabled.",
    },
    {
        "id": "DPDP-S9",
        "framework": "DPDP 2023",
        "clause": "Section 9",
        "title": "Children’s Data & Parental Consent",
        "requirement": (
            "Obtain verifiable parental consent before processing data of individuals under 18; no tracking or targeted advertising."
        ),
        "max_penalty_label": "₹200 Cr",
        "max_penalty_cr": 200.0,
        "category": "Special Protection",
        "remediation_guide": "Gate minor cohorts with verifiable parental consent tokens and disable third-party behavioral SDKs.",
        "weight": 10,
        "evidence_profile": "children",
        "expected_evidence_hint": "JSON/YAML SDK config with parental_consent_enabled, tracking_disabled, targeted_ads_disabled, age_gate_enabled.",
    },
    {
        "id": "DPDP-S10",
        "framework": "DPDP 2023",
        "clause": "Section 10",
        "title": "SDF DPO, DPIA & Independent Audit",
        "requirement": (
            "Significant Data Fiduciaries must appoint an India-based DPO, independent data auditor, and perform periodic DPIAs."
        ),
        "max_penalty_label": "₹150 Cr",
        "max_penalty_cr": 150.0,
        "category": "Governance",
        "remediation_guide": "Complete structured DPIAs for high-risk systems and lock down unmapped shadow data lakes.",
        "weight": 8,
        "evidence_profile": "governance",
        "expected_evidence_hint": "JSON/CSV SDF governance file with dpo_appointed, dpo_in_india, dpia_completed, auditor_appointed.",
    },
    {
        "id": "DPDP-S11",
        "framework": "DPDP 2023",
        "clause": "Sections 11–14",
        "title": "Data Principal Rights & Grievance SLA",
        "requirement": (
            "Enable frictionless access, correction, erasure, nomination, and grievance redressal within statutory timeframes."
        ),
        "max_penalty_label": "₹50 Cr",
        "max_penalty_cr": 50.0,
        "category": "Rights Management",
        "remediation_guide": "Automate DSR intake, SLA timers, vendor cascades, and auditable closure receipts.",
        "weight": 8,
        "evidence_profile": "dsr",
        "expected_evidence_hint": "CSV/JSON DSR log with columns/keys: request_id, type, status, sla_hours_remaining or sla_breached.",
    },
    {
        "id": "CERT-6H",
        "framework": "CERT-In 2022",
        "clause": "Directions 2022 (ii)",
        "title": "6-Hour Cyber Incident Reporting",
        "requirement": (
            "Report specified cyber incidents (data leaks, unauthorized access, ransomware) to CERT-In within 6 hours of noticing."
        ),
        "max_penalty_label": "Sec 70B(7) Jail / Fine",
        "max_penalty_cr": 0.0,
        "category": "Incident Response",
        "remediation_guide": "Run live 6-hour war-room clocks and verified Annexure-I submission workflows.",
        "weight": 10,
        "evidence_profile": "incident",
        "expected_evidence_hint": "JSON/CSV incident readiness report with cert_in_window_hours (<=6), reporting_hours, filing_ref.",
    },
    {
        "id": "CERT-NTP",
        "framework": "CERT-In 2022",
        "clause": "Directions 2022 (i)",
        "title": "NIC / NPL NTP Clock Synchronization",
        "requirement": (
            "Synchronize ICT clocks to NIC/NPL sources or traceable sources; multinational infrastructure may use an accurate and standard source that does not deviate from NIC/NPL."
        ),
        "max_penalty_label": "Sec 70B(7) Liability",
        "max_penalty_cr": 0.0,
        "category": "Telemetry & Forensics",
        "remediation_guide": "Continuously detect NTP skew > 100ms and enforce chrony sync against samay1.nic.in or time.nplindia.org.",
        "weight": 8,
        "evidence_profile": "ntp",
        "expected_evidence_hint": "JSON/INI/YAML chrony/NTP config containing ntp_servers, synced (bool), offset_ms (number).",
    },
    {
        "id": "CERT-180D",
        "framework": "CERT-In 2022",
        "clause": "Directions 2022 (iv)",
        "title": "180-Day ICT Log Retention in India",
        "requirement": (
            "Enable and securely maintain rolling 180-day logs of all ICT systems strictly within Indian jurisdiction."
        ),
        "max_penalty_label": "Sec 70B(7) Liability",
        "max_penalty_cr": 0.0,
        "category": "Telemetry & Forensics",
        "remediation_guide": "Enforce WORM/immutable 180-day log retention policies locked to Indian regions (ap-south-1 / ap-south-2).",
        "weight": 10,
        "evidence_profile": "logging",
        "expected_evidence_hint": "JSON/YAML/CSV log lifecycle config with retention_days (>=180), region (ap-south-1/2 or India), immutable (bool).",
    },
    {
        "id": "CERT-POC",
        "framework": "CERT-In 2022",
        "clause": "Directions 2022 (iii)",
        "title": "Designated CERT-In Point of Contact",
        "requirement": (
            "Designate and notify a dedicated Point of Contact (PoC) to CERT-In using prescribed Annexure-II format."
        ),
        "max_penalty_label": "Sec 70B(7) Liability",
        "max_penalty_cr": 0.0,
        "category": "Governance",
        "remediation_guide": "Keep CISO / DPO escalation contacts updated and verified quarterly.",
        "weight": 4,
        "evidence_profile": "governance",
        "expected_evidence_hint": "JSON/CSV Annexure-II PoC record with poc_name, poc_email, annexure_ii_submitted.",
    },
]


def seed_regulatory_catalog(db: Session) -> int:
    """Idempotently seed the public statutory DPDP 2023 & CERT-In 2022 control catalog."""
    inserted = 0
    for item in STATUTORY_CONTROLS:
        existing = db.get(RegulatoryControl, item["id"])
        if existing is None:
            db.add(RegulatoryControl(**item))
            inserted += 1
        else:
            for k, v in item.items():
                setattr(existing, k, v)
    db.commit()
    return inserted


def get_multilingual_notice_templates(organization_name: str) -> Dict[str, Dict[str, str]]:
    """Return DPDP Rule 3 notice templates parameterized with the real organization name."""
    org = organization_name.strip() or "Your Organization"
    return {
        "English": {
            "title": "DPDP Rule 3 — Itemized Personal Data Notice",
            "body": (
                f"{org} collects specified personal data strictly for stated, itemized purposes. "
                "You may access, correct, erase, or withdraw consent anytime with zero service "
                "penalty for optional processing."
            ),
            "ctaAccept": "Give Affirmative Consent",
            "ctaWithdraw": "Withdraw Consent",
        },
        "Hindi": {
            "title": "DPDP नियम 3 — मदवार व्यक्तिगत डेटा सूचना",
            "body": (
                f"{org} निर्दिष्ट व्यक्तिगत डेटा केवल स्पष्ट रूप से बताए गए उद्देश्यों के लिए एकत्र करता है। "
                "आप किसी भी समय डेटा तक पहुँच, सुधार, विलोपन या सहमति वापस ले सकते हैं।"
            ),
            "ctaAccept": "सहमति प्रदान करें",
            "ctaWithdraw": "सहमति वापस लें",
        },
        "Tamil": {
            "title": "DPDP விதி 3 — தனிப்பட்ட தரவு அறிவிப்பு",
            "body": (
                f"{org} குறிப்பிட்ட தனிப்பட்ட தரவைத் தெளிவான நோக்கங்களுக்காக மட்டுமே சேகரிக்கிறது. "
                "நீங்கள் எப்போது வேண்டுமானாலும் அணுகலாம், திருத்தலாம் அல்லது ஒப்புதலைத் திரும்பப் பெறலாம்."
            ),
            "ctaAccept": "ஒப்புதல் அளிக்கவும்",
            "ctaWithdraw": "ஒப்புதலை திரும்பப் பெறவும்",
        },
        "Marathi": {
            "title": "DPDP नियम ३ — वैयक्तिक डेटा सूचना",
            "body": (
                f"{org} निर्दिष्ट वैयक्तिक डेटा केवळ स्पष्ट केलेल्या उद्देशांसाठीच गोळा करते. "
                "तुम्ही केव्हाही संमती मागे घेऊ शकता किंवा डेटा हटवण्याची विनंती करू शकता."
            ),
            "ctaAccept": "संमती द्या",
            "ctaWithdraw": "संमती मागे घ्या",
        },
        "Bengali": {
            "title": "DPDP বিধি ৩ — ব্যক্তিগত তথ্য বিজ্ঞপ্তি",
            "body": (
                f"{org} নির্দিষ্ট ব্যক্তিগত তথ্য কেবল ঘোষিত উদ্দেশ্যে সংগ্রহ করে। "
                "আপনি যেকোনো সময় সম্মতি প্রত্যাহার বা তথ্য মুছে ফেলার অনুরোধ করতে পারেন।"
            ),
            "ctaAccept": "সম্মতি প্রদান করুন",
            "ctaWithdraw": "সম্মতি প্রত্যাহার করুন",
        },
        "Telugu": {
            "title": "DPDP నియమం 3 — వ్యక్తిగత డేటా నోటీసు",
            "body": (
                f"{org} నిర్దిష్ట వ్యక్తిగత డేటాను స్పష్టంగా పేర్కొన్న ప్రయోజనాల కోసం మాత్రమే సేకరిస్తుంది. "
                "మీరు ఎప్పుడైనా సమ్మతిని ఉపసంహరించుకోవచ్చు లేదా డేటా తొలగింపు కోరవచ్చు."
            ),
            "ctaAccept": "సమ్మతి ఇవ్వండి",
            "ctaWithdraw": "సమ్మతి ఉపసంహరించండి",
        },
    }
