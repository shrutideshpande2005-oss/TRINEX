from __future__ import annotations

import hashlib
import re
import uuid
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

ALLOWED_EXTENSIONS = {".json", ".csv", ".yaml", ".yml", ".ini", ".conf", ".toml", ".txt"}
ALLOWED_FORMAT_BY_EXT = {
    ".json": "json",
    ".csv": "csv",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".ini": "ini",
    ".conf": "ini",
    ".toml": "toml",
    ".txt": "text",
}

_SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def sanitize_filename(raw_name: str | None) -> str:
    if not raw_name:
        return "evidence.txt"
    base = Path(raw_name).name  # strip any directory traversal
    base = _SAFE_NAME_RE.sub("_", base).strip("._")
    if not base:
        return "evidence.txt"
    return base[:160]


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


async def read_and_validate_evidence_upload(
    file: UploadFile,
    *,
    allowed_extensions: set[str] | None = None,
    max_bytes: int | None = None,
) -> Tuple[str, str, str, bytes, str]:
    """
    Validate and read uploaded evidence file safely.
    Returns (safe_filename, file_format, content_type, raw_bytes, sha256_hex).
    """
    settings = get_settings()
    safe_name = sanitize_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    permitted_extensions = allowed_extensions or ALLOWED_EXTENSIONS
    upload_limit = min(settings.max_evidence_bytes, max_bytes) if max_bytes is not None else settings.max_evidence_bytes

    if ext not in permitted_extensions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Unsupported evidence file type '{ext or 'none'}'. "
                f"Allowed formats: {', '.join(sorted(permitted_extensions))}"
            ),
        )

    chunks = []
    total = 0
    while True:
        chunk = await file.read(65536)
        if not chunk:
            break
        total += len(chunk)
        if total > upload_limit:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Evidence file exceeds maximum allowed size of {upload_limit // (1024 * 1024)} MB.",
            )
        chunks.append(chunk)

    raw = b"".join(chunks)
    if len(raw) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded evidence file is empty.",
        )

    # Guard against binary payloads disguised as text/config
    if b"\x00" in raw[:4096]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Binary files are not permitted for structured evidence validation.",
        )

    file_format = ALLOWED_FORMAT_BY_EXT[ext]
    content_type = (file.content_type or "application/octet-stream").split(";")[0].strip()
    digest = sha256_bytes(raw)
    return safe_name, file_format, content_type, raw, digest


def _storage_client():
    settings = get_settings()
    if not settings.supabase_url.startswith("https://") or not settings.supabase_service_role_key:
        raise HTTPException(503, "Private evidence storage is not configured.")
    from supabase import create_client
    return create_client(settings.supabase_url, settings.supabase_service_role_key).storage.from_(settings.supabase_storage_bucket)


def store_evidence_bytes(org_id: str, ext: str, raw: bytes) -> str:
    """Store evidence with a server-generated org-scoped key. No public URLs."""
    settings = get_settings()
    org_safe = _SAFE_NAME_RE.sub("_", org_id)
    key = f"{org_safe}/{uuid.uuid4().hex}{ext.lower()}"
    if settings.evidence_storage_backend == "supabase":
        try:
            _storage_client().upload(key, raw, {"content-type": "application/octet-stream", "upsert": "false"})
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(503, "Evidence storage unavailable; please retry.")
        return "supabase:" + key
    if settings.evidence_storage_backend != "local":
        raise HTTPException(503, "Unknown storage backend.")
    base_dir = settings.evidence_dir_path
    target_path = (base_dir / key).resolve()
    if base_dir not in target_path.parents:
        raise HTTPException(400, "Invalid storage key.")
    target_path.parent.mkdir(parents=True, exist_ok=True)
    with target_path.open("xb") as f:
        f.write(raw)
    target_path.chmod(0o600)
    return key


def read_evidence_bytes(storage_key: str) -> bytes | None:
    if storage_key.startswith("supabase:"):
        key = storage_key.removeprefix("supabase:")
        if not re.fullmatch(r"[a-zA-Z0-9._-]+/[a-f0-9]{32}\.[a-z]+", key):
            return None
        try:
            return _storage_client().download(key)
        except HTTPException:
            raise
        except Exception as exc:
            # Distinguish definite missing object from a transient provider failure.
            if str(getattr(exc, "status", "")) == "404" or str(getattr(exc, "status_code", "")) == "404":
                return None
            raise HTTPException(503, "Evidence storage unavailable; please retry.")
    base_dir = get_settings().evidence_dir_path
    target_path = (base_dir / storage_key).resolve()
    if base_dir not in target_path.parents or not target_path.is_file():
        return None
    return target_path.read_bytes()
