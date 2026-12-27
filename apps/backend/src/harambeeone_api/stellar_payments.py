"""Fail-closed verification of classic XLM payments on Stellar testnet."""

import base64
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
from fastapi import HTTPException

from harambeeone_api.config import get_settings

TESTNET_PASSPHRASE = "Test SDF Network ; September 2015"
HASH_PATTERN = re.compile(r"^[0-9a-fA-F]{64}$")
STROOPS_PER_XLM = Decimal("10000000")


def valid_account(address: str) -> bool:
    """Validate a classic G-address including its StrKey CRC16-XModem checksum."""
    if len(address) != 56 or not address.startswith("G"):
        return False
    try:
        decoded = base64.b32decode(address, casefold=False)
    except (ValueError, base64.binascii.Error):
        return False
    if len(decoded) != 35 or decoded[0] != 6 << 3:
        return False
    crc = 0
    for byte in decoded[:-2]:
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return decoded[-2:] == crc.to_bytes(2, "little")


@dataclass(frozen=True)
class StellarProof:
    transaction_hash: str
    sender: str
    recipient: str
    stroops: int
    memo: str
    ledger: int
    created_at: datetime


def _get_json(path: str) -> dict:
    base = str(get_settings().stellar_horizon_url).rstrip("/")
    try:
        response = httpx.get(f"{base}{path}", timeout=8, follow_redirects=False)
    except httpx.RequestError as error:
        raise HTTPException(status_code=503, detail="Stellar testnet is unavailable") from error
    if response.status_code == 404:
        raise HTTPException(status_code=409, detail="Transaction is not yet confirmed on testnet")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Stellar testnet proof could not be loaded")
    try:
        data = response.json()
    except ValueError as error:
        raise HTTPException(status_code=503, detail="Invalid Stellar testnet response") from error
    if not isinstance(data, dict):
        raise HTTPException(status_code=503, detail="Invalid Stellar testnet response")
    return data


def require_active_stellar_account(address: str) -> None:
    """Do not offer a checkout to a school account absent from testnet."""
    if _get_json("/").get("network_passphrase") != TESTNET_PASSPHRASE:
        raise HTTPException(status_code=503, detail="Stellar endpoint is not testnet")
    try:
        account = _get_json(f"/accounts/{address}")
    except HTTPException as error:
        if error.status_code == 409:
            raise HTTPException(
                status_code=409,
                detail=(
                    "The school's Stellar Testnet wallet is not active. "
                    "Ask the school to fund and verify its own wallet before donating."
                ),
            ) from error
        raise
    if account.get("account_id") != address:
        raise HTTPException(status_code=503, detail="School testnet wallet could not be verified")


def verify_stellar_payment(
    *,
    transaction_hash: str,
    sender: str,
    recipient: str,
    stroops: int,
    memo: str,
    created_after: datetime,
    expires_at: datetime,
) -> StellarProof:
    if not HASH_PATTERN.fullmatch(transaction_hash):
        raise HTTPException(status_code=422, detail="Invalid Stellar transaction hash")
    if _get_json("/").get("network_passphrase") != TESTNET_PASSPHRASE:
        raise HTTPException(status_code=503, detail="Stellar endpoint is not testnet")
    digest = transaction_hash.lower()
    tx = _get_json(f"/transactions/{digest}")
    if tx.get("successful") is False:
        raise HTTPException(
            status_code=422,
            detail=(
                "This transaction failed on Stellar Testnet; no XLM was transferred "
                "and no school credit was posted. Do not retry this transaction hash."
            ),
        )
    operations = _get_json(f"/transactions/{digest}/operations?limit=2")
    embedded = operations.get("_embedded")
    records = embedded.get("records") if isinstance(embedded, dict) else None
    if not isinstance(records, list) or len(records) != 1:
        raise HTTPException(status_code=422, detail="Transaction has unexpected operations")
    operation = records[0]
    if not isinstance(operation, dict):
        raise HTTPException(status_code=422, detail="Invalid Stellar payment operation")
    try:
        amount = Decimal(str(operation["amount"]))
        exact_stroops = amount * STROOPS_PER_XLM
        timestamp = datetime.fromisoformat(str(tx["created_at"]).replace("Z", "+00:00"))
        ledger = int(tx["ledger"])
    except (KeyError, ValueError, TypeError, ArithmeticError) as error:
        raise HTTPException(status_code=422, detail="Incomplete Stellar payment proof") from error
    if (
        not amount.is_finite()
        or exact_stroops != stroops
        or exact_stroops != exact_stroops.to_integral_value()
    ):
        raise HTTPException(status_code=422, detail="Stellar amount does not match checkout")
    if (
        tx.get("successful") is not True
        or tx.get("hash") != digest
        or tx.get("operation_count") != 1
        or tx.get("memo_type") != "text"
        or tx.get("memo") != memo
        or operation.get("transaction_successful") is not True
        or operation.get("transaction_hash") != digest
        or operation.get("type") != "payment"
        or operation.get("asset_type") != "native"
        or operation.get("source_account") != sender
        or operation.get("to") != recipient
    ):
        raise HTTPException(status_code=422, detail="Stellar payment does not match checkout")
    if timestamp.tzinfo is None:
        raise HTTPException(status_code=422, detail="Stellar transaction time is missing timezone")
    if created_after.tzinfo is None:
        created_after = created_after.replace(tzinfo=UTC)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if timestamp < created_after - timedelta(minutes=5) or timestamp > expires_at:
        raise HTTPException(
            status_code=422, detail="Stellar transaction is outside checkout window"
        )
    if ledger <= 0:
        raise HTTPException(status_code=422, detail="Invalid Stellar ledger proof")
    return StellarProof(
        transaction_hash=digest,
        sender=sender,
        recipient=recipient,
        stroops=stroops,
        memo=memo,
        ledger=ledger,
        created_at=timestamp.astimezone(UTC),
    )
