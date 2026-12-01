"""Add optional IBAN checksum validation to flows."""

from alembic import op
import sqlalchemy as sa

revision = "a27c9f4b812e"
down_revision = "521b740a3f4d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "flows",
        sa.Column("iban_checksum_validation", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("flows", "iban_checksum_validation")
