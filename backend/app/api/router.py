from __future__ import annotations

from fastapi import APIRouter

from app.api.routes import (
    assets,
    audit,
    auth,
    claim_proof,
    consents,
    controls,
    dashboard,
    drifts,
    dsrs,
    health,
    incidents,
    lineage,
    oracle,
    orgs,
    reports,
    scanner,
    vendors,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(orgs.router)
api_router.include_router(dashboard.router)
api_router.include_router(assets.router)
api_router.include_router(scanner.router)
api_router.include_router(lineage.router)
api_router.include_router(consents.router)
api_router.include_router(dsrs.router)
api_router.include_router(vendors.router)
api_router.include_router(drifts.router)
api_router.include_router(incidents.router)
api_router.include_router(controls.router)
api_router.include_router(claim_proof.router)
api_router.include_router(audit.router)
api_router.include_router(reports.router)
api_router.include_router(oracle.router)
