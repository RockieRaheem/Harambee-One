"""Private audit events with reproducible fingerprints and related Stellar receipts."""

import hashlib
import json
import uuid
from datetime import UTC

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from harambeeone_api.auth import SchoolContext, require_permission
from harambeeone_api.database import get_session
from harambeeone_api.models import AuditEvent, StellarDonationIntent, SupportPledge

router = APIRouter(prefix="/api/v1/audit-events", tags=["audit"])


def event_fingerprint(event: AuditEvent) -> str:
    """Hash a canonical private event; the fingerprint itself is not on-chain."""
    occurred = event.occurred_at
    if occurred.tzinfo is None:
        occurred = occurred.replace(tzinfo=UTC)
    evidence = {
        "version": "harambeeone.audit.v1",
        "id": str(event.id),
        "school_id": str(event.school_id),
        "entity_type": event.entity_type,
        "entity_id": str(event.entity_id),
        "action": event.action,
        "actor": event.actor,
        "summary": event.summary,
        "occurred_at": occurred.astimezone(UTC).isoformat(timespec="microseconds"),
    }
    encoded = json.dumps(evidence, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


@router.get("")
def list_audit_events(
    school_id: uuid.UUID,
    limit: int = 100,
    before: uuid.UUID | None = None,
    session: Session = Depends(get_session),
    context: SchoolContext = Depends(require_permission("audit:read")),
):
    context.assert_school(school_id)
    limit = min(max(limit, 1), 500)
    query = select(AuditEvent).where(AuditEvent.school_id == school_id)
    if before is not None:
        cursor = session.scalar(
            select(AuditEvent).where(AuditEvent.school_id == school_id, AuditEvent.id == before)
        )
        if cursor is None:
            raise HTTPException(status_code=404, detail="Audit cursor not found")
        cursor_time = (
            select(AuditEvent.occurred_at)
            .where(AuditEvent.school_id == school_id, AuditEvent.id == before)
            .scalar_subquery()
        )
        query = query.where(
            or_(
                AuditEvent.occurred_at < cursor_time,
                and_(AuditEvent.occurred_at == cursor_time, AuditEvent.id < cursor.id),
            )
        )
    events = session.scalars(
        query.order_by(AuditEvent.occurred_at.desc(), AuditEvent.id.desc()).limit(limit)
    ).all()
    pledge_ids = {
        event.entity_id for event in events
        if event.entity_type in {"support_pledge", "support_pledges"}
    }
    payment_ids = {
        event.entity_id for event in events
        if event.entity_type in {"payment", "payments"}
    }
    proof_by_pledge: dict[uuid.UUID, dict] = {}
    proof_by_payment: dict[uuid.UUID, dict] = {}
    if pledge_ids or payment_ids:
        rows = session.execute(
            select(StellarDonationIntent, SupportPledge)
            .join(SupportPledge, SupportPledge.id == StellarDonationIntent.pledge_id)
            .where(
                SupportPledge.school_id == school_id,
                StellarDonationIntent.status == "confirmed",
                StellarDonationIntent.transaction_hash.is_not(None),
                or_(SupportPledge.id.in_(pledge_ids), SupportPledge.payment_id.in_(payment_ids)),
            )
        ).all()
        for intent, pledge in rows:
            proof = {
                "transaction_hash": intent.transaction_hash,
                "ledger": intent.ledger,
                "transaction_time": intent.transaction_time,
                "kind": "related_stellar_donation",
                "pledge_status": pledge.status,
            }
            proof_by_pledge[pledge.id] = proof
            if pledge.payment_id:
                proof_by_payment[pledge.payment_id] = proof
    return [
        {
            "id": event.id,
            "entity_type": event.entity_type,
            "entity_id": event.entity_id,
            "action": event.action,
            "actor": event.actor,
            "summary": event.summary,
            "occurred_at": event.occurred_at,
            "event_fingerprint": event_fingerprint(event),
            "stellar_payment": (
                proof_by_pledge.get(event.entity_id)
                if event.entity_type in {"support_pledge", "support_pledges"}
                else proof_by_payment.get(event.entity_id)
                if event.entity_type in {"payment", "payments"}
                else None
            ),
        }
        for event in events
    ]


@router.get("/summary")
def audit_summary(
    school_id: uuid.UUID,
    session: Session = Depends(get_session),
    context: SchoolContext = Depends(require_permission("audit:read")),
):
    context.assert_school(school_id)
    total = session.scalar(
        select(func.count(AuditEvent.id)).where(AuditEvent.school_id == school_id)
    ) or 0
    stellar_donations = session.scalar(
        select(func.count(StellarDonationIntent.id))
        .join(SupportPledge, SupportPledge.id == StellarDonationIntent.pledge_id)
        .where(
            SupportPledge.school_id == school_id,
            StellarDonationIntent.status == "confirmed",
            StellarDonationIntent.transaction_hash.is_not(None),
        )
    ) or 0
    return {"total_events": total, "verified_stellar_donations": stellar_donations}
