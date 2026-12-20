"""Add tenant-private Stellar testnet donation proof without changing old receipts.

Revision ID: a0c4e8f9d217
Revises: d6b8f3a1c205
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a0c4e8f9d217"
down_revision: str | None = "d6b8f3a1c205"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(
        "ck_support_payment_destinations_channel",
        "support_payment_destinations",
        type_="check",
    )
    op.create_check_constraint(
        "ck_support_payment_destinations_channel",
        "support_payment_destinations",
        "channel in ('schoolpay','bank','mobile_money','solana','strimz','stellar')",
    )
    op.create_table(
        "stellar_donation_intents",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "pledge_id",
            sa.Uuid(),
            sa.ForeignKey("support_pledges.id", ondelete="RESTRICT"),
            nullable=False,
            unique=True,
        ),
        sa.Column("sender_address", sa.String(56), nullable=False),
        sa.Column("recipient_address", sa.String(56), nullable=False),
        sa.Column("expected_stroops", sa.BigInteger(), nullable=False),
        sa.Column("quote_ugx_per_xlm", sa.Numeric(18, 2), nullable=False),
        sa.Column("memo", sa.String(28), nullable=False, unique=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="created"),
        sa.Column("transaction_hash", sa.String(64), unique=True),
        sa.Column("ledger", sa.BigInteger()),
        sa.Column("transaction_time", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True),
            nullable=False, server_default=sa.func.now(),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("expected_stroops > 0", name="ck_stellar_intents_stroops"),
        sa.CheckConstraint(
            "status in ('created','confirmed','expired')",
            name="ck_stellar_intents_status",
        ),
    )
    op.create_index(
        "ix_stellar_intents_status_expiry",
        "stellar_donation_intents",
        ["status", "expires_at"],
    )
    op.execute("ALTER TABLE public.stellar_donation_intents ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE public.stellar_donation_intents FROM anon, authenticated")
    op.execute(
        """
        CREATE FUNCTION private.protect_confirmed_stellar_intent()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
        BEGIN
          IF OLD.status = 'confirmed' THEN
            RAISE EXCEPTION 'Confirmed Stellar evidence is immutable';
          END IF;
          RETURN COALESCE(NEW, OLD);
        END; $$
        """
    )
    op.execute(
        "REVOKE ALL ON FUNCTION private.protect_confirmed_stellar_intent() "
        "FROM PUBLIC, anon, authenticated"
    )
    op.execute(
        "CREATE TRIGGER stellar_intents_immutable BEFORE UPDATE OR DELETE "
        "ON public.stellar_donation_intents "
        "FOR EACH ROW EXECUTE FUNCTION private.protect_confirmed_stellar_intent()"
    )


def downgrade() -> None:
    op.execute(
        "DROP TRIGGER IF EXISTS stellar_intents_immutable ON public.stellar_donation_intents"
    )
    op.execute("DROP FUNCTION IF EXISTS private.protect_confirmed_stellar_intent()")
    op.drop_index("ix_stellar_intents_status_expiry", table_name="stellar_donation_intents")
    op.drop_table("stellar_donation_intents")
    op.drop_constraint(
        "ck_support_payment_destinations_channel",
        "support_payment_destinations",
        type_="check",
    )
    op.create_check_constraint(
        "ck_support_payment_destinations_channel",
        "support_payment_destinations",
        "channel in ('schoolpay','bank','mobile_money','solana','strimz')",
    )
