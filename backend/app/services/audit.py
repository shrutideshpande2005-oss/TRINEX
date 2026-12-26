from __future__ import annotations

import hashlib
import json
from typing import Any, Dict, Optional

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.ids import new_id, utcnow
from app.db.models import AuditLog, ClaimProofHistory, Organization, User


def _hash_entry(payload: Dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def record_audit_event(
    db: Session,
    *,
    org_id: str,
    action: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    actor: Optional[User] = None,
    is_simulated: bool = False,
) -> AuditLog:
    """Append an immutable, SHA-256 hash-chained audit entry."""
    db.execute(select(Organization.id).where(Organization.id == org_id).with_for_update()).scalar_one()
    db.flush()
    last = db.execute(
        select(AuditLog.entry_hash)
        .where(AuditLog.org_id == org_id)
        .order_by(desc(AuditLog.created_at), desc(AuditLog.id))
        .limit(1)
    ).scalar_one_or_none()
    prev_hash = last or "GENESIS"
    now = utcnow()
    entry_id = new_id("AUD")
    safe_details = details or {}

    entry_hash = _hash_entry(
        {
            "id": entry_id,
            "org_id": org_id,
            "actor_id": actor.id if actor else None,
            "action": action,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "details": safe_details,
            "is_simulated": is_simulated,
            "prev_hash": prev_hash,
            "created_at": now.isoformat(),
        }
    )

    row = AuditLog(
        id=entry_id,
        org_id=org_id,
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else None,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        details=safe_details,
        is_simulated=is_simulated,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
        created_at=now,
    )
    db.add(row)
    return row


def append_claim_proof_history(
    db: Session,
    *,
    org_id: str,
    control_id: str,
    event_type: str,
    previous_status: Optional[str],
    new_status: str,
    claim_snapshot: str,
    validation_snapshot: Dict[str, Any],
    sha256_fingerprint: Optional[str] = None,
    evidence_id: Optional[str] = None,
    actor: Optional[User] = None,
) -> ClaimProofHistory:
    """Append an immutable, hash-chained entry to Claim vs Proof history."""
    db.execute(select(Organization.id).where(Organization.id == org_id).with_for_update()).scalar_one()
    db.flush()
    last = db.execute(
        select(ClaimProofHistory.entry_hash)
        .where(ClaimProofHistory.org_id == org_id, ClaimProofHistory.control_id == control_id)
        .order_by(desc(ClaimProofHistory.created_at), desc(ClaimProofHistory.id))
        .limit(1)
    ).scalar_one_or_none()
    prev_hash = last or "GENESIS"
    now = utcnow()
    entry_id = new_id("CPH")

    entry_hash = _hash_entry(
        {
            "id": entry_id,
            "org_id": org_id,
            "control_id": control_id,
            "evidence_id": evidence_id,
            "event_type": event_type,
            "previous_status": previous_status,
            "new_status": new_status,
            "claim_snapshot": claim_snapshot,
            "validation_snapshot": validation_snapshot,
            "sha256_fingerprint": sha256_fingerprint,
            "actor_id": actor.id if actor else None,
            "prev_entry_hash": prev_hash,
            "created_at": now.isoformat(),
        }
    )

    row = ClaimProofHistory(
        id=entry_id,
        org_id=org_id,
        control_id=control_id,
        evidence_id=evidence_id,
        event_type=event_type,
        previous_status=previous_status,
        new_status=new_status,
        claim_snapshot=claim_snapshot,
        validation_snapshot=validation_snapshot,
        sha256_fingerprint=sha256_fingerprint,
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else None,
        prev_entry_hash=prev_hash,
        entry_hash=entry_hash,
        created_at=now,
    )
    db.add(row)
    return row
