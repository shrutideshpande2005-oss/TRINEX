from __future__ import annotations

from tests.conftest import register_and_headers


def test_auth_lifecycle_and_rbac(client):
    # Unauthenticated blocked
    assert client.get("/api/v1/assets").status_code == 401

    headers_a, session_a = register_and_headers(client, "Alpha Org", "admin@alpha-example.com")
    assert session_a["user"]["role"] == "admin"

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={"organization_name": "Alpha2", "full_name": "Dup User", "email": "admin@alpha-example.com", "password": "Password!123"},
    )
    assert dup.status_code == 409

    # Add a viewer member
    m = client.post(
        "/api/v1/orgs/members",
        headers=headers_a,
        json={"full_name": "Read Only", "email": "viewer@alpha-example.com", "password": "Password!123", "role": "viewer"},
    )
    assert m.status_code == 201

    # Login as viewer
    vlogin = client.post("/api/v1/auth/login", json={"email": "viewer@alpha-example.com", "password": "Password!123"})
    assert vlogin.status_code == 200
    vheaders = {"Authorization": f"Bearer {vlogin.json()['data']['accessToken']}"}

    # Viewer can read, CANNOT write
    assert client.get("/api/v1/assets", headers=vheaders).status_code == 200
    denied = client.post(
        "/api/v1/assets",
        headers=vheaders,
        json={
            "name": "Blocked DB",
            "systemType": "Database",
            "department": "IT",
            "sensitivity": "High",
            "residency": "India (Mumbai)",
        },
    )
    assert denied.status_code == 403

    # Tenant isolation
    headers_b, _ = register_and_headers(client, "Beta Org", "admin@beta-example.com")
    asset_res = client.post(
        "/api/v1/assets",
        headers=headers_a,
        json={
            "name": "Alpha KYC DB",
            "systemType": "Database",
            "department": "KYC",
            "sensitivity": "Critical",
            "residency": "India (Mumbai)",
        },
    )
    assert asset_res.status_code == 201
    aid = asset_res.json()["data"]["id"]
    assert client.get("/api/v1/assets", headers=headers_b).json()["data"] == []
    assert client.get(f"/api/v1/assets/{aid}", headers=headers_b).status_code == 404
