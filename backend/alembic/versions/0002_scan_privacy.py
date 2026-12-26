"""Remove legacy free-text scan excerpts and payload hashes."""
from alembic import op
import sqlalchemy as sa
revision = "0002_scan_privacy"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None

def upgrade():
    op.execute(sa.text("UPDATE pii_scan_summaries SET masked_excerpt = '', payload_sha256 = '', source_label = 'Interactive Scanner'"))

def downgrade():
    # Erased personal data cannot and must not be restored.
    pass
