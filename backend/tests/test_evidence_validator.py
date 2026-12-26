from __future__ import annotations

import json
import pytest
from app.services.evidence_validator import validate_evidence_against_claim


def test_encryption_claim_verified_by_json():
    raw = json.dumps({"encrypted": True, "sse_algorithm": "aws:kms", "tls_version": "1.3", "public_access_blocked": True}).encode()
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5",
        evidence_profile="encryption",
        organizational_claim="All buckets encrypted with KMS and TLS 1.3",
        claim_status="compliant",
        raw_bytes=raw,
        file_format="json",
    )
    assert res["verificationStatus"] == "verified"
    assert res["contradictionDetected"] is False
    assert res["passedCount"] == 4


def test_encryption_claim_contradicted_by_config():
    raw = json.dumps({"encrypted": False, "sse_algorithm": "none", "public_access_blocked": False}).encode()
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5",
        evidence_profile="encryption",
        organizational_claim="All buckets encrypted",
        claim_status="compliant",
        raw_bytes=raw,
        file_format="json",
    )
    assert res["verificationStatus"] == "contradicted"
    assert res["contradictionDetected"] is True
    assert res["failedCount"] == 3


def test_ntp_chrony_conf_validation():
    conf = b"server samay1.nic.in iburst\nserver time.nplindia.org iburst\noffset_ms = 8\nsynced = true\n"
    res = validate_evidence_against_claim(
        control_id="CERT-NTP",
        evidence_profile="ntp",
        organizational_claim="All hosts synced to NIC NTP",
        claim_status="compliant",
        raw_bytes=conf,
        file_format="ini",
    )
    assert res["verificationStatus"] == "verified"
    assert res["passedCount"] == 3


def test_vendor_csv_contradiction():
    csv_bytes = b"vendor,dpa_signed,breach_sla_hours,cert_status\nAcme Analytics,false,48,Expired\n"
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-2",
        evidence_profile="vendor",
        organizational_claim="All processors signed DPAs with 6h SLA",
        claim_status="compliant",
        raw_bytes=csv_bytes,
        file_format="csv",
    )
    assert res["verificationStatus"] == "contradicted"
    assert res["failedCount"] >= 2


def test_unstructured_text_stays_unverified():
    raw = b"We promise everything is totally secure and compliant."
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5",
        evidence_profile="encryption",
        organizational_claim="We are compliant",
        claim_status="compliant",
        raw_bytes=raw,
        file_format="text",
    )
    assert res["verificationStatus"] == "unverified"
    assert res["contradictionDetected"] is False


def test_incomplete_encryption_is_not_verified():
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5", evidence_profile="encryption", organizational_claim="All assets encrypted",
        claim_status="compliant", raw_bytes=b'{"encrypted":true}', file_format="json")
    assert res["verificationStatus"] == "partially_verified"
    assert res["warningCount"] == 3


def test_later_contradictory_record_detected():
    rows = [{"encrypted": True, "sse_algorithm": "aws:kms", "tls_version": "1.3", "public_access_blocked": True},
            {"encrypted": False}]
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5", evidence_profile="encryption", organizational_claim="All assets encrypted",
        claim_status="compliant", raw_bytes=json.dumps(rows).encode(), file_format="json")
    assert res["verificationStatus"] == "contradicted"
    assert any(c["recordIndex"] == 2 and c["result"] == "fail" for c in res["checks"])


def test_csv_later_contradiction():
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5", evidence_profile="encryption", organizational_claim="All assets encrypted",
        claim_status="compliant", raw_bytes=b'encrypted,sse_algorithm,tls_version,public_access_blocked\ntrue,aws:kms,1.3,true\nfalse,none,1.3,false\n', file_format="csv")
    assert res["verificationStatus"] == "contradicted"


def test_vendor_missing_dpa_is_not_verified():
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-2", evidence_profile="vendor", organizational_claim="Every vendor has DPA",
        claim_status="compliant", raw_bytes=b'vendor,breach_sla_hours\nExample,4\n', file_format="csv")
    assert res["verificationStatus"] == "partially_verified"


def test_no_justification_not_applicable():
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5", evidence_profile="encryption", organizational_claim=" ",
        claim_status="not_applicable", raw_bytes=b'{}', file_format="json")
    assert res["verificationStatus"] == "unverified"


def test_ntp_lookalike_domain_not_accepted():
    res = validate_evidence_against_claim(
        control_id="CERT-NTP", evidence_profile="ntp", organizational_claim="NTP sync",
        claim_status="compliant", raw_bytes=b'{"ntp_servers":["nic.in.invalid"],"synced":true,"offset_ms":5}', file_format="json")
    assert res["verificationStatus"] == "contradicted"


def test_nested_list_never_silently_verified():
    res = validate_evidence_against_claim(
        control_id="DPDP-S8-5", evidence_profile="encryption", organizational_claim="All encrypted",
        claim_status="compliant", raw_bytes=b'{"assets":[{"encrypted":true},{"encrypted":false}]}', file_format="json")
    assert res["verificationStatus"] != "verified"


@pytest.mark.parametrize(
    ("retention", "include_region", "expected_status", "expected_check"),
    [
        ("not 180", False, "unverified", "warn"),
        ("less than 180", False, "unverified", "warn"),
        (-1, True, "contradicted", "fail"),
        (30, True, "contradicted", "fail"),
        (180, True, "verified", "pass"),
        ("365 days", True, "verified", "pass"),
    ],
)
def test_log_retention_requires_a_full_numeric_value(
    retention, include_region, expected_status, expected_check
):
    evidence = {"log_retention_days": retention}
    if include_region:
        evidence["region"] = "india"

    result = validate_evidence_against_claim(
        control_id="CERT-180D",
        evidence_profile="logging",
        organizational_claim="Logs are retained for at least 180 days.",
        claim_status="compliant",
        raw_bytes=json.dumps(evidence).encode(),
        file_format="json",
    )

    retention_check = next(
        check for check in result["checks"] if check["check"] == "180-day log retention"
    )
    assert retention_check["result"] == expected_check
    assert result["verificationStatus"] == expected_status
