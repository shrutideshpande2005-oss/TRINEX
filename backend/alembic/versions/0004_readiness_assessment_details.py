"""Persist control and vendor states in readiness snapshots."""
from alembic import op
import sqlalchemy as sa

revision = "0004_readiness_assessment_details"
down_revision = "0003_dsrs_erasure_proof"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "readiness_snapshots",
        sa.Column("assessment_details", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("readiness_snapshots", "assessment_details")
