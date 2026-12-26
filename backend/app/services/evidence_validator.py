from __future__ import annotations

import configparser
import csv
import io
import math
import json
import re
import tomllib
from typing import Any, Dict, List, Tuple

import yaml

INDIAN_REGIONS = {
    "ap-south-1",
    "ap-south-2",
    "asia-south1",
    "asia-south2",
    "centralindia",
    "southindia",
    "westindia",
    "india",
    "mumbai",
    "hyderabad",
    "pune",
    "chennai",
    "on-prem-india",
}

TRUSTED_NTP_MARKERS = ("nic.in", "nplindia.org", "samay1.nic.in", "samay2.nic.in", "time.nplindia.org")

INTEGRITY_VS_AUTHENTICITY_NOTE = (
    "SHA-256 fingerprint verifies evidence INTEGRITY (bytes match the uploaded file without tampering). "
    "It does NOT prove AUTHENTICITY (independent origin or third-party certification). "
    "Uploaded artifacts remain marked 'unverified_self_submitted' until independently attested or cryptographically signed."
)


def _to_bool(val: Any) -> bool | None:
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return bool(val)
    if isinstance(val, str):
        low = val.strip().lower()
        if low in ("true", "yes", "1", "enabled", "on", "signed", "active", "pass", "compliant", "verified"):
            return True
        if low in ("false", "no", "0", "disabled", "off", "unsigned", "none", "fail", "missing", "unencrypted"):
            return False
    return None


def _to_float(val: Any) -> float | None:
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return float(val) if math.isfinite(val) else None
    if isinstance(val, str):
        m = re.search(r"-?\d+(?:\.\d+)?", val.strip())
        if m:
            try:
                return float(m.group(0)) if math.isfinite(float(m.group(0))) else None
            except ValueError:
                return None
    return None


def _to_retention_days(val: Any) -> float | None:
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        days = float(val)
        return days if math.isfinite(days) else None
    if not isinstance(val, str):
        return None

    match = re.fullmatch(
        r"\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(days?|hours?|h)?\s*",
        val,
        re.IGNORECASE,
    )
    if not match:
        return None
    value = float(match.group(1))
    if not math.isfinite(value):
        return None
    unit = (match.group(2) or "days").lower()
    return value / 24 if unit in {"hour", "hours", "h"} else value


def _flatten_dict(obj: Any, prefix: str = "") -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            key = str(k).strip().lower()
            full = f"{prefix}.{key}" if prefix else key
            out[key] = v
            out[full] = v
            if isinstance(v, dict):
                out.update(_flatten_dict(v, full))
    return out


def _find_any(kv: Dict[str, Any], candidates: List[str]) -> Tuple[str | None, Any]:
    for c in candidates:
        low = c.lower()
        if low in kv:
            return low, kv[low]
    # Suffix match for nested keys like "storage.encryption.enabled"
    for k, v in kv.items():
        leaf = k.split(".")[-1]
        if leaf in candidates:
            return k, v
    return None, None


