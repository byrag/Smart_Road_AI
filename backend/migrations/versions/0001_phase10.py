"""Phase 10 initial PostgreSQL schema."""
from alembic import op
from db import metadata, setup_spatial
revision='0001_phase10'
down_revision=None
branch_labels=None
depends_on=None
def upgrade():
    metadata.create_all(op.get_bind())
    setup_spatial(op.get_bind())
def downgrade():
    metadata.drop_all(op.get_bind())
