from __future__ import annotations

import json

import pytest

from tests.conftest import register_and_headers


@pytest.mark.parametrize(
    ("filename", "content", "content_type", "expected_type", "expected_line", "expected_column"),
    [
        ("synthetic.csv", b"name,pan\nDemo,ABCDE1234F\n", "text/csv", "csv", 2, 6),
        ("synthetic.json", b'{"pan":"ABCDE1234F"}', "application/json", "json", 1, 9),
        ("synthetic.txt", b"sample\nPAN=ABCDE1234F", "text/plain", "txt", 2, 5),
    ],
)
def test_scanner_upload_returns_masked_type_count_and_location(
    client, filename, content, content_type, expected_type, expected_line, expected_column
):
    headers, _ = register_and_headers(client, f"Scanner {expected_type}", f"scanner-{expected_type}@example.org")
    response = client.post(
        "/api/v1/scanner/scan-file",
        headers=headers,
        files={"file": (filename, content, content_type)},
    )

    assert response.status_code == 200, response.text
    result = response.json()["data"]
    assert result["fileType"] == expected_type
    assert result["totalFindings"] == 1
    assert result["countsByType"] == {"PAN Card": 1}
    assert result["findings"][0]["type"] == "PAN Card"
    assert result["findings"][0]["masked"] == "ABXXXXX34F"
    assert result["findings"][0]["line"] == expected_line
    assert result["findings"][0]["column"] == expected_column
    assert result["rawPersisted"] is False
    assert "ABCDE1234F" not in json.dumps(result)

    history = client.get("/api/v1/scanner/history", headers=headers).json()["data"]
    assert len(history) == 1
    assert history[0]["sourceLabel"] == f"File upload ({expected_type.upper()})"
    assert history[0]["totalFindings"] == 1
    assert history[0]["maskedExcerpt"] == ""


@pytest.mark.parametrize(
    ("filename", "content", "expected_status"),
    [
        ("payload.xlsx", b"synthetic", 400),
        ("payload.txt", b"\xff\xfe", 400),
        ("payload.txt", b"x" * (5 * 1024 * 1024 + 1), 413),
    ],
)
def test_scanner_upload_rejects_unsupported_encoding_and_oversized_files(
    client, filename, content, expected_status
):
    headers, _ = register_and_headers(client, "Scanner Upload Validation", f"scanner-validation-{expected_status}-{filename.split('.')[-1]}@example.org")
    response = client.post(
        "/api/v1/scanner/scan-file",
        headers=headers,
        files={"file": (filename, content, "application/octet-stream")},
    )

    assert response.status_code == expected_status


def test_scanner_file_history_is_organization_scoped(client):
    owner_headers, _ = register_and_headers(client, "Scanner Tenant One", "scanner-tenant-one@example.org")
    other_headers, _ = register_and_headers(client, "Scanner Tenant Two", "scanner-tenant-two@example.org")
    uploaded = client.post(
        "/api/v1/scanner/scan-file",
        headers=owner_headers,
        files={"file": ("sample.txt", b"synthetic test", "text/plain")},
    )
    assert uploaded.status_code == 200

    other_history = client.get("/api/v1/scanner/history", headers=other_headers)
    assert other_history.status_code == 200
    assert other_history.json()["data"] == []
