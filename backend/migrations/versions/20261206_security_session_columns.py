"""Add staff session idle tracking and PHR forced password reset column."""
from alembic import op
import sqlalchemy as sa

revision = "20261206_security_session_columns"
down_revision = "20261206_patient_search_indexes"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("staff_sessions") as batch_op:
        batch_op.add_column(sa.Column("last_seen_at", sa.DateTime(), nullable=True))
    with op.batch_alter_table("patient_phr_accounts") as batch_op:
        batch_op.add_column(
            sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false())
        )


def downgrade():
    with op.batch_alter_table("patient_phr_accounts") as batch_op:
        batch_op.drop_column("must_change_password")
    with op.batch_alter_table("staff_sessions") as batch_op:
        batch_op.drop_column("last_seen_at")
