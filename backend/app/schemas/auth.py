from __future__ import annotations

from typing import Optional
from pydantic import EmailStr, Field, field_validator

from app.core.security import ROLES
from app.schemas.common import ApiModel


class RegisterRequest(ApiModel):
    organizationName: str = Field(..., alias="organization_name", min_length=2, max_length=160)
    fullName: str = Field(..., alias="full_name", min_length=2, max_length=140)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    industry: Optional[str] = Field(default=None, max_length=120)
    domain: Optional[str] = Field(default=None, max_length=160)


class LoginRequest(ApiModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(ApiModel):
    id: str
    orgId: str = Field(..., alias="org_id")
    email: str
    fullName: str = Field(..., alias="full_name")
    role: str
    isActive: bool = Field(..., alias="is_active")
    createdAt: str = Field(..., alias="created_at")
    lastLoginAt: Optional[str] = Field(default=None, alias="last_login_at")


class OrganizationOut(ApiModel):
    id: str
    name: str
    slug: str
    domain: Optional[str] = None
    industry: Optional[str] = None
    dpoName: Optional[str] = Field(default=None, alias="dpo_name")
    dpoEmail: Optional[str] = Field(default=None, alias="dpo_email")
    certInPocName: Optional[str] = Field(default=None, alias="cert_in_poc_name")
    certInPocEmail: Optional[str] = Field(default=None, alias="cert_in_poc_email")
    ntpReference: Optional[str] = Field(default=None, alias="ntp_reference")
    createdAt: str = Field(..., alias="created_at")
    updatedAt: str = Field(..., alias="updated_at")


class OrganizationUpdate(ApiModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    domain: Optional[str] = Field(default=None, max_length=160)
    industry: Optional[str] = Field(default=None, max_length=120)
    dpoName: Optional[str] = Field(default=None, alias="dpo_name", max_length=140)
    dpoEmail: Optional[str] = Field(default=None, alias="dpo_email", max_length=180)
    certInPocName: Optional[str] = Field(default=None, alias="cert_in_poc_name", max_length=140)
    certInPocEmail: Optional[str] = Field(default=None, alias="cert_in_poc_email", max_length=180)
    ntpReference: Optional[str] = Field(default=None, alias="ntp_reference", max_length=180)


class MemberCreateRequest(ApiModel):
    fullName: str = Field(..., alias="full_name", min_length=2, max_length=140)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="viewer")

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: str) -> str:
        if v not in ROLES:
            raise ValueError(f"Role must be one of: {', '.join(ROLES)}")
        return v


class MemberUpdateRequest(ApiModel):
    role: Optional[str] = None
    isActive: Optional[bool] = Field(default=None, alias="is_active")

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in ROLES:
            raise ValueError(f"Role must be one of: {', '.join(ROLES)}")
        return v


class AuthSessionOut(ApiModel):
    accessToken: str
    tokenType: str = "bearer"
    user: UserOut
    organization: OrganizationOut
