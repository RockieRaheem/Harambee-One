"""Negative proof checks for the testnet donor rail."""

from copy import deepcopy
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException

from harambeeone_api import stellar_payments
from harambeeone_api.models import AuditEvent
from harambeeone_api.support import create_public_stellar_intent

SENDER = "GCO2IP3MJNUOKS4PUDI4C7LGGMQDJGXG3COYX3WSB4HHNAHKYV5YL3VC"
RECIPIENT = "GBDVKE33GVVMBXX73OHIBRP6RAHKHHW2P4PQVV6UNOKQCOXU7GNUM4QI"
DIGEST = "a" * 64
MEMO = "H1:HSP-TEST"


def test_stellar_checkout_audit_action_fits_database_column() -> None:
    """A checkout must not fail after reserving a pledge due to audit text length."""
    action = "stellar_checkout"
    assert len(action) <= AuditEvent.__table__.c.action.type.length
    assert action in create_public_stellar_intent.__code__.co_consts


def _proof_data() -> tuple[dict, dict, dict]:
    now = datetime.now(UTC)
    return (
        {"network_passphrase": stellar_payments.TESTNET_PASSPHRASE},
        {
            "hash": DIGEST,
            "successful": True,
            "operation_count": 1,
            "memo_type": "text",
            "memo": MEMO,
            "created_at": now.isoformat(),
            "ledger": 123,
        },
        {
            "_embedded": {
                "records": [
                    {
                        "type": "payment",
                        "asset_type": "native",
                        "transaction_hash": DIGEST,
                        "transaction_successful": True,
                        "source_account": SENDER,
                        "to": RECIPIENT,
                        "amount": "0.1000000",
                    }
                ]
            }
        },
    )


@pytest.mark.parametrize(
    ("part", "field", "value", "status"),
    [
        ("root", "network_passphrase", "Public Global Stellar Network ; September 2015", 503),
        ("tx", "successful", False, 422),
        ("tx", "memo", "H1:DIFFERENT", 422),
        ("tx", "operation_count", 2, 422),
        ("tx", "hash", "b" * 64, 422),
        ("operation", "source_account", RECIPIENT, 422),
        ("operation", "to", SENDER, 422),
        ("operation", "asset_type", "credit_alphanum4", 422),
        ("operation", "amount", "0.1000001", 422),
        ("operation", "amount", "NaN", 422),
    ],
)
def test_stellar_proof_rejects_mismatch(
    monkeypatch: pytest.MonkeyPatch, part: str, field: str, value: object, status: int
) -> None:
    root, tx, operations = _proof_data()
    target = {"root": root, "tx": tx, "operation": operations["_embedded"]["records"][0]}
    target[part][field] = value

    def response(path: str) -> dict:
        if path == "/":
            return deepcopy(root)
        if path.endswith("/operations?limit=2"):
            return deepcopy(operations)
        return deepcopy(tx)

    monkeypatch.setattr(stellar_payments, "_get_json", response)
    now = datetime.now(UTC)
    with pytest.raises(HTTPException) as error:
        stellar_payments.verify_stellar_payment(
            transaction_hash=DIGEST,
            sender=SENDER,
            recipient=RECIPIENT,
            stroops=1_000_000,
            memo=MEMO,
            created_after=now - timedelta(minutes=1),
            expires_at=now + timedelta(minutes=30),
        )
    assert error.value.status_code == status


def test_stellar_proof_rejects_malformed_operations(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    root, tx, _operations = _proof_data()
    def response(path: str) -> dict:
        if path == "/":
            return root
        if "/operations?" in path:
            return {"_embedded": None}
        return tx

    monkeypatch.setattr(stellar_payments, "_get_json", response)
    now = datetime.now(UTC)
    with pytest.raises(HTTPException) as error:
        stellar_payments.verify_stellar_payment(
            transaction_hash=DIGEST,
            sender=SENDER,
            recipient=RECIPIENT,
            stroops=1_000_000,
            memo=MEMO,
            created_after=now - timedelta(minutes=1),
            expires_at=now + timedelta(minutes=30),
        )
    assert error.value.status_code == 422


def test_inactive_school_account_blocks_checkout(monkeypatch: pytest.MonkeyPatch) -> None:
    def response(path: str) -> dict:
        if path == "/":
            return {"network_passphrase": stellar_payments.TESTNET_PASSPHRASE}
        raise HTTPException(status_code=409, detail="Transaction is not yet confirmed on testnet")

    monkeypatch.setattr(stellar_payments, "_get_json", response)
    with pytest.raises(HTTPException) as error:
        stellar_payments.require_active_stellar_account(RECIPIENT)
    assert error.value.status_code == 409
    assert "wallet is not active" in error.value.detail


def test_active_school_account_allows_checkout(monkeypatch: pytest.MonkeyPatch) -> None:
    def response(path: str) -> dict:
        if path == "/":
            return {"network_passphrase": stellar_payments.TESTNET_PASSPHRASE}
        assert path == f"/accounts/{RECIPIENT}"
        return {"account_id": RECIPIENT}

    monkeypatch.setattr(stellar_payments, "_get_json", response)
    stellar_payments.require_active_stellar_account(RECIPIENT)


def test_failed_chain_transaction_never_posts_credit(monkeypatch: pytest.MonkeyPatch) -> None:
    root, tx, _operations = _proof_data()
    tx["successful"] = False

    def response(path: str) -> dict:
        return root if path == "/" else tx

    monkeypatch.setattr(stellar_payments, "_get_json", response)
    now = datetime.now(UTC)
    with pytest.raises(HTTPException) as error:
        stellar_payments.verify_stellar_payment(
            transaction_hash=DIGEST,
            sender=SENDER,
            recipient=RECIPIENT,
            stroops=1_000_000,
            memo=MEMO,
            created_after=now - timedelta(minutes=1),
            expires_at=now + timedelta(minutes=30),
        )
    assert error.value.status_code == 422
    assert "failed on Stellar Testnet" in error.value.detail


def test_stellar_address_checksum_is_required() -> None:
    assert stellar_payments.valid_account(SENDER)
    assert not stellar_payments.valid_account(SENDER[:-1] + "A")
