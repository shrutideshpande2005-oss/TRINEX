from __future__ import annotations

import hashlib

import pytest

from tests.conftest import register_and_headers


def _create_erasure_request(client, headers):
    response = client.post(
        "/api/v1/dsrs",
        headers=headers,
        json={
            "principalMasked": "DP-***42A",
            "name": "Synthetic principal",
            "type": "Erasure",
            "channel": "Web Portal",
            "slaHours": 72,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]["id"]


def _upload_proof(client, headers, dsr_id, proof_type, filename="synthetic-proof.json"):
    proof_bytes = b'{"deleted":true,"record_count":0,"source":"synthetic-test"}'
    response = client.post(
        f"/api/v1/dsrs/{dsr_id}/resolve-with-proof",
        headers=headers,
        data={"proof_type": proof_type},
        files={"file": (filename, proof_bytes, "application/json")},
    )
    return response, proof_bytes


def test_erasure_cannot_be_resolved_without_proof(client):
    headers, _ = register_and_headers(client, "Erasure Org", "erasure@example.org")
    dsr_id = _create_erasure_request(client, headers)

    direct_resolution = client.patch(
        f"/api/v1/dsrs/{dsr_id}",
        headers=headers,
        json={"status": "resolved"},
    )
    assert direct_resolution.status_code == 400

    assert client.post(f"/api/v1/dsrs/{dsr_id}/advance", headers=headers).json()["data"]["status"] == "in_progress"
    assert client.post(f"/api/v1/dsrs/{dsr_id}/advance", headers=headers).json()["data"]["status"] == "cascading"
    blocked_advance = client.post(f"/api/v1/dsrs/{dsr_id}/advance", headers=headers)
    assert blocked_advance.status_code == 400


@pytest.mark.parametrize("proof_type", ["rescan", "deletion_record"])
def test_erasure_resolution_saves_proof_hash_reviewer_and_audit_event(client, proof_type):
    headers, _ = register_and_headers(client, "Proof Org", f"{proof_type}@example.org")
    dsr_id = _create_erasure_request(client, headers)

    response, proof_bytes = _upload_proof(client, headers, dsr_id, proof_type)

    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["status"] == "resolved"
    assert data["erasureProofSha256"] == hashlib.sha256(proof_bytes).hexdigest()
    assert data["erasureProofType"] == proof_type
    assert data["erasureProofReviewer"] == f"{proof_type}@example.org"
    assert data["erasureProofReviewedAt"]
    assert data["erasureProofLabel"] == "self-submitted evidence"
    assert proof_bytes.decode() not in response.text

    listed = client.get("/api/v1/dsrs", headers=headers).json()["data"]
    saved_request = next(row for row in listed if row["id"] == dsr_id)
    assert saved_request["erasureProofSha256"] == data["erasureProofSha256"]

    audit_rows = client.get("/api/v1/audit", headers=headers).json()["data"]
    proof_event = next(row for row in audit_rows if row["action"] == "dsr.erasure_resolved_with_proof")
    assert proof_event["resourceId"] == dsr_id
    assert proof_event["actorEmail"] == f"{proof_type}@example.org"
    assert proof_event["details"]["proofSha256"] == data["erasureProofSha256"]


def test_erasure_proof_requires_supported_type_and_file(client):
    headers, _ = register_and_headers(client, "Proof Validation Org", "proof-validation@example.org")
    dsr_id = _create_erasure_request(client, headers)

    invalid_type = client.post(
        f"/api/v1/dsrs/{dsr_id}/resolve-with-proof",
        headers=headers,
        data={"proof_type": "screenshot"},
        files={"file": ("proof.json", b"{}", "application/json")},
    )
    assert invalid_type.status_code == 400

    unsupported_file = client.post(
        f"/api/v1/dsrs/{dsr_id}/resolve-with-proof",
        headers=headers,
        data={"proof_type": "rescan"},
        files={"file": ("proof.exe", b"not allowed", "application/octet-stream")},
    )
    assert unsupported_file.status_code == 400


def test_erasure_proof_lookup_is_organization_scoped(client):
    owner_headers, _ = register_and_headers(client, "Proof Owner Org", "proof-owner@example.org")
    dsr_id = _create_erasure_request(client, owner_headers)
    other_headers, _ = register_and_headers(client, "Other Proof Org", "other-proof@example.org")

    response, _ = _upload_proof(client, other_headers, dsr_id, "rescan")

    assert response.status_code == 404
    owner_rows = client.get("/api/v1/dsrs", headers=owner_headers).json()["data"]
    assert next(row for row in owner_rows if row["id"] == dsr_id)["status"] == "pending"
