from __future__ import annotations

import json
from tests.conftest import register_and_headers


def test_empty_default_state_has_no_fabricated_metrics(client):
    headers, _ = register_and_headers(client, "Clean Start Org", "clean@example.org")
    summary = client.get("/api/v1/dashboard/summary", headers=headers).json()["data"]
    assert summary["hasData"] is False
    assert summary["overallScore"] is None
    assert summary["defconLabel"] == "Not assessed"
    assert summary["evidenceCoverage"] == 0
    assert summary["openDrifts"] == 0
    history = client.get("/api/v1/dashboard/history", headers=headers).json()["data"]
    assert history == []


def test_core_modules_persistence_drift_and_claim_vs_proof_e2e(client):
    headers, _ = register_and_headers(client, "Test Corp India", "dpo@testcorp.in")

    # 1. Create unencrypted asset -> triggers automated drift detection + readiness snapshot
    a = client.post(
        "/api/v1/assets",
        headers=headers,
        json={
            "name": "Prod Loan Docs",
            "systemType": "Object Storage",
            "department": "Lending",
            "recordCount": 50000,
            "piiCategories": ["PAN", "Aadhaar"],
            "sensitivity": "Critical",
            "residency": "India (Mumbai)",
            "encrypted": False,
            "consentMapped": True,
            "ntpSynced": True,
            "logsInIndia180d": False,
        },
    )
    assert a.status_code == 201

    drifts = client.get("/api/v1/drifts", headers=headers).json()["data"]
    assert len(drifts) >= 2  # unencrypted + logs gap
    assert all(not d["isSimulated"] for d in drifts)

    # 2. Scanner persists masked summary only
    raw_secret_pan = "ABCDE9999Z"
    scan_res = client.post(
        "/api/v1/scanner/scan",
        headers=headers,
        json={"text": f"PAN={raw_secret_pan} Aadhaar=4991 1866 5246", "sourceLabel": "API Test"},
    )
    assert scan_res.status_code == 200
    assert scan_res.json()["data"]["rawPersisted"] is False
    hist = client.get("/api/v1/scanner/history", headers=headers).json()["data"]
    assert len(hist) == 1
    assert raw_secret_pan not in hist[0]["maskedExcerpt"]
    assert "4991 1866 5246" not in hist[0]["maskedExcerpt"]

    # 3. Simulated incident drill cannot be marked externally verified filing
    drill = client.post("/api/v1/incidents/drill", headers=headers)
    assert drill.status_code == 201
    drill_id = drill.json()["data"]["id"]
    assert drill.json()["data"]["isSimulated"] is True
    bad_filing = client.post(
        f"/api/v1/incidents/{drill_id}/filing",
        headers=headers,
        json={"filingStatus": "submitted_verified", "certInFilingRef": "FAKE-123", "externalVerified": True},
    )
    assert bad_filing.status_code == 400

    # 4. Claim vs Proof contradiction raises drift alert + SHA-256 integrity check + append-only history
    claim = client.put(
        "/api/v1/claim-proof/DPDP-S8-5/claim",
        headers=headers,
        json={"organizationalClaim": "All production storage buckets use KMS encryption.", "claimStatus": "compliant"},
    )
    assert claim.status_code == 200

    bad_cfg = json.dumps({"encrypted": False, "sse_algorithm": "none", "public_access_blocked": False}).encode()
    up = client.post(
        "/api/v1/claim-proof/DPDP-S8-5/evidence",
        headers=headers,
        files={"file": ("s3-audit.json", bad_cfg, "application/json")},
    )
    assert up.status_code == 201
    cp_data = up.json()["data"]
    assert cp_data["verificationStatus"] == "contradicted"
    assert cp_data["latestEvidence"]["authenticityStatus"] == "unverified_self_submitted"
    ev_id = cp_data["latestEvidence"]["id"]

    # Verify integrity check endpoint
    integ = client.get(f"/api/v1/claim-proof/evidence/{ev_id}/verify-integrity", headers=headers)
    assert integ.status_code == 200
    assert integ.json()["data"]["integrityValid"] is True
    assert integ.json()["data"]["integrityStatus"] == "integrity_verified"
    assert integ.json()["data"]["authenticityStatus"] == "unverified_self_submitted"

    # Append-only history has claim_updated + evidence_uploaded
    cp_hist = client.get("/api/v1/claim-proof/DPDP-S8-5/history", headers=headers).json()["data"]
    assert len(cp_hist) == 2

    # Drift radar now includes contradiction drift
    drifts_after = client.get("/api/v1/drifts", headers=headers).json()["data"]
    assert any(d["linkedEvidenceId"] == ev_id for d in drifts_after)

    # 5. Remediating drift does NOT falsely claim external remediation verified
    target_id = drifts_after[0]["id"]
    rem = client.post(f"/api/v1/drifts/{target_id}/remediate", headers=headers, json={})
    assert rem.status_code == 200
    assert rem.json()["data"]["remediationStatus"] == "internal_pending_external_verification"
    assert rem.json()["data"]["externalVerified"] is False

    # 6. Reports & Oracle live query
    dossier = client.get("/api/v1/reports/dossier", headers=headers).json()["data"]
    assert dossier["entity"] == "Test Corp India"
    assert len(dossier["snapshotSha256"]) == 64

    oracle = client.post("/api/v1/oracle/query", headers=headers, json={"query": "Show Claim vs Proof contradictions"}).json()["data"]
    assert "Contradicted" in oracle["title"]

    # Audit log chain check
    logs = client.get("/api/v1/audit", headers=headers).json()["data"]
    assert len(logs) >= 5


def test_scan_history_never_stores_unrecognized_free_text(client):
    headers, _ = register_and_headers(client, "Privacy Test", "scanprivacy@example.org")
    assert client.post("/api/v1/scanner/scan", headers=headers,
        json={"text":"Synthetic Person, Example Road", "sourceLabel":"Test sensitive label"}).status_code == 200
    history = client.get("/api/v1/scanner/history", headers=headers).json()["data"]
    assert history[0]["maskedExcerpt"] == ""
    assert history[0]["payloadSha256"] == ""
    assert history[0]["sourceLabel"] == "Interactive Scanner"