def parse_evidence_payload(raw_bytes: bytes, file_format: str) -> Tuple[str, Any, List[str]]:
    """
    Parse structured evidence safely. Never executes arbitrary code (uses yaml.safe_load).
    Returns (parsed_kind, parsed_data, parse_warnings).
    """
    warnings: List[str] = []
    text = raw_bytes.decode("utf-8", errors="replace").strip()

    if file_format == "json":
        try:
            data = json.loads(text)
            if isinstance(data, list):
                return ("rows", data, warnings) if data and all(isinstance(r, dict) for r in data) else ("error", {}, ["Expected a non-empty array of objects."])
            if isinstance(data, dict):
                return "object", data, warnings
            return "text", {"raw": str(data)}, ["JSON root is a scalar; expected object or array of objects."]
        except json.JSONDecodeError as exc:
            return "error", {}, [f"Invalid JSON syntax: {exc.msg} at line {exc.lineno}"]

    if file_format == "yaml":
        try:
            data = yaml.safe_load(text)
            if isinstance(data, list):
                return ("rows", data, warnings) if data and all(isinstance(r, dict) for r in data) else ("error", {}, ["Expected a non-empty array of objects."])
            if isinstance(data, dict):
                return "object", data, warnings
            return "text", {"raw": str(data)}, ["YAML root is not a mapping or list."]
        except yaml.YAMLError:
            return "error", {}, ["Invalid YAML syntax."]

    if file_format == "toml":
        try:
            data = tomllib.loads(text)
            return "object", data, warnings
        except tomllib.TOMLDecodeError:
            return "error", {}, ["Invalid TOML syntax."]

    if file_format == "csv":
        try:
            reader = csv.DictReader(io.StringIO(text))
            rows = [{str(k).strip().lower(): (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k is not None} for row in reader]
            if not rows:
                return "error", {}, ["CSV contains no data rows."]
            return "rows", rows, warnings
        except Exception:
            return "error", {}, ["Failed to parse CSV."]

    if file_format == "ini":
        cfg = configparser.ConfigParser()
        try:
            cfg.read_string(text)
            data = {sec: dict(cfg.items(sec)) for sec in cfg.sections()}
            if data:
                return "object", data, warnings
        except configparser.Error:
            pass
        # Fall through to key=value parsing

    # Generic key: value / key = value config extraction (works for chrony.conf, .ini, .txt)
    kv: Dict[str, Any] = {}
    ntp_servers: List[str] = []
    for line in text.splitlines():
        clean = line.strip()
        if not clean or clean.startswith("#") or clean.startswith(";"):
            continue
        if re.match(r"^(server|pool)\s+", clean, re.IGNORECASE):
            parts = clean.split()
            if len(parts) >= 2:
                ntp_servers.append(parts[1].lower())
            continue
        if "=" in clean:
            k, v = clean.split("=", 1)
            kv[k.strip().lower()] = v.strip().strip('"').strip("'")
        elif ":" in clean:
            k, v = clean.split(":", 1)
            kv[k.strip().lower()] = v.strip().strip('"').strip("'")
    if ntp_servers:
        kv["ntp_servers"] = ntp_servers
    if kv:
        return "object", kv, warnings
    return "unstructured", {"raw_preview": text[:500]}, [
        "No structured key-value fields found. Automated Claim vs Proof validation cannot verify unstructured prose."
    ]


def _add_check(checks: List[Dict[str, Any]], name: str, result: str, evidence_value: Any, detail: str) -> None:
    checks.append(
        {
            "check": name,
            "result": result,  # pass | fail | warn
            "evidenceValue": evidence_value,
            "detail": detail,
        }
    )


def _eval_encryption(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    _, enc_val = _find_any(kv, ["encrypted", "encryption", "encryption_enabled", "sse_enabled", "at_rest_encryption", "kms_enabled"])
    b = _to_bool(enc_val)
    if b is True:
        _add_check(checks, "Encryption at rest", "pass", enc_val, "Evidence indicates encryption at rest is enabled.")
    elif b is False:
        _add_check(checks, "Encryption at rest", "fail", enc_val, "Evidence explicitly shows encryption is disabled.")

    _, algo_val = _find_any(kv, ["sse_algorithm", "encryption_algorithm", "cipher", "algorithm"])
    if algo_val is not None:
        low = str(algo_val).lower()
        if any(tok in low for tok in ("aes256", "aes-256", "aws:kms", "kms", "chacha20")):
            _add_check(checks, "Cipher / KMS algorithm", "pass", algo_val, "Strong encryption algorithm declared in config.")
        elif low in ("none", "null", "plaintext", "disabled", ""):
            _add_check(checks, "Cipher / KMS algorithm", "fail", algo_val, "Unencrypted/none algorithm contradicts security claim.")
        else:
            _add_check(checks, "Cipher / KMS algorithm", "warn", algo_val, "Unrecognized cipher; verify against DPDP Sec 8(5) baseline.")

    _, tls_val = _find_any(kv, ["tls_version", "min_tls_version", "tls"])
    if tls_val is not None:
        low = str(tls_val).lower()
        if "1.3" in low or "1.2" in low:
            _add_check(checks, "TLS transport version", "pass", tls_val, "TLS 1.2/1.3 meets modern transport safeguards.")
        else:
            _add_check(checks, "TLS transport version", "fail", tls_val, "Outdated or missing TLS version detected.")

    _, pub_val = _find_any(kv, ["public_access_blocked", "block_public_access", "private_bucket"])
    pb = _to_bool(pub_val)
    if pb is True:
        _add_check(checks, "Public access blocked", "pass", pub_val, "Public access block is enabled.")
    elif pb is False:
        _add_check(checks, "Public access blocked", "fail", pub_val, "Public access is NOT blocked — high breach exposure.")

    _, acl_val = _find_any(kv, ["public_access", "acl"])
    if acl_val is not None and any(bad in str(acl_val).lower() for bad in ("public-read", "allusers", "public", "world")):
        _add_check(checks, "Access control list", "fail", acl_val, "Evidence reveals overly permissive public ACL.")


def _eval_logging(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    _, ret_val = _find_any(kv, ["retention_days", "log_retention_days", "retention", "ttl_days"])
    days = _to_retention_days(ret_val)
    if ret_val is not None and days is None:
        _add_check(
            checks,
            "180-day log retention",
            "warn",
            None,
            "Retention must be a number, optionally followed by days, hours, or h.",
        )
    elif days is not None:
        if days >= 180:
            _add_check(checks, "180-day log retention", "pass", int(days), f"Retention of {int(days)} days meets CERT-In 180-day mandate.")
        else:
            _add_check(checks, "180-day log retention", "fail", int(days), f"Retention of {int(days)} days is BELOW mandatory 180-day rolling requirement.")

    _, reg_val = _find_any(kv, ["region", "log_region", "residency", "location", "jurisdiction"])
    if reg_val is not None:
        low = str(reg_val).lower()
        if low.strip() in INDIAN_REGIONS:
            _add_check(checks, "India log residency", "pass", reg_val, "Logs reside within Indian jurisdiction.")
        else:
            _add_check(checks, "India log residency", "fail", reg_val, f"Region '{reg_val}' is outside Indian jurisdiction required by CERT-In.")

    _, imm_val = _find_any(kv, ["immutable", "worm", "object_lock", "append_only"])
    ib = _to_bool(imm_val)
    if ib is True:
        _add_check(checks, "Log immutability", "pass", imm_val, "Immutable/WORM log protection enabled.")
    elif ib is False:
        _add_check(checks, "Log immutability", "fail", imm_val, "Logs are mutable; integrity at risk during incidents.")


def _eval_ntp(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    _, srv_val = _find_any(kv, ["ntp_servers", "ntp_server", "servers", "server", "stratum_source"])
    if srv_val is not None:
        joined = " ".join(str(x) for x in srv_val) if isinstance(srv_val, list) else str(srv_val)
        low = joined.lower()
        if any(host == marker or host.endswith("." + marker) for host in re.findall(r"[a-z0-9.-]+", low) for marker in TRUSTED_NTP_MARKERS):
            _add_check(checks, "NIC/NPL NTP reference", "pass", srv_val, "Configured against approved NIC or NPL NTP servers.")
        else:
            _add_check(checks, "NIC/NPL NTP reference", "fail", srv_val, "NTP server does not reference NIC (nic.in) or NPL (nplindia.org).")

    _, sync_val = _find_any(kv, ["synced", "ntp_synced", "synchronized", "clock_synced"])
    sb = _to_bool(sync_val)
    if sb is True:
        _add_check(checks, "Clock sync state", "pass", sync_val, "Clock synchronization confirmed true.")
    elif sb is False:
        _add_check(checks, "Clock sync state", "fail", sync_val, "Clock synchronization explicitly reports false/unsynced.")

    _, off_val = _find_any(kv, ["offset_ms", "clock_offset_ms", "skew_ms", "drift_ms"])
    off = _to_float(off_val)
    if off is not None:
        if abs(off) <= 100:
            _add_check(checks, "NTP clock offset", "pass", f"{off}ms", f"Offset {off}ms is within ±100ms forensic tolerance.")
        else:
            _add_check(checks, "NTP clock offset", "fail", f"{off}ms", f"Offset {off}ms exceeds acceptable forensic tolerance (±100ms).")


def _eval_vendor(rows: List[Dict[str, Any]], checks: List[Dict[str, Any]]) -> None:
    if not rows:
        return
    missing_dpa = []
    slow_sla = []
    non_resident = []
    expired_cert = []
    checked_any = False

    for idx, r in enumerate(rows):
        flat = _flatten_dict(r)
        label = str(flat.get("vendor") or flat.get("name") or f"row-{idx+1}")
        _, dpa_val = _find_any(flat, ["dpa_signed", "dpa", "dpa_active"])
        if dpa_val is not None:
            checked_any = True
            if _to_bool(dpa_val) is False:
                missing_dpa.append(label)
        _, sla_val = _find_any(flat, ["breach_sla_hours", "sla_hours", "notification_sla_hours"])
        if sla_val is not None:
            checked_any = True
            hrs = _to_float(sla_val)
            if hrs is not None and hrs > 6:
                slow_sla.append(f"{label} ({int(hrs)}h)")
        _, res_val = _find_any(flat, ["residency_compliant", "india_residency"])
        if res_val is not None:
            checked_any = True
            if _to_bool(res_val) is False:
                non_resident.append(label)
        _, cert_val = _find_any(flat, ["cert_status", "certification", "soc2_status"])
        if cert_val is not None:
            checked_any = True
            if "expired" in str(cert_val).lower() or "none" in str(cert_val).lower():
                expired_cert.append(label)

    if not checked_any:
        return
    if missing_dpa:
        _add_check(checks, "Processor DPA coverage", "fail", missing_dpa, f"{len(missing_dpa)} vendor(s) lack signed DPAs.")
    else:
        _add_check(checks, "Processor DPA coverage", "pass", f"{len(rows)} row(s)", "No unsigned DPAs found in submitted evidence.")

    if slow_sla:
        _add_check(checks, "Processor ≤6h breach SLA", "fail", slow_sla, f"{len(slow_sla)} vendor(s) exceed 6-hour CERT-In supporting SLA.")
    elif any(_find_any(_flatten_dict(r), ["breach_sla_hours", "sla_hours", "notification_sla_hours"])[0] for r in rows):
        _add_check(checks, "Processor ≤6h breach SLA", "pass", "≤ 6h", "All listed processors meet ≤6h breach SLA.")

    if non_resident:
        _add_check(checks, "Processor residency", "fail", non_resident, f"{len(non_resident)} vendor(s) flagged non-compliant on residency.")
    if expired_cert:
        _add_check(checks, "Processor security certs", "fail", expired_cert, f"{len(expired_cert)} vendor(s) have expired/missing certifications.")


def _eval_consent(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    _, item_val = _find_any(kv, ["itemized", "unbundled"])
    ib = _to_bool(item_val)
    if ib is True:
        _add_check(checks, "Itemized / unbundled notice", "pass", item_val, "Consent notice is itemized/unbundled.")
    elif ib is False:
        _add_check(checks, "Itemized / unbundled notice", "fail", item_val, "Notice is bundled/non-itemized — contradicts DPDP Sec 5/6.")

    _, dp_val = _find_any(kv, ["dark_pattern_flag", "pre_selected", "default_checked", "pre_checked"])
    dpb = _to_bool(dp_val)
    if dpb is False:
        _add_check(checks, "No dark patterns / pre-check", "pass", dp_val, "No pre-selected checkboxes or dark patterns flagged.")
    elif dpb is True:
        _add_check(checks, "No dark patterns / pre-check", "fail", dp_val, "Dark pattern or pre-checked consent box detected.")

    _, w_val = _find_any(kv, ["withdrawal_enabled", "easy_withdrawal"])
    wb = _to_bool(w_val)
    if wb is True:
        _add_check(checks, "Withdrawal mechanism", "pass", w_val, "Self-service consent withdrawal enabled.")
    elif wb is False:
        _add_check(checks, "Withdrawal mechanism", "fail", w_val, "Withdrawal mechanism missing or disabled.")

    _, lang_val = _find_any(kv, ["languages", "supported_languages"])
    if isinstance(lang_val, list):
        if len(lang_val) >= 2:
            _add_check(checks, "Multilingual notice coverage", "pass", lang_val, f"{len(lang_val)} languages configured.")
        else:
            _add_check(checks, "Multilingual notice coverage", "warn", lang_val, "Only one language configured; Rule 3 expects English + Eighth Schedule options.")


def _eval_children(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    _, vpc_val = _find_any(kv, ["parental_consent_enabled", "vpc_enabled", "verifiable_parental_consent"])
    vb = _to_bool(vpc_val)
    if vb is True:
        _add_check(checks, "Verifiable parental consent", "pass", vpc_val, "Parental consent gate is enabled.")
    elif vb is False:
        _add_check(checks, "Verifiable parental consent", "fail", vpc_val, "Parental consent gate is disabled.")

    _, trk_val = _find_any(kv, ["tracking_disabled", "behavioral_tracking_disabled"])
    tb = _to_bool(trk_val)
    if tb is True:
        _add_check(checks, "Minor tracking disabled", "pass", trk_val, "Behavioral tracking disabled for minor cohorts.")
    elif tb is False:
        _add_check(checks, "Minor tracking disabled", "fail", trk_val, "Behavioral tracking active on minor cohort (DPDP Sec 9 violation).")

    _, trk_on = _find_any(kv, ["tracking_enabled", "targeted_ads_enabled"])
    if _to_bool(trk_on) is True:
        _add_check(checks, "No minor tracking/ads", "fail", trk_on, "Tracking or targeted ads explicitly enabled for minors.")


def _eval_retention(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    _, ret_val = _find_any(kv, ["retention_days", "ttl_days"])
    _, req_val = _find_any(kv, ["required_retention_days", "max_retention_days"])
    ret = _to_float(ret_val)
    req = _to_float(req_val)
    if ret is not None and req is not None:
        if ret <= req:
            _add_check(checks, "Retention within limit", "pass", f"{int(ret)}d / {int(req)}d", "Active retention does not exceed policy limit.")
        else:
            _add_check(checks, "Retention within limit", "fail", f"{int(ret)}d / {int(req)}d", "Data retained beyond required TTL policy.")
    _, purge_val = _find_any(kv, ["auto_purge_enabled", "erasure_automation"])
    pb = _to_bool(purge_val)
    if pb is True:
        _add_check(checks, "Automated purge enabled", "pass", purge_val, "TTL erasure automation configured.")
    elif pb is False:
        _add_check(checks, "Automated purge enabled", "fail", purge_val, "Automated erasure is disabled.")


def _eval_incident(kv: Dict[str, Any], checks: List[Dict[str, Any]], control_id: str) -> None:
    if control_id == "CERT-6H":
        _, hrs_val = _find_any(kv, ["cert_in_window_hours", "reporting_hours", "notification_hours", "sla_hours"])
        hrs = _to_float(hrs_val)
        if hrs is not None:
            if 0 <= hrs <= 6:
                _add_check(checks, "CERT-In 6h reporting window", "pass", f"{hrs}h", "Meets CERT-In 6-hour incident reporting requirement.")
            else:
                _add_check(checks, "CERT-In 6h reporting window", "fail", f"{hrs}h", "Exceeds mandatory 6-hour CERT-In notification window.")
    else:
        _, hrs_val = _find_any(kv, ["dpb_window_hours", "reporting_hours", "notification_hours"])
        hrs = _to_float(hrs_val)
        if hrs is not None:
            if 0 <= hrs <= 72:
                _add_check(checks, "Board 72h detailed follow-up readiness", "pass", f"{hrs}h", "Meets detailed follow-up timing criterion; initial notices must be without delay when applicable.")
            else:
                _add_check(checks, "Board 72h detailed follow-up readiness", "fail", f"{hrs}h", "Exceeds detailed follow-up timing criterion; an approved extension may apply.")

    _, tmpl_val = _find_any(kv, ["notification_template_ready", "playbook_tested", "annexure_i_ready"])
    tb = _to_bool(tmpl_val)
    if tb is True:
        _add_check(checks, "Notification playbook ready", "pass", tmpl_val, "Breach notification template/playbook marked ready.")
    elif tb is False:
        _add_check(checks, "Notification playbook ready", "fail", tmpl_val, "Breach playbook is incomplete.")


def _eval_dsr(rows: List[Dict[str, Any]], checks: List[Dict[str, Any]]) -> None:
    if not rows:
        return
    breached = []
    seen = False
    for idx, r in enumerate(rows):
        flat = _flatten_dict(r)
        label = str(flat.get("request_id") or flat.get("id") or f"row-{idx+1}")
        _, br = _find_any(flat, ["sla_breached"])
        if br is not None:
            seen = True
            if _to_bool(br) is True:
                breached.append(label)
        _, hrs = _find_any(flat, ["sla_hours_remaining"])
        if hrs is not None:
            seen = True
            h = _to_float(hrs)
            if h is not None and h <= 0 and str(flat.get("status", "")).lower() != "resolved":
                breached.append(label)
    if not seen:
        return
    if breached:
        _add_check(checks, "DSR SLA compliance", "fail", breached, f"{len(breached)} DSR ticket(s) breached SLA.")
    else:
        _add_check(checks, "DSR SLA compliance", "pass", f"{len(rows)} ticket(s)", "No SLA breaches detected in uploaded DSR report.")


def _eval_governance(kv: Dict[str, Any], checks: List[Dict[str, Any]]) -> None:
    for key_label, aliases in [
        ("DPO appointed", ["dpo_appointed", "dpo_email", "dpo_name"]),
        ("DPO based in India", ["dpo_in_india"]),
        ("DPIA completed", ["dpia_completed", "dpia_status"]),
        ("Independent auditor appointed", ["auditor_appointed", "independent_auditor"]),
        ("Annexure-II PoC submitted", ["annexure_ii_submitted", "poc_email"]),
        ("Lawful basis documented", ["section_7_documented", "lawful_basis"]),
    ]:
        k, v = _find_any(kv, aliases)
        if k is None:
            continue
        b = _to_bool(v)
        if b is True or (b is None and isinstance(v, str) and len(v.strip()) >= 3 and v.strip().lower() not in ("pending", "none", "n/a", "missing")):
            _add_check(checks, key_label, "pass", v, f"{key_label} present in submitted evidence.")
        elif b is False or (isinstance(v, str) and v.strip().lower() in ("pending", "none", "missing", "expired")):
            _add_check(checks, key_label, "fail", v, f"{key_label} is missing/incomplete according to evidence.")


def validate_evidence_against_claim(
    *,
    control_id: str,
    evidence_profile: str,
    organizational_claim: str,
    claim_status: str,
    raw_bytes: bytes,
    file_format: str,
) -> Dict[str, Any]:
    """
    Validate what an uploaded evidence file actually demonstrates against the control's
    requirements and the organization's stated claim.
    Returns structured validation result including verification_status:
      - verified
      - partially_verified
      - contradicted
      - unverified
      - not_applicable
    """
    if claim_status == "not_applicable":
        if not organizational_claim.strip():
            return {"verificationStatus": "unverified", "summary": "Not applicable requires justification.", "checks": [], "contradictionDetected": False, "passedCount": 0, "failedCount": 0, "warningCount": 1}
        return {
            "verificationStatus": "not_applicable",
            "summary": "Control marked Not Applicable by the organization; automated proof validation skipped.",
            "parsedKind": "skipped",
            "checks": [],
            "passedCount": 0,
            "failedCount": 0,
            "warningCount": 0,
            "contradictionDetected": False,
            "parseWarnings": [],
            "integrityNote": "SHA-256 fingerprint guarantees file integrity since upload, not third-party authenticity.",
        }

    parsed_kind, parsed_data, warnings = parse_evidence_payload(raw_bytes, file_format)
    if parsed_kind == "error":
        return {
            "verificationStatus": "unverified",
            "summary": "Evidence file could not be parsed cleanly. Please fix file syntax and re-upload.",
            "parsedKind": parsed_kind,
            "checks": [],
            "passedCount": 0,
            "failedCount": 0,
            "warningCount": len(warnings),
            "contradictionDetected": False,
            "parseWarnings": warnings,
            "integrityNote": INTEGRITY_VS_AUTHENTICITY_NOTE,
        }

    checks: List[Dict[str, Any]] = []
    rows: List[Dict[str, Any]] = parsed_data if parsed_kind == "rows" else ([parsed_data] if isinstance(parsed_data, dict) else [])
    # Required checks are product assessment criteria, not a legal certification checklist.
    required_by_profile = {
        "encryption": {"Encryption at rest", "Cipher / KMS algorithm", "TLS transport version", "Public access blocked"},
        "logging": {"180-day log retention", "India log residency"},
        "ntp": {"NIC/NPL NTP reference", "Clock sync state", "NTP clock offset"},
        "vendor": {"Processor DPA coverage", "Processor ≤6h breach SLA"},
        "consent": {"Itemized / unbundled notice", "No dark patterns / pre-check", "Withdrawal mechanism"},
        "children": {"Verifiable parental consent", "Minor tracking disabled"},
        "retention": {"Retention within limit", "Automated purge enabled"},
        "dsr": {"DSR SLA compliance"},
    }
    required = required_by_profile.get(evidence_profile, set())
    if evidence_profile == "incident":
        required = {"CERT-In 6h reporting window" if control_id == "CERT-6H" else "Board 72h detailed follow-up readiness", "Notification playbook ready"}
    elif evidence_profile == "governance":
        required = {
            "DPDP-S7": {"Lawful basis documented"},
            "DPDP-S10": {"DPO appointed", "DPO based in India", "DPIA completed", "Independent auditor appointed"},
            "CERT-POC": {"Annexure-II PoC submitted"},
        }.get(control_id, {"Lawful basis documented"})

    def inspect_mapping(obj, depth=0, ancestors=None):
        # Do not silently ignore nested arrays of records or recursive YAML aliases.
        if depth > 24:
            raise ValueError("Evidence nesting exceeds 24 levels.")
        ancestors = set() if ancestors is None else ancestors
        if isinstance(obj, (list, dict)):
            if id(obj) in ancestors:
                raise ValueError("Recursive evidence structure is unsupported.")
            ancestors = ancestors | {id(obj)}
        if isinstance(obj, dict):
            for value in obj.values():
                inspect_mapping(value, depth+1, ancestors)
        elif isinstance(obj, list):
            if any(isinstance(item, (dict, list)) for item in obj):
                raise ValueError("Nested record arrays must be supplied as a top-level array or CSV.")
            for value in obj:
                inspect_mapping(value, depth+1, ancestors)

    for index, row in enumerate(rows):
        row_checks = []
        try:
            inspect_mapping(row)
            kv = _flatten_dict(row)
            # Explicitly detect repeated leaf keys with contradictory values.
            values = {}
            def collect(obj):
                for k, value in obj.items():
                    if isinstance(value, dict):
                        collect(value)
                    elif not isinstance(value, list):
                        values.setdefault(str(k).strip().lower(), set()).add(str(value).strip().lower())
            collect(row)
            if any(len(v) > 1 for v in values.values()):
                _add_check(row_checks, "Ambiguous repeated fields", "warn", None, "Conflicting nested fields require separate records.")
            if evidence_profile == "vendor":
                _eval_vendor([row], row_checks)
                for name, aliases, converter in [
                    ("Processor DPA coverage", ["dpa_signed", "dpa", "dpa_active"], _to_bool),
                    ("Processor ≤6h breach SLA", ["breach_sla_hours", "sla_hours", "notification_sla_hours"], _to_float),
                ]:
                    _, val = _find_any(kv, aliases)
                    parsed = converter(val)
                    if parsed is None or (name.endswith("SLA") and parsed < 0):
                        row_checks = [c for c in row_checks if c["check"] != name]
            elif evidence_profile == "dsr":
                _eval_dsr([row], row_checks)
                _, breach = _find_any(kv, ["sla_breached"])
                _, hours = _find_any(kv, ["sla_hours_remaining"])
                if _to_bool(breach) is None and _to_float(hours) is None:
                    row_checks = []
            elif evidence_profile == "incident":
                _eval_incident(kv, row_checks, control_id)
            else:
                evaluator = {"encryption": _eval_encryption, "logging": _eval_logging, "ntp": _eval_ntp,
                    "consent": _eval_consent, "children": _eval_children, "retention": _eval_retention}.get(evidence_profile, _eval_governance)
                evaluator(kv, row_checks)
        except (ValueError, TypeError, RecursionError, OverflowError):
            _add_check(row_checks, "Evidence structure", "warn", None, "Unsupported or ambiguous evidence structure; manual review required.")
        found = {c["check"] for c in row_checks}
        if found:
            for missing in sorted(required - found):
                _add_check(row_checks, missing, "warn", None, "Required assessment field missing or invalid.")
        elif len(rows) > 1:
            _add_check(row_checks, "Record coverage", "warn", None, "Record has no recognized assessment fields.")
        for check in row_checks:
            check["recordIndex"] = index + 1
            # Keep evidence values out of database validation summaries; original artifact is private.
            check["evidenceValue"] = None
            check["detail"] = {"pass": "Submitted value passed this assessment check.", "fail": "Submitted value failed this assessment check.", "warn": "Missing, ambiguous, or unsupported evidence; review required."}[check["result"]]
        checks.extend(row_checks)

    passed = sum(1 for c in checks if c["result"] == "pass")
    failed = sum(1 for c in checks if c["result"] == "fail")
    warned = sum(1 for c in checks if c["result"] == "warn")

    contradiction = False
    if not checks:
        status = "unverified"
        summary = (
            "Uploaded artifact was stored with a SHA-256 integrity fingerprint, but contained no "
            f"recognized '{evidence_profile}' fields to automatically verify the claim."
        )
    elif failed > 0:
        if claim_status == "compliant":
            status = "contradicted"
            contradiction = True
            summary = (
                f"CLAIM CONTRADICTED: Organization claimed compliant, but evidence failed {failed} "
                f"automated check(s) (passed {passed})."
            )
        elif passed > 0:
            status = "partially_verified"
            summary = f"Evidence shows mixed results: {passed} check(s) passed, {failed} failed."
        else:
            status = "contradicted"
            contradiction = True
            summary = f"Evidence failed {failed} automated check(s) with zero passing controls."
    elif warned > 0 or warnings:
        status = "partially_verified" if passed else "unverified"
        summary = f"Evidence passed {passed} check(s) with {warned} warning(s) needing review."
    elif claim_status == "unassessed" or not organizational_claim.strip():
        status = "partially_verified"
        summary = "Evidence checks passed; an explicit organizational claim is required for verification."
    else:
        status = "verified"
        summary = (
            f"Evidence passed all {passed} automated '{evidence_profile}' check(s). "
            "Note: This confirms internal consistency of submitted self-reported evidence, not independent certification."
        )

    return {
        "verificationStatus": status,
        "summary": summary,
        "parsedKind": parsed_kind,
        "checks": checks,
        "passedCount": passed,
        "failedCount": failed,
        "warningCount": warned,
        "contradictionDetected": contradiction,
        "parseWarnings": warnings,
        "claimEvaluated": organizational_claim[:300],
        "integrityNote": INTEGRITY_VS_AUTHENTICITY_NOTE,
    }
