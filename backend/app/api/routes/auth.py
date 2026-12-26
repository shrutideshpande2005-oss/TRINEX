from __future__ import annotations

import re
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.core.config import get_settings
from app.core.ids import iso_utc, new_id, utcnow
from app.core.security import create_access_token, hash_password, verify_password
from app.db.models import Organization, User
from app.db.session import get_db
from app.schemas.auth import AuthSessionOut, LoginRequest, OrganizationOut, RegisterRequest, UserOut
from app.schemas.common import ApiResponse
from app.services.audit import record_audit_event

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "org"
    return f"{base[:48]}-{new_id('S').split('-')[-1][:6].lower()}"


def _serialize_user(u: User) -> UserOut:
    return UserOut(
        id=u.id,
        org_id=u.org_id,
        email=u.email,
        full_name=u.full_name,
        role=u.role,
        is_active=u.is_active,
        created_at=iso_utc(u.created_at) or "",
        last_login_at=iso_utc(u.last_login_at),
    )


def _serialize_org(o: Organization) -> OrganizationOut:
    return OrganizationOut(
        id=o.id,
        name=o.name,
        slug=o.slug,
        domain=o.domain,
        industry=o.industry,
        dpo_name=o.dpo_name,
        dpo_email=o.dpo_email,
        cert_in_poc_name=o.cert_in_poc_name,
        cert_in_poc_email=o.cert_in_poc_email,
        ntp_reference=o.ntp_reference,
        created_at=iso_utc(o.created_at) or "",
        updated_at=iso_utc(o.updated_at) or "",
    )


def _set_auth_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )


@router.post("/register", response_model=ApiResponse[AuthSessionOut], status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    org = Organization(
        id=new_id("ORG"),
        name=payload.organizationName.strip(),
        slug=_slugify(payload.organizationName),
        domain=payload.domain.strip() if payload.domain else None,
        industry=payload.industry.strip() if payload.industry else None,
    )
    db.add(org)
    db.flush()

    user = User(
        id=new_id("USR"),
        org_id=org.id,
        email=email,
        full_name=payload.fullName.strip(),
        password_hash=hash_password(payload.password),
        role="admin",
        is_active=True,
        last_login_at=utcnow(),
    )
    db.add(user)
    db.flush()

    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="org.registered",
        resource_type="organization",
        resource_id=org.id,
        details={"organizationName": org.name, "adminEmail": user.email},
    )
    db.commit()
    db.refresh(org)
    db.refresh(user)

    token = create_access_token(user.id, org.id, user.role, user.email)
    _set_auth_cookie(response, token)
    return ApiResponse(
        data=AuthSessionOut(
            accessToken=token,
            user=_serialize_user(user),
            organization=_serialize_org(org),
        ),
        message="Organization workspace created.",
    )


@router.post("/login", response_model=ApiResponse[AuthSessionOut])
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated. Contact your organization administrator.",
        )

    user.last_login_at = utcnow()
    org = db.get(Organization, user.org_id)
    if org is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")

    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="auth.login",
        resource_type="user",
        resource_id=user.id,
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, org.id, user.role, user.email)
    _set_auth_cookie(response, token)
    return ApiResponse(
        data=AuthSessionOut(
            accessToken=token,
            user=_serialize_user(user),
            organization=_serialize_org(org),
        ),
        message="Signed in successfully.",
    )


@router.post("/logout")
def logout(response: Response):
    settings = get_settings()
    response.delete_cookie(key=settings.cookie_name, path="/", secure=settings.cookie_secure, httponly=True, samesite=settings.cookie_samesite)
    return {"ok": True, "message": "Signed out."}


@router.get("/me", response_model=ApiResponse[dict])
def me(
    user: User = Depends(get_current_user),
    org: Organization = Depends(get_current_org),
):
    return ApiResponse(
        data={
            "user": _serialize_user(user).model_dump(),
            "organization": _serialize_org(org).model_dump(),
        }
    )
