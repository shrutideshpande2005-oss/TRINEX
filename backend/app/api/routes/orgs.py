from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.api.routes.auth import _serialize_org, _serialize_user
from app.core.ids import new_id
from app.core.security import ADMIN_ROLES, hash_password
from app.db.models import Organization, User
from app.db.session import get_db
from app.schemas.auth import (
    MemberCreateRequest,
    MemberUpdateRequest,
    OrganizationOut,
    OrganizationUpdate,
    UserOut,
)
from app.schemas.common import ApiResponse
from app.services.audit import record_audit_event

router = APIRouter(prefix="/orgs", tags=["Organizations & Users"])


@router.get("/current", response_model=ApiResponse[OrganizationOut])
def get_org(org: Organization = Depends(get_current_org)):
    return ApiResponse(data=_serialize_org(org))


@router.patch("/current", response_model=ApiResponse[OrganizationOut])
def update_org(
    payload: OrganizationUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(("admin", "dpo"))),
    db: Session = Depends(get_db),
):
    updates = payload.model_dump(exclude_unset=True)
    field_map = {
        "name": "name",
        "domain": "domain",
        "industry": "industry",
        "dpoName": "dpo_name",
        "dpoEmail": "dpo_email",
        "certInPocName": "cert_in_poc_name",
        "certInPocEmail": "cert_in_poc_email",
        "ntpReference": "ntp_reference",
    }
    changed = {}
    for k, v in updates.items():
        col = field_map[k]
        setattr(org, col, v)
        changed[k] = v

    record_audit_event(
        db,
        org_id=org.id,
        actor=user,
        action="org.updated",
        resource_type="organization",
        resource_id=org.id,
        details=changed,
    )
    db.commit()
    db.refresh(org)
    return ApiResponse(data=_serialize_org(org), message="Organization profile updated.")


@router.get("/members", response_model=ApiResponse[List[UserOut]])
def list_members(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    members = list(db.scalars(select(User).where(User.org_id == org.id).order_by(User.created_at)))
    return ApiResponse(data=[_serialize_user(m) for m in members])


@router.post("/members", response_model=ApiResponse[UserOut], status_code=status.HTTP_201_CREATED)
def create_member(
    payload: MemberCreateRequest,
    org: Organization = Depends(get_current_org),
    actor: User = Depends(require_roles(ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.")

    member = User(
        id=new_id("USR"),
        org_id=org.id,
        email=email,
        full_name=payload.fullName.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(member)
    record_audit_event(
        db,
        org_id=org.id,
        actor=actor,
        action="member.created",
        resource_type="user",
        resource_id=member.id,
        details={"email": member.email, "role": member.role},
    )
    db.commit()
    db.refresh(member)
    return ApiResponse(data=_serialize_user(member), message="Team member added.")


@router.patch("/members/{member_id}", response_model=ApiResponse[UserOut])
def update_member(
    member_id: str,
    payload: MemberUpdateRequest,
    org: Organization = Depends(get_current_org),
    actor: User = Depends(require_roles(ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    member = db.execute(select(User).where(User.id == member_id, User.org_id == org.id)).scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")
    if member.id == actor.id and payload.isActive is False:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own account.")

    if payload.role is not None:
        member.role = payload.role
    if payload.isActive is not None:
        member.is_active = payload.isActive

    record_audit_event(
        db,
        org_id=org.id,
        actor=actor,
        action="member.updated",
        resource_type="user",
        resource_id=member.id,
        details=payload.model_dump(exclude_unset=True),
    )
    db.commit()
    db.refresh(member)
    return ApiResponse(data=_serialize_user(member), message="Member updated.")
