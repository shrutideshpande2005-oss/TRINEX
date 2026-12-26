from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user, require_roles
from app.core.ids import new_id
from app.core.security import WRITE_ROLES
from app.db.models import FlowEdge, FlowNode, Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse, MessageResponse
from app.schemas.governance import (
    FlowEdgeCreate,
    FlowEdgeOut,
    FlowEdgeUpdate,
    FlowNodeCreate,
    FlowNodeOut,
    FlowNodeUpdate,
    LineageOut,
)
from app.services.audit import record_audit_event
from app.services.compliance_engine import record_readiness_snapshot

router = APIRouter(prefix="/lineage", tags=["Data Lineage"])


def _ser_node(n: FlowNode) -> FlowNodeOut:
    return FlowNodeOut(
        id=n.id,
        label=n.label,
        sublabel=n.sublabel,
        tier=n.tier,
        x=n.x,
        y=n.y,
        encrypted=n.encrypted,
        consentBound=n.consent_bound,
        residency=n.residency,
        piiCount=n.pii_count,
        ntpSynced=n.ntp_synced,
    )


def _ser_edge(e: FlowEdge) -> FlowEdgeOut:
    return FlowEdgeOut(
        id=e.id,
        **{
            "from": e.from_node_id,
            "to": e.to_node_id,
            "label": e.label,
            "encrypted": e.encrypted,
            "consentVerified": e.consent_verified,
            "crossBorder": e.cross_border,
            "driftFlag": e.drift_flag,
        },
    )


@router.get("", response_model=ApiResponse[LineageOut])
def get_lineage(
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nodes = list(db.scalars(select(FlowNode).where(FlowNode.org_id == org.id).order_by(FlowNode.created_at)))
    edges = list(db.scalars(select(FlowEdge).where(FlowEdge.org_id == org.id).order_by(FlowEdge.created_at)))
    return ApiResponse(data=LineageOut(nodes=[_ser_node(n) for n in nodes], edges=[_ser_edge(e) for e in edges]))


@router.post("/nodes", response_model=ApiResponse[FlowNodeOut], status_code=status.HTTP_201_CREATED)
def create_node(
    payload: FlowNodeCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    n = FlowNode(
        id=new_id("NOD"),
        org_id=org.id,
        label=payload.label.strip(),
        sublabel=payload.sublabel.strip(),
        tier=payload.tier,
        x=payload.x,
        y=payload.y,
        encrypted=payload.encrypted,
        consent_bound=payload.consentBound,
        residency=payload.residency,
        pii_count=payload.piiCount,
        ntp_synced=payload.ntpSynced,
    )
    db.add(n)
    db.flush()
    record_audit_event(db, org_id=org.id, actor=user, action="lineage.node_created", resource_type="flow_node", resource_id=n.id, details={"label": n.label})
    db.commit()
    db.refresh(n)
    return ApiResponse(data=_ser_node(n), message="Lineage node created.")


@router.patch("/nodes/{node_id}", response_model=ApiResponse[FlowNodeOut])
def update_node(
    node_id: str,
    payload: FlowNodeUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    n = db.execute(select(FlowNode).where(FlowNode.id == node_id, FlowNode.org_id == org.id)).scalar_one_or_none()
    if n is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flow node not found.")
    mapping = {
        "label": "label",
        "sublabel": "sublabel",
        "x": "x",
        "y": "y",
        "encrypted": "encrypted",
        "consentBound": "consent_bound",
        "residency": "residency",
        "piiCount": "pii_count",
        "ntpSynced": "ntp_synced",
    }
    updates = payload.model_dump(exclude_unset=True)
    for k, val in updates.items():
        setattr(n, mapping[k], val)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="lineage_node_updated")
    record_audit_event(db, org_id=org.id, actor=user, action="lineage.node_updated", resource_type="flow_node", resource_id=n.id, details=updates)
    db.commit()
    db.refresh(n)
    return ApiResponse(data=_ser_node(n), message="Lineage node updated.")


@router.delete("/nodes/{node_id}", response_model=MessageResponse)
def delete_node(
    node_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    n = db.execute(select(FlowNode).where(FlowNode.id == node_id, FlowNode.org_id == org.id)).scalar_one_or_none()
    if n is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flow node not found.")
    db.delete(n)
    record_audit_event(db, org_id=org.id, actor=user, action="lineage.node_deleted", resource_type="flow_node", resource_id=node_id)
    db.commit()
    return MessageResponse(message="Lineage node deleted.")


@router.post("/edges", response_model=ApiResponse[FlowEdgeOut], status_code=status.HTTP_201_CREATED)
def create_edge(
    payload: FlowEdgeCreate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    src = db.execute(select(FlowNode).where(FlowNode.id == payload.fromNode, FlowNode.org_id == org.id)).scalar_one_or_none()
    dst = db.execute(select(FlowNode).where(FlowNode.id == payload.toNode, FlowNode.org_id == org.id)).scalar_one_or_none()
    if src is None or dst is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Both source and destination nodes must exist in this organization.")
    e = FlowEdge(
        id=new_id("EDG"),
        org_id=org.id,
        from_node_id=src.id,
        to_node_id=dst.id,
        label=payload.label.strip(),
        encrypted=payload.encrypted,
        consent_verified=payload.consentVerified,
        cross_border=payload.crossBorder,
        drift_flag=not (payload.encrypted and payload.consentVerified),
    )
    db.add(e)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="lineage_edge_created")
    record_audit_event(db, org_id=org.id, actor=user, action="lineage.edge_created", resource_type="flow_edge", resource_id=e.id, details={"label": e.label})
    db.commit()
    db.refresh(e)
    return ApiResponse(data=_ser_edge(e), message="Lineage flow edge created.")


@router.patch("/edges/{edge_id}", response_model=ApiResponse[FlowEdgeOut])
def update_edge(
    edge_id: str,
    payload: FlowEdgeUpdate,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    e = db.execute(select(FlowEdge).where(FlowEdge.id == edge_id, FlowEdge.org_id == org.id)).scalar_one_or_none()
    if e is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flow edge not found.")
    mapping = {
        "label": "label",
        "encrypted": "encrypted",
        "consentVerified": "consent_verified",
        "crossBorder": "cross_border",
    }
    updates = payload.model_dump(exclude_unset=True)
    for k, val in updates.items():
        setattr(e, mapping[k], val)
    e.drift_flag = not (e.encrypted and e.consent_verified)
    db.flush()
    record_readiness_snapshot(db, org.id, reason="lineage_edge_updated")
    record_audit_event(db, org_id=org.id, actor=user, action="lineage.edge_updated", resource_type="flow_edge", resource_id=e.id, details=updates)
    db.commit()
    db.refresh(e)
    return ApiResponse(data=_ser_edge(e), message="Lineage flow edge updated.")


@router.delete("/edges/{edge_id}", response_model=MessageResponse)
def delete_edge(
    edge_id: str,
    org: Organization = Depends(get_current_org),
    user: User = Depends(require_roles(WRITE_ROLES)),
    db: Session = Depends(get_db),
):
    e = db.execute(select(FlowEdge).where(FlowEdge.id == edge_id, FlowEdge.org_id == org.id)).scalar_one_or_none()
    if e is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flow edge not found.")
    db.delete(e)
    record_audit_event(db, org_id=org.id, actor=user, action="lineage.edge_deleted", resource_type="flow_edge", resource_id=edge_id)
    db.commit()
    return MessageResponse(message="Lineage edge deleted.")
