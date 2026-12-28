"""Index period-scoped receipt register lookup.

Revision ID: a6f2e9c41d83
Revises: e4b1c9d7f205
Create Date: 2026-12-28
"""

from collections.abc import Sequence

from alembic import op

revision: str = "a6f2e9c41d83"
down_revision: str | None = "e4b1c9d7f205"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "ix_payments_school_period_received_id",
        "payments",
        ["school_id", "period_id", "received_at", "id"],
    )


def downgrade() -> None:
    op.drop_index("ix_payments_school_period_received_id", table_name="payments")
