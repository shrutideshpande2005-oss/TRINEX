from __future__ import annotations

from app.services.pii_scanner import scan_indian_pii, validate_verhoeff


def test_verhoeff_valid_and_invalid():
    assert validate_verhoeff("4991 1866 5246") is True
    assert validate_verhoeff("2341 5678 9012") is False
    assert validate_verhoeff("123456789012") is False  # starts with 1
    assert validate_verhoeff("12345") is False


def test_scan_masks_all_indian_pii_and_never_flags_raw_persisted():
    sample = (
        "Aadhaar: 4991 1866 5246, bad: 2341 5678 9012, "
        "PAN: ABCDE1234F, Mobile: +91 98201 44512, "
        "UPI: user.demo@okicici, IFSC: HDFC0001248, Email: test@example.org"
    )
    result = scan_indian_pii(sample)
    assert result["rawPersisted"] is False
    assert result["verhoeffValidCount"] == 1
    assert result["verhoeffInvalidCount"] == 1
    assert result["riskScore"] > 50
    # Ensure raw sensitive identifiers do NOT appear in maskedText
    assert "4991 1866 5246" not in result["maskedText"]
    assert "ABCDE1234F" not in result["maskedText"]
    assert "98201 44512" not in result["maskedText"]
    assert "XXXX-XXXX-5246" in result["maskedText"]
