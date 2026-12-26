"""Idempotently seed the public statutory DPDP 2023 & CERT-In 2022 regulatory controls catalog.

Usage:
    cd backend
    python -m scripts.seed_catalog
"""
from __future__ import annotations

from app.db.session import SessionLocal
from app.services.catalog import seed_regulatory_catalog


def main() -> None:
    db = SessionLocal()
    try:
        inserted = seed_regulatory_catalog(db)
        print(f"Statutory regulatory catalog synced ({inserted} newly inserted).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
