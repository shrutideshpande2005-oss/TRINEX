from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import Field

from app.schemas.common import ApiModel

VerificationStatus = Literal["verified", "contradicted", "partially_verified", "unverified", "not_applicable"]
ClaimStatus = Literal["unassessed", "compliant", "partial", "gap", "not_applicable"]


class ClaimUpsertRequest(ApiModel):
    organizationalClaim: str = Field(..., alias="organizational_claim", max_length=4000)
    claimStatus: ClaimStatus = Field(default="compliant", alias="claim_status")


class EvidenceArtifactOut(ApiModel):
    id: str
    controlId: str
    originalFilename: str
    contentType: str
    fileFormat: str
    sizeBytes: int
    sha256Hash: str
    integrityStatus: str
    authenticityStatus: str
    authenticityNote: str
    validationSummary: Dict[str, Any]
    uploadedBy: Optional[str] = None
    uploadedAt: str


class ClaimProofHistoryOut(ApiModel):
    id: str
    controlId: str
    evidenceId: Optional[str] = None
    eventType: str
    previousStatus: Optional[str] = None
    newStatus: str
    claimSnapshot: str
    validationSnapshot: Dict[str, Any]
    sha256Fingerprint: Optional[str] = None
    actorEmail: Optional[str] = None
    prevEntryHash: str
    entryHash: str
    createdAt: str


class ControlClaimProofOut(ApiModel):
    controlId: str
    framework: str
    clause: str
    title: str
    category: str
    maxPenaltyLabel: str
    maxPenaltyCr: float
    evidenceProfile: str
    expectedEvidenceHint: str
    regulatoryReference: str
    organizationalClaim: str
    claimStatus: str
    verificationStatus: VerificationStatus
    automatedValidationResult: Dict[str, Any]
    latestEvidence: Optional[EvidenceArtifactOut] = None
    evidenceCount: int
    verifiedAt: Optional[str] = None
    updatedAt: Optional[str] = None
    integrityVsAuthenticityNote: str


class IntegrityVerificationOut(ApiModel):
    evidenceId: str
    controlId: str
    originalFilename: str
    recordedSha256: str
    computedSha256: Optional[str] = None
    integrityValid: bool
    integrityStatus: str
    authenticityStatus: str
    explanation: str
    checkedAt: str
