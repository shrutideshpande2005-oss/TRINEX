from __future__ import annotations

from pathlib import Path

from app.services.catalog import STATUTORY_CONTROLS
from app.services.evidence_validator import validate_evidence_against_claim


DEMO_EVIDENCE_DIR = Path(__file__).resolve().parents[2] / "demo_evidence"


def test_each_control_has_passing_and_failing_demo_evidence():
    controls = {control["id"]: control for control in STATUTORY_CONTROLS}
    expected_names = {
        f"{control_id}_{result}.json"
        for control_id in controls
        for result in ("pass", "fail")
    }
    sample_paths = sorted(DEMO_EVIDENCE_DIR.glob("*.json"))
    assert {path.name for path in sample_paths} == expected_names

    for path in sample_paths:
        control_id, result_name = path.stem.rsplit("_", 1)
        control = controls[control_id]
        result = validate_evidence_against_claim(
            control_id=control_id,
            evidence_profile=control["evidence_profile"],
            organizational_claim="Synthetic demo claim: this control is compliant.",
            claim_status="compliant",
            raw_bytes=path.read_bytes(),
            file_format="json",
        )

        expected_verdict = "verified" if result_name == "pass" else "contradicted"
        assert result["verificationStatus"] == expected_verdict, path.name
