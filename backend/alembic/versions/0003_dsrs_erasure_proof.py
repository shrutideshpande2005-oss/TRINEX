"""Store erasure proof fingerprints and reviewer metadata."""
from alembic import op
import sqlalchemy as sa

revision = "0003_dsrs_erasure_proof"
down_revision = "0002_scan_privacy"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("dsr_requests", sa.Column("erasure_proof_sha256", sa.String(length=64), nullable=True))
    op.add_column("dsr_requests", sa.Column("erasure_proof_type", sa.String(length=30), nullable=True))
    op.add_column("dsr_requests", sa.Column("erasure_proof_reviewer_email", sa.String(length=200), nullable=True))
    op.add_column("dsr_requests", sa.Column("erasure_proof_reviewed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("dsr_requests", "erasure_proof_reviewed_at")
    op.drop_column("dsr_requests", "erasure_proof_reviewer_email")
    op.drop_column("dsr_requests", "erasure_proof_type")
    op.drop_column("dsr_requests", "erasure_proof_sha256")
