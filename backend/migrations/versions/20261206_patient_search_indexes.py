"""Add search indexes on patients(first_name, last_name)."""
from alembic import op

revision = "20261206_patient_search_indexes"
down_revision = "20261123_eecp_scheduling_therapists"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index("ix_patients_first_name", "patients", ["first_name"], unique=False, if_not_exists=True)
    op.create_index("ix_patients_last_name", "patients", ["last_name"], unique=False, if_not_exists=True)


def downgrade():
    op.drop_index("ix_patients_last_name", table_name="patients", if_exists=True)
    op.drop_index("ix_patients_first_name", table_name="patients", if_exists=True)
