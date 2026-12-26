from __future__ import annotations

from typing import Any, Generic, Optional, TypeVar
from pydantic import BaseModel, ConfigDict

T = TypeVar("T")

METRIC_DISCLAIMER = (
    "Readiness scores and modeled penalty exposures are internal governance assessment metrics "
    "based on organization-entered telemetry and submitted evidence — not legal advice, statutory "
    "adjudication, or formal regulatory certification. DPDP readiness controls are phased; most substantive provisions are scheduled for May 2027 under the November 2025 commencement notification. Confirm applicability and current official requirements."
)


class ApiModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class ApiResponse(BaseModel, Generic[T]):
    ok: bool = True
    data: T
    message: Optional[str] = None
    disclaimer: Optional[str] = None


class MessageResponse(BaseModel):
    ok: bool = True
    message: str
    detail: Optional[dict[str, Any]] = None
