from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_env: str = "development"
    app_name: str = "PRAMAANIX API"
    api_v1_prefix: str = "/api/v1"

    # Must be set explicitly via DATABASE_URL in production/Supabase deployments.
    # For local dev without Postgres credentials configured yet, user can explicitly set sqlite:///./pramaanix_dev.db.
    database_url: str = "sqlite:///./pramaanix_dev.db"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "pramaanix-evidence"

    # Ephemeral secret generated if unset in development/test; production MUST set SECRET_KEY.
    secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480
    cookie_name: str = "pramaanix_access_token"
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    evidence_storage_backend: str = "local"  # local or supabase
    evidence_storage_dir: str = "./storage/evidence"
    max_evidence_bytes: int = 5 * 1024 * 1024  # 5 MB

    auto_create_schema: bool = False
    auto_seed_catalog: bool = True

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_url(cls, v: str) -> str:
        if isinstance(v, str):
            val = v.strip()
            if val.startswith("postgres://"):
                return val.replace("postgres://", "postgresql+psycopg://", 1)
            if val.startswith("postgresql://") and "+psycopg" not in val:
                return val.replace("postgresql://", "postgresql+psycopg://", 1)
            return val
        return v

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def effective_secret_key(self) -> str:
        if self.secret_key and self.secret_key != "CHANGE_ME_GENERATE_A_LONG_RANDOM_SECRET_KEY":
            if self.app_env.lower() == "production" and len(self.secret_key) < 32:
                raise RuntimeError("Production SECRET_KEY must be at least 32 characters.")
            return self.secret_key
        if self.app_env.lower() == "production":
            raise RuntimeError("SECRET_KEY environment variable must be set in production.")
        return _DEV_EPHEMERAL_SECRET

    @property
    def evidence_dir_path(self) -> Path:
        p = Path(self.evidence_storage_dir).resolve()
        p.mkdir(parents=True, exist_ok=True)
        return p


_DEV_EPHEMERAL_SECRET = secrets.token_urlsafe(48)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
