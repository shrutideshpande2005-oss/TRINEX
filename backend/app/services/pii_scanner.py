from __future__ import annotations

import hashlib
import re
from typing import Any, Callable, Dict, List, Optional, Tuple

# Exact Verhoeff algorithm tables used by UIDAI for Aadhaar checksum validation
VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]

VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def validate_verhoeff(num_str: str) -> bool:
    """Validate 12-digit Aadhaar number using the UIDAI Verhoeff checksum."""
    clean = re.sub(r"\D", "", num_str)
    if len(clean) != 12 or clean[0] in ("0", "1"):
        return False
    c = 0
    for i, ch in enumerate(reversed(clean)):
        c = VERHOEFF_D[c][VERHOEFF_P[i % 8][int(ch)]]
    return c == 0


def _mask_aadhaar(v: str) -> str:
    digits = re.sub(r"\D", "", v)
    return f"XXXX-XXXX-{digits[-4:]}"


def _mask_pan(v: str) -> str:
    return f"{v[:2]}XXXXX{v[-3:]}"


def _mask_passport(v: str) -> str:
    return f"{v[0]}XXXXXX{v[-1]}"


def _mask_ifsc(v: str) -> str:
    return f"{v[:4]}0XXXX{v[-2:]}"


def _mask_upi(v: str) -> str:
    user, handle = v.split("@", 1)
    return f"{user[:2]}***@{handle}"


def _mask_email(v: str) -> str:
    user, domain = v.split("@", 1)
    return f"{user[:2]}***@{domain}"


def _mask_mobile(v: str) -> str:
    digits = re.sub(r"\D", "", v)
    return f"+91-XXXXXX{digits[-4:]}"


_PATTERNS: List[Tuple[str, re.Pattern[str], str, str, Callable[[str], str], Optional[Callable[[str], bool]]]] = [
    (
        "Aadhaar Number",
        re.compile(r"\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b"),
        "Critical",
        "DPDP Sec 8(5) + UIDAI Data Vault mandatory; tokenize & mask first 8 digits.",
        _mask_aadhaar,
        validate_verhoeff,
    ),
    (
        "PAN Card",
        re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"),
        "Critical",
        "Financial identifier under DPDP Sec 8(5) & Income Tax Act confidentiality.",
        _mask_pan,
        None,
    ),
    (
        "Passport (IN)",
        re.compile(r"\b[A-PR-WY][1-9]\d\s?\d{4}[1-9]\b"),
        "Critical",
        "High-impact government identity document; restrict cross-border exposure.",
        _mask_passport,
        None,
    ),
    (
        "IFSC Code",
        re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b"),
        "High",
        "Banking routing metadata; tie to encrypted financial ledger.",
        _mask_ifsc,
        None,
    ),
    (
        "UPI ID",
        re.compile(r"\b[a-zA-Z0-9._-]{3,}@(okaxis|okicici|oksbi|okhdfcbank|ybl|ibl|axl|paytm|upi|apl)\b", re.IGNORECASE),
        "High",
        "Payment handle linked to financial identity; require explicit purpose binding.",
        _mask_upi,
        None,
    ),
    (
        "Email Address",
        re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b"),
        "Moderate",
        "Contact PII under DPDP Sec 2(t); map to notice & withdrawal workflows.",
        _mask_email,
        None,
    ),
    (
        "Indian Mobile",
        re.compile(r"(?:\+91[\s-]?|0)?\b[6-9]\d{4}[\s-]?\d{5}\b"),
        "High",
        "Primary Data Principal identifier; enforce consent-gated messaging.",
        _mask_mobile,
        None,
    ),
]


def scan_indian_pii(text: str) -> Dict[str, Any]:
    """
    Scan text for Indian PII identifiers without storing or returning raw sensitive values
    in persistent records. Returned findings contain masked representations only.
    """
    findings: List[Dict[str, Any]] = []
    occupied: List[Tuple[int, int]] = []

    for ptype, pattern, sensitivity, note, masker, checksum_fn in _PATTERNS:
        for match in pattern.finditer(text):
            start, end = match.start(), match.end()
            if any(start < e and end > s for s, e in occupied):
                continue
            occupied.append((start, end))
            raw_val = match.group(0)
            masked = masker(raw_val)
            valid_checksum = checksum_fn(raw_val) if checksum_fn else None
            findings.append(
                {
                    "id": f"{ptype}-{start}-{end}",
                    "type": ptype,
                    "masked": masked,
                    "validChecksum": valid_checksum,
                    "sensitivity": sensitivity,
                    "dpdpNote": note,
                    "start": start,
                    "end": end,
                }
            )

    findings.sort(key=lambda f: f["start"])

    # Build masked text using original offsets against raw input (no raw value leaked out)
    masked_parts: List[str] = []
    cursor = 0
    for f in findings:
        masked_parts.append(text[cursor : f["start"]])
        tag = f["type"].upper().split(" ")[0]
        masked_parts.append(f"[{tag}:{f['masked']}]")
        cursor = f["end"]
    masked_parts.append(text[cursor:])
    masked_text = "".join(masked_parts)

    counts_by_type: Dict[str, int] = {}
    verhoeff_valid = 0
    verhoeff_invalid = 0
    weight = 0

    for f in findings:
        counts_by_type[f["type"]] = counts_by_type.get(f["type"], 0) + 1
        if f["validChecksum"] is True:
            verhoeff_valid += 1
        elif f["validChecksum"] is False:
            verhoeff_invalid += 1
        if f["sensitivity"] == "Critical":
            weight += 28
        elif f["sensitivity"] == "High":
            weight += 16
        else:
            weight += 8

    payload_sha256 = hashlib.sha256(text.encode("utf-8")).hexdigest()

    return {
        "findings": findings,
        "maskedText": masked_text,
        "riskScore": min(100, weight),
        "countsByType": counts_by_type,
        "verhoeffValidCount": verhoeff_valid,
        "verhoeffInvalidCount": verhoeff_invalid,
        "payloadSha256": payload_sha256,
        "rawPersisted": False,
    }
