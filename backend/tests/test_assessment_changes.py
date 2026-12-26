from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import ControlAssessment, Organization, RegulatoryControl, Vendor
from app.services.compliance_engine import get_readiness_assessment_changes, record_readiness_snapshot


ORG_ID = "assessment-changes-org"


def _record_snapshot(db: Session, reason: str) -> None:
    record_readiness_snapshot(db, ORG_ID, reason=reason)
    db.flush()


def test_assessment_comparison_tracks_control_transitions_and_new_vendor_risks(test_db_session):
    db, _ = test_db_session
    db.add(Organization(id=ORG_ID, name="Assessment Changes", slug="assessment-changes"))
    control = db.scalar(select(RegulatoryControl).where(RegulatoryControl.id == "DPDP-S7"))
    assert control is not None
    assessment = ControlAssessment(
        id="assessment-changes-control",
        org_id=ORG_ID,
        control_id=control.id,
        verification_status="verified",
        regulatory_reference=f"{control.framework} - {control.clause}",
    )
    db.add(assessment)
    db.flush()

    _record_snapshot(db, "baseline")

    assessment.verification_status = "contradicted"
    vendor = Vendor(
        id="assessment-changes-vendor",
        org_id=ORG_ID,
        name="Synthetic Processor",
        category="Processor",
        country="India",
        data_shared=[],
        principals_impacted=0,
        dpa_signed=False,
        breach_sla_hours=48,
        cert_status="Expired",
        residency_compliant=False,
        sub_processor_count=0,
        dpdp_section="Sec 8(2)",
        offboarding_flagged=False,
    )
    db.add(vendor)
    db.flush()
    _record_snapshot(db, "new_findings")

    changes = get_readiness_assessment_changes(db, ORG_ID)
    assert changes["hasPreviousAssessment"] is True
    assert changes["scoreChange"] is not None
    assert [item["id"] for item in changes["newlyFailed"]] == ["DPDP-S7", "DPDP-S8-2"]
    assert changes["newlyFixed"] == []
    assert [item["id"] for item in changes["newVendorRisks"]] == [vendor.id]

    assessment.verification_status = "verified"
    vendor.offboarding_flagged = True
    db.flush()
    _record_snapshot(db, "fixed_findings")

    changes = get_readiness_assessment_changes(db, ORG_ID)
    assert changes["newlyFailed"] == []
    assert [item["id"] for item in changes["newlyFixed"]] == ["DPDP-S7", "DPDP-S8-2"]
    assert changes["newVendorRisks"] == []
