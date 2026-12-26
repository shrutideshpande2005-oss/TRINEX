from __future__ import annotations

from datetime import timedelta
from typing import Any, Dict

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError

from app.core.config import get_settings
from app.core.ids import utcnow

_hasher = PasswordHasher(time_cost=2, memory_cost=32768, parallelism=2)

# Role hierarchy & allowed values
ROLES = ("admin", "dpo", "security_engineer", "auditor", "viewer")
WRITE_ROLES = ("admin", "dpo", "security_engineer")
ADMIN_ROLES = ("admin",)
GOVERNANCE_ROLES = ("admin", "dpo", "security_engineer", "auditor")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(
    subject: str,
    org_id: str,
    role: str,
    email: str,
    expires_delta: timedelta | None = None,
) -> str:
    settings = get_settings()
    now = utcnow()
    expire = now + (expires_delta or timedelta(minutes=settings.access_token_expire_minutes))
    payload: Dict[str, Any] = {
        "sub": subject,
        "org_id": org_id,
        "role": role,
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "iss": "pramaanix-zero",
    }
    return jwt.encode(payload, settings.effective_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    return jwt.decode(
        token,
        settings.effective_secret_key,
        algorithms=[settings.jwt_algorithm],
        issuer="pramaanix-zero",
    )
