"""Verify the hosted Stellar testnet donation schema without mutating data."""

from sqlalchemy import text

from harambeeone_api.database import get_engine


def main() -> None:
    with get_engine().connect() as connection:
        revision = connection.scalar(text("SELECT version_num FROM alembic_version"))
        assert revision == "a0c4e8f9d217", f"Unexpected revision: {revision}"

        rls_enabled = connection.scalar(
            text(
                "SELECT relrowsecurity FROM pg_class "
                "WHERE oid = 'public.stellar_donation_intents'::regclass"
            )
        )
        assert rls_enabled is True, "Stellar intent RLS is disabled"

        grants = connection.scalar(
            text(
                "SELECT count(*) FROM information_schema.role_table_grants "
                "WHERE table_schema = 'public' "
                "AND table_name = 'stellar_donation_intents' "
                "AND grantee IN ('anon', 'authenticated')"
            )
        )
        assert grants == 0, "Browser roles can access Stellar intents directly"

        constraints = set(
            connection.scalars(
                text(
                    "SELECT conname FROM pg_constraint "
                    "WHERE conrelid = 'public.stellar_donation_intents'::regclass"
                )
            )
        )
        assert {
            "stellar_donation_intents_pkey",
            "stellar_donation_intents_pledge_id_key",
            "stellar_donation_intents_memo_key",
            "stellar_donation_intents_transaction_hash_key",
            "ck_stellar_intents_stroops",
            "ck_stellar_intents_status",
        } <= constraints, "Stellar intent constraints are incomplete"

        triggers = set(
            connection.scalars(
                text(
                    "SELECT tgname FROM pg_trigger "
                    "WHERE tgrelid = 'public.stellar_donation_intents'::regclass "
                    "AND NOT tgisinternal"
                )
            )
        )
        assert "stellar_intents_immutable" in triggers, "Proof immutability is missing"

        channel_constraint = connection.scalar(
            text(
                "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                "WHERE conrelid = 'public.support_payment_destinations'::regclass "
                "AND conname = 'ck_support_payment_destinations_channel'"
            )
        )
        assert channel_constraint and "stellar" in channel_constraint

    print("Stellar testnet schema, RLS, grants, uniqueness and proof immutability passed.")


if __name__ == "__main__":
    main()
