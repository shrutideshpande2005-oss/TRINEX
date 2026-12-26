from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ControlAssessment, DriftAlert, EvidenceArtifact, Organization, RegulatoryControl
from app.services.compliance_engine import compute_org_metrics


ORG_ID = "scoring-test-org"


def _create_org_with_assessments(
    db: Session,
    statuses: dict[str, str],
    default_status: str | None = None,
) -> list[RegulatoryControl]:
    db.add(Organization(id=ORG_ID, name="Scoring Test", slug="scoring-test"))
    controls = list(db.scalars(select(RegulatoryControl)))

    for control in controls:
        status = statuses.get(control.id, default_status)
        if status is None:
            continue
        db.add(
            ControlAssessment(
                id=f"assessment-{control.id}",
                org_id=ORG_ID,
                control_id=control.id,
                verification_status=status,
                regulatory_reference=f"{control.framework} · {control.clause}",
            )
        )

    db.flush()
    return controls


def test_score_uses_severity_weights_excludes_not_applicable_and_reports_coverage(test_db_session):
    db, _ = test_db_session
    controls = _create_org_with_assessments(
        db,
        {
            "DPDP-S5": "verified",
            "DPDP-S6": "partially_verified",
            "DPDP-S7": "unverified",
        },
        default_status="not_applicable",
    )
    weights = {control.id: control.weight for control in controls}
    total_weight = weights["DPDP-S5"] + weights["DPDP-S6"] + weights["DPDP-S7"]

    metrics = compute_org_metrics(db, ORG_ID)

    expected_score = round(
        100
        * (weights["DPDP-S5"] + weights["DPDP-S6"] * 0.5)
        / total_weight
    )
    expected_coverage = round(
        100 * (weights["DPDP-S5"] + weights["DPDP-S6"]) / total_weight
    )
    assert metrics["overallScore"] == expected_score
    assert metrics["evidenceCoverage"] == expected_coverage
    assert metrics["claimProofSummary"]["not_applicable"] == len(controls) - 3


def test_controls_without_assessments_are_unverified_and_block_complete_label(test_db_session):
    db, _ = test_db_session
    controls = _create_org_with_assessments(db, {"DPDP-S5": "verified"})
    total_weight = sum(control.weight for control in controls)
    verified_weight = next(control.weight for control in controls if control.id == "DPDP-S5")

    metrics = compute_org_metrics(db, ORG_ID)

    assert metrics["overallScore"] == round(100 * verified_weight / total_weight)
    assert metrics["claimProofSummary"]["unverified"] == len(controls) - 1
    assert metrics["evidenceCoverage"] == round(100 * verified_weight / total_weight)
    assert metrics["defconLabel"] != "Evidence complete"


def test_contradiction_is_scored_once_and_critical_contradiction_is_capped(test_db_session):
    db, _ = test_db_session
    _create_org_with_assessments(
        db,
        {"CERT-POC": "contradicted"},
        default_status="verified",
    )
    assessment = db.scalar(
        select(ControlAssessment).where(
            ControlAssessment.org_id == ORG_ID,
            ControlAssessment.control_id == "CERT-POC",
        )
    )
    control = db.get(RegulatoryControl, "CERT-POC")
    assert assessment is not None
    assert control is not None
    evidence = EvidenceArtifact(
        id="scoring-test-evidence",
        org_id=ORG_ID,
        control_id=control.id,
        original_filename="synthetic-evidence.json",
        storage_key="scoring-test/synthetic-evidence.json",
        content_type="application/json",
        file_format="json",
        size_bytes=1,
        sha256_hash="0" * 64,
    )
    db.add(evidence)
    assessment.latest_evidence_id = evidence.id
    db.add(
        DriftAlert(
            id="scoring-test-drift",
            org_id=ORG_ID,
            linked_control_id=control.id,
            linked_evidence_id=evidence.id,
            title="Synthetic evidence contradiction",
            source="Claim vs Proof",
            framework=control.framework,
            clause=control.clause,
            severity="high",
            category=control.category,
            description="Synthetic scoring test finding.",
        )
    )
    db.flush()
    controls = list(db.scalars(select(RegulatoryControl)))
    total_weight = sum(control.weight for control in controls)
    low_weight = next(control.weight for control in controls if control.id == "CERT-POC")

    metrics = compute_org_metrics(db, ORG_ID)

    assert metrics["overallScore"] == round(100 * (total_weight - low_weight) / total_weight)
    assert metrics["claimProofSummary"]["contradicted"] == 1
    assert metrics["openDrifts"] == 1
    assert metrics["defconLabel"] == "Mostly ready"


def test_critical_contradiction_caps_score_and_all_verified_is_evidence_complete(test_db_session):
    db, _ = test_db_session
    controls = _create_org_with_assessments(db, {}, default_status="verified")
    all_verified = compute_org_metrics(db, ORG_ID)
    assert all_verified["overallScore"] == 100
    assert all_verified["evidenceCoverage"] == 100
    assert all_verified["defconLabel"] == "Evidence complete"

    critical_control = next(control for control in controls if control.id == "DPDP-S8-5")
    assessment = db.scalar(
        select(ControlAssessment).where(
            ControlAssessment.org_id == ORG_ID,
            ControlAssessment.control_id == critical_control.id,
        )
    )
    assert assessment is not None
    assessment.verification_status = "contradicted"
    db.flush()

    metrics = compute_org_metrics(db, ORG_ID)

    assert metrics["overallScore"] <= 59
    assert metrics["defconLabel"] == "Critical gaps"
