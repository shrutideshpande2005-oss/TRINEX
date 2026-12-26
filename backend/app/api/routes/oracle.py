from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_org, get_current_user
from app.db.models import Organization, User
from app.db.session import get_db
from app.schemas.common import ApiResponse
from app.schemas.governance import OracleQueryRequest, OracleResponseOut
from app.services.oracle import answer_oracle_query

router = APIRouter(prefix="/oracle", tags=["Pramaanix Oracle"])


@router.post("/query", response_model=ApiResponse[OracleResponseOut])
def query_oracle(
    payload: OracleQueryRequest,
    org: Organization = Depends(get_current_org),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    res = answer_oracle_query(db, org.id, payload.query)
    return ApiResponse(data=OracleResponseOut(**res))
