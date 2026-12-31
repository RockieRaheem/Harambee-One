import uuid
from datetime import UTC, date, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from security_helpers import privileged_user
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from harambeeone_api.auth import get_current_user
from harambeeone_api.database import Base, get_session
from harambeeone_api.main import app
from harambeeone_api.models import (
    AcademicClass,
    AcademicPeriod,
    AcademicYear,
    AuditEvent,
    Enrollment,
    FeeStructure,
    GuardianLink,
    LedgerEntry,
    Payment,
    PaymentAllocation,
    PaymentChannel,
    Person,
    Requirement,
    School,
    SchoolMembership,
    SettlementAnchor,
    Student,
    StudentRequirement,
)


@pytest.fixture
def payment_workspace():
    engine = create_engine(
        "sqlite+pysqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    user_id = uuid.uuid4()
    with Session(engine) as session:
        school = School(name="Payment Desk School", district="Wakiso")
        other_school = School(name="Other School")
        session.add_all([school, other_school])
        session.flush()
        year = AcademicYear(
            school_id=school.id,
            name="2027 Academic Year",
            year=2027,
            start_date=date(2027, 1, 1),
            end_date=date(2027, 12, 31),
            status="open",
        )
        session.add(year)
        session.flush()
        period = AcademicPeriod(
            academic_year_id=year.id,
            school_id=school.id,
            name="Term 1",
            sequence=1,
            opening_date=date(2027, 1, 10),
            due_date=date(2027, 2, 10),
            closing_date=date(2027, 4, 20),
            status="open",
        )
        academic_class = AcademicClass(
            school_id=school.id,
            name="Primary Seven",
            level="primary",
            canonical_code="P7",
            sort_order=7,
        )
        learner_person = Person(first_name="Amina", last_name="Kato")
        guardian = Person(first_name="Sarah", last_name="Kato", phone="+256700123456")
        session.add_all([period, academic_class, learner_person, guardian])
        session.flush()
        learner = Student(
            school_id=school.id,
            person_id=learner_person.id,
            admission_no="PAY-001",
            gender="female",
        )
        session.add(learner)
        session.flush()
        requirement = Requirement(
            school_id=school.id,
            period_id=period.id,
            name="Candidate uniform",
            code="P7-UNIFORM",
            requirement_type="school_item",
            academic_year=2027,
            term=1,
            amount=Decimal("100000"),
            quantity=Decimal("1"),
            unit="set",
            status="published",
        )
        session.add(requirement)
        session.flush()
        assignment = StudentRequirement(
            requirement_id=requirement.id,
            student_id=learner.id,
            expected_amount=Decimal("100000"),
            expected_quantity=Decimal("1"),
        )
        session.add_all(
            [
                assignment,
                Enrollment(
                    student_id=learner.id,
                    class_id=academic_class.id,
                    period_id=period.id,
                    academic_year=2027,
                    term=1,
                ),
                GuardianLink(
                    student_id=learner.id,
                    person_id=guardian.id,
                    relationship="mother",
                    is_primary=True,
                ),
                LedgerEntry(
                    school_id=school.id,
                    period_id=period.id,
                    student_id=learner.id,
                    entry_type="fee_charge",
                    amount=Decimal("300000"),
                    reference="FEES-2027-T1",
                ),
                LedgerEntry(
                    school_id=school.id,
                    period_id=period.id,
                    student_id=learner.id,
                    entry_type="requirement_charge",
                    amount=Decimal("100000"),
                    reference=f"REQ:{assignment.id}",
                    requirement_assignment_id=assignment.id,
                ),
                SchoolMembership(school_id=school.id, auth_user_id=user_id, role="owner"),
            ]
        )
        session.commit()
        ids = {
            "school": school.id,
            "other_school": other_school.id,
            "user": user_id,
            "period": period.id,
            "class": academic_class.id,
            "learner": learner.id,
            "assignment": assignment.id,
        }

    def session_override():
        with Session(engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[get_session] = session_override
    app.dependency_overrides[get_current_user] = lambda: privileged_user(
        user_id, "owner@example.com"
    )
    try:
        yield engine, ids, TestClient(app)
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(engine)
        engine.dispose()


def payment_payload(ids: dict) -> dict:
    return {
        "school_id": str(ids["school"]),
        "period_id": str(ids["period"]),
        "student_id": str(ids["learner"]),
        "external_reference": "SP-2027-0001",
        "payer_name": "Sarah Kato",
        "channel": "schoolpay",
        "amount": 250_000,
        "allocations": [
            {"allocation_type": "fees", "amount": 150_000},
            {
                "allocation_type": "requirement",
                "amount": 75_000,
                "requirement_assignment_id": str(ids["assignment"]),
            },
            {"allocation_type": "unallocated", "amount": 25_000},
        ],
    }


def test_payment_desk_reports_matching_draft_fee_without_collecting_it(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        session.add(
            FeeStructure(
                school_id=ids["school"],
                class_id=ids["class"],
                period_id=ids["period"],
                name="Primary Seven general fees",
                academic_year=2027,
                term=1,
                total_amount=Decimal("850000"),
                target_type="cohort",
                status="draft",
            )
        )
        session.commit()

    response = client.get(
        f"/api/v1/payment-desk/learners/{ids['learner']}/obligations",
        params={"school_id": str(ids["school"]), "period_id": str(ids["period"])},
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert Decimal(body["fees"]["billed"]) == Decimal("300000")
    assert len(body["pending_fee_plans"]) == 1
    assert body["pending_fee_plans"][0]["name"] == "Primary Seven general fees"
    assert Decimal(body["pending_fee_plans"][0]["amount"]) == Decimal("850000")


@pytest.mark.parametrize("inactive_status", ["withdrawn", "completed", "archived"])
def test_inactive_owing_account_is_discoverable_and_cannot_be_overpaid(
    payment_workspace,
    inactive_status: str,
) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        session.get(Student, ids["learner"]).status = inactive_status
        session.commit()
    params = {"school_id": str(ids["school"]), "period_id": str(ids["period"])}
    active = client.get("/api/v1/students", params=params)
    assert active.status_code == 200
    assert active.json()["items"] == []
    owing = client.get("/api/v1/students", params={**params, "account_view": "inactive_owing"})
    assert owing.status_code == 200, owing.text
    assert owing.json()["total"] == 1
    assert owing.json()["items"][0]["status"] == inactive_status
    assert Decimal(owing.json()["items"][0]["account_balance"]) == Decimal("400000")
    found = client.get("/api/v1/payment-desk/learners", params={**params, "q": "Sarah"})
    assert found.status_code == 200, found.text
    assert found.json()[0]["status"] == inactive_status
    assert Decimal(found.json()[0]["account_balance"]) == Decimal("400000")

    payment = {
        **params,
        "student_id": str(ids["learner"]),
        "external_reference": "FORMER-001",
        "channel": "cash",
        "amount": 400000,
        "allocations": [
            {"allocation_type": "fees", "amount": 300000},
            {
                "allocation_type": "requirement",
                "amount": 100000,
                "requirement_assignment_id": str(ids["assignment"]),
            },
        ],
    }
    overpaid = client.post("/api/v1/payments", json=payment | {"amount": 400001})
    assert overpaid.status_code == 422
    unallocated = client.post(
        "/api/v1/payments",
        json=payment
        | {
            "amount": 100000,
            "allocations": [{"allocation_type": "unallocated", "amount": 100000}],
        },
    )
    assert unallocated.status_code == 422
    with Session(engine) as session:
        assert session.scalar(select(func.count(Payment.id))) == 0
    posted = client.post("/api/v1/payments", json=payment)
    assert posted.status_code == 201, posted.text
    replay = client.post("/api/v1/payments", json=payment)
    assert replay.status_code == 201
    assert replay.json()["id"] == posted.json()["id"]
    settled = client.get("/api/v1/students", params={**params, "account_view": "inactive_owing"})
    assert settled.json()["items"] == []
    assert (
        client.get("/api/v1/payment-desk/learners", params={**params, "q": "PAY-001"}).json() == []
    )
    assert (
        client.get("/api/v1/arrears", params={**params, "as_of": "2027-03-01"}).json()["items"]
        == []
    )
    assert (
        client.get(
            "/api/v1/students",
            params={
                **params,
                "school_id": str(ids["other_school"]),
                "account_view": "inactive_owing",
            },
        ).status_code
        == 403
    )


def test_channel_edit_deactivation_and_history_are_safe(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    school_id = str(ids["school"])
    channels = client.get("/api/v1/payment-channels", params={"school_id": school_id})
    assert channels.status_code == 200
    schoolpay = next(item for item in channels.json() if item["code"] == "schoolpay")
    channel_url = f"/api/v1/payment-channels/{schoolpay['id']}"

    receipt = client.post("/api/v1/payments", json=payment_payload(ids))
    assert receipt.status_code == 201, receipt.text
    changed = client.patch(
        channel_url, json={"label": "SchoolPay desk", "requires_reference": False}
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["label"] == "SchoolPay desk"
    assert changed.json()["requires_reference"] is False
    assert client.patch(channel_url, json={"label": "SchoolPay desk"}).status_code == 422

    disabled = client.patch(channel_url, json={"is_active": False})
    assert disabled.status_code == 200, disabled.text
    assert disabled.json()["is_active"] is False
    listed = client.get("/api/v1/payment-channels", params={"school_id": school_id})
    assert next(item for item in listed.json() if item["code"] == "schoolpay")["is_active"] is False
    second = payment_payload(ids)
    second["external_reference"] = "SP-2027-0002"
    assert client.post("/api/v1/payments", json=second).status_code == 422
    register = client.get(
        "/api/v1/payments/register",
        params={"school_id": school_id, "period_id": str(ids["period"]), "channel": "schoolpay"},
    )
    assert register.status_code == 200, register.text
    assert register.json()["summary"]["receipts"] == 1
    assert register.json()["items"][0]["channel"] == "schoolpay"
    assert client.patch(channel_url, json={"is_active": True}).json()["is_active"] is True

    created = client.post(
        "/api/v1/payment-channels",
        json={
            "school_id": school_id,
            "code": "counter_one",
            "label": "Counter one",
            "channel_type": "cash",
            "requires_reference": False,
        },
    )
    assert created.status_code == 201, created.text
    duplicate = client.post(
        "/api/v1/payment-channels",
        json={
            "school_id": school_id,
            "code": "counter_one",
            "label": "Duplicate",
            "channel_type": "cash",
        },
    )
    assert duplicate.status_code == 409
    with Session(engine) as session:
        actions = session.scalars(
            select(AuditEvent.action).where(
                AuditEvent.entity_type == "payment_channel",
                AuditEvent.entity_id == uuid.UUID(schoolpay["id"]),
            )
        ).all()
        assert actions == ["updated", "updated", "updated"]
        assert session.scalar(
            select(func.count(AuditEvent.id)).where(
                AuditEvent.entity_type == "payment_channel",
                AuditEvent.entity_id == uuid.UUID(created.json()["id"]),
                AuditEvent.action == "created",
            )
        ) == 1
        assert session.scalar(
            select(func.count(PaymentChannel.id)).where(
                PaymentChannel.school_id == ids["school"],
                PaymentChannel.code == "counter_one",
            )
        ) == 1


def test_channel_changes_are_tenant_scoped_and_supervisor_only(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        other_channel = PaymentChannel(
            school_id=ids["other_school"],
            code="other_counter",
            label="Other school's counter",
            channel_type="cash",
            created_by=str(ids["user"]),
        )
        session.add(other_channel)
        session.commit()
        other_id = other_channel.id
    cross_school = client.patch(
        f"/api/v1/payment-channels/{other_id}", json={"label": "Changed"}
    )
    assert cross_school.status_code == 404

    own = client.get(
        "/api/v1/payment-channels", params={"school_id": str(ids["school"])}
    ).json()[0]
    with Session(engine) as session:
        membership = session.scalar(
            select(SchoolMembership).where(
                SchoolMembership.school_id == ids["school"],
                SchoolMembership.auth_user_id == ids["user"],
            )
        )
        membership.role = "cashier"
        session.commit()
    denied = client.patch(
        f"/api/v1/payment-channels/{own['id']}", json={"is_active": False}
    )
    assert denied.status_code == 403
    with Session(engine) as session:
        assert session.get(PaymentChannel, uuid.UUID(own["id"])).is_active is True


def test_search_channels_split_payment_and_retry_are_consistent(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    channels = client.get("/api/v1/payment-channels", params={"school_id": str(ids["school"])})
    assert channels.status_code == 200, channels.text
    assert {item["code"] for item in channels.json()} >= {
        "cash",
        "bank",
        "mobile_money",
        "schoolpay",
    }

    for term in ("PAY-001", "Sarah", "+256700123456"):
        search = client.get(
            "/api/v1/payment-desk/learners",
            params={
                "school_id": str(ids["school"]),
                "period_id": str(ids["period"]),
                "q": term,
            },
        )
        assert search.status_code == 200, search.text
        assert search.json()[0]["id"] == str(ids["learner"])

    before = client.get(
        f"/api/v1/payment-desk/learners/{ids['learner']}/obligations",
        params={"school_id": str(ids["school"]), "period_id": str(ids["period"])},
    )
    assert before.status_code == 200, before.text
    assert Decimal(before.json()["account_balance"]) == Decimal("400000")

    posted = client.post("/api/v1/payments", json=payment_payload(ids))
    assert posted.status_code == 201, posted.text
    body = posted.json()
    assert body["receipt_no"].endswith("000001")
    assert {item["allocation_type"] for item in body["allocations"]} == {
        "fees",
        "requirement",
        "unallocated",
    }

    retried = client.post("/api/v1/payments", json=payment_payload(ids))
    assert retried.status_code == 201, retried.text
    assert retried.json()["id"] == body["id"]
    conflicting_retry = payment_payload(ids)
    conflicting_retry["allocations"][0]["amount"] = 175_000
    conflicting_retry["allocations"][1]["amount"] = 50_000
    conflict = client.post("/api/v1/payments", json=conflicting_retry)
    assert conflict.status_code == 409
    assert "different payment details" in conflict.json()["detail"]
    with Session(engine) as session:
        assert session.scalar(select(func.count(Payment.id))) == 1
        assert session.scalar(select(func.count(PaymentAllocation.id))) == 3
        assert session.scalar(
            select(func.sum(LedgerEntry.amount)).where(LedgerEntry.student_id == ids["learner"])
        ) == Decimal("150000")

    after = client.get(
        f"/api/v1/payment-desk/learners/{ids['learner']}/obligations",
        params={"school_id": str(ids["school"]), "period_id": str(ids["period"])},
    ).json()
    assert Decimal(after["fees"]["outstanding"]) == Decimal("150000")
    assert Decimal(after["requirements"][0]["outstanding"]) == Decimal("25000")
    assert Decimal(after["unallocated_credit"]) == Decimal("25000")

    receipt = client.get(f"/api/v1/payments/{body['id']}/receipt")
    assert receipt.status_code == 200, receipt.text
    assert Decimal(receipt.json()["paid_to_date"]) == Decimal("250000")
    dashboard = client.get(
        "/api/v1/dashboard",
        params={"school_id": str(ids["school"]), "period_id": str(ids["period"])},
    )
    assert dashboard.status_code == 200, dashboard.text
    assert Decimal(str(dashboard.json()["metrics"]["collected"])) == Decimal("250000")


def test_payment_desk_requires_prior_balance_carry_before_collection(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        prior_year = AcademicYear(
            school_id=ids["school"],
            name="2026 Academic Year",
            year=2026,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            status="closed",
        )
        session.add(prior_year)
        session.flush()
        prior_period = AcademicPeriod(
            academic_year_id=prior_year.id,
            school_id=ids["school"],
            name="Term 3",
            sequence=3,
            opening_date=date(2026, 9, 1),
            due_date=date(2026, 10, 1),
            closing_date=date(2026, 12, 1),
            status="closed",
        )
        session.add(prior_period)
        session.flush()
        session.add(
            LedgerEntry(
                school_id=ids["school"],
                period_id=prior_period.id,
                student_id=ids["learner"],
                entry_type="fee_charge",
                amount=Decimal("50000"),
                reference="PRIOR-2026-T3",
            )
        )
        session.commit()

    params = {"school_id": str(ids["school"]), "period_id": str(ids["period"])}
    search = client.get("/api/v1/payment-desk/learners", params={**params, "q": "PAY-001"})
    assert search.status_code == 200, search.text
    assert Decimal(search.json()[0]["account_balance"]) == Decimal("450000")
    obligation_url = f"/api/v1/payment-desk/learners/{ids['learner']}/obligations"
    before = client.get(obligation_url, params=params)
    assert before.status_code == 200, before.text
    assert Decimal(before.json()["account_balance"]) == Decimal("450000")
    assert before.json()["balance_carry_required"] is True

    payment = payment_payload(ids)
    rejected = client.post("/api/v1/payments", json=payment)
    assert rejected.status_code == 409, rejected.text
    assert "Carry forward" in rejected.json()["detail"]
    with Session(engine) as session:
        assert session.scalar(select(func.count(Payment.id))) == 0
        session.add(
            LedgerEntry(
                school_id=ids["school"],
                period_id=ids["period"],
                student_id=ids["learner"],
                entry_type="carried_balance",
                amount=Decimal("50000"),
                reference="CARRY-2026-T3",
            )
        )
        session.commit()

    after = client.get(obligation_url, params=params)
    assert after.status_code == 200, after.text
    assert Decimal(after.json()["account_balance"]) == Decimal("450000")
    assert after.json()["balance_carry_required"] is False
    posted = client.post("/api/v1/payments", json=payment)
    assert posted.status_code == 201, posted.text


def test_correction_is_linked_idempotent_and_restores_balances(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    original = client.post("/api/v1/payments", json=payment_payload(ids)).json()
    correction_payload = {
        "action": "refund",
        "amount": 50_000,
        "reason": "Duplicate amount confirmed by the bursar",
        "idempotency_key": "refund-request-0001",
    }
    corrected = client.post(
        f"/api/v1/payments/{original['id']}/corrections", json=correction_payload
    )
    assert corrected.status_code == 200, corrected.text
    correction = corrected.json()
    assert correction["transaction_type"] == "refund"
    assert Decimal(correction["amount"]) == Decimal("-50000")
    assert correction["original_payment_id"] == original["id"]
    assert correction["receipt_no"].endswith("000002")

    retried = client.post(f"/api/v1/payments/{original['id']}/corrections", json=correction_payload)
    assert retried.status_code == 200, retried.text
    assert retried.json()["id"] == correction["id"]
    with Session(engine) as session:
        assert session.scalar(select(func.count(Payment.id))) == 2
        assert session.scalar(select(func.count(SettlementAnchor.id))) == 2
        persisted = session.get(Payment, uuid.UUID(original["id"]))
        assert persisted.status == "partially_refunded"
        assert session.scalar(
            select(func.sum(LedgerEntry.amount)).where(LedgerEntry.student_id == ids["learner"])
        ) == Decimal("200000")

    report = client.get(
        "/api/v1/reports/collections",
        params={
            "school_id": str(ids["school"]),
            "period_id": str(ids["period"]),
            "start_date": "2020-01-01",
            "end_date": "2030-12-31",
        },
    )
    register = client.get(
        "/api/v1/payments",
        params={"school_id": str(ids["school"]), "period_id": str(ids["period"])},
    )
    assert register.status_code == 200, register.text
    assert {item["transaction_type"] for item in register.json()} == {"receipt", "refund"}
    assert report.status_code == 200, report.text
    assert Decimal(report.json()["collected"]) == Decimal("200000")
    assert report.json()["transaction_count"] == 2

    reissue = client.post(
        f"/api/v1/payments/{original['id']}/reissues",
        json={"reason": "Guardian requested a replacement copy"},
    )
    assert reissue.status_code == 200, reissue.text
    receipt = client.get(f"/api/v1/payments/{original['id']}/receipt").json()
    assert receipt["reissue_count"] == 1
    assert Decimal(receipt["corrected_total"]) == Decimal("50000")


def test_invalid_split_and_cross_school_requests_leave_no_partial_history(
    payment_workspace,
) -> None:
    engine, ids, client = payment_workspace
    invalid = payment_payload(ids)
    invalid["allocations"][0]["amount"] = 150_001
    response = client.post("/api/v1/payments", json=invalid)
    assert response.status_code == 422, response.text
    forbidden = client.get(
        "/api/v1/payment-channels", params={"school_id": str(ids["other_school"])}
    )
    assert forbidden.status_code == 403
    with Session(engine) as session:
        assert session.scalar(select(func.count(Payment.id))) == 0
        assert session.scalar(select(func.count(PaymentAllocation.id))) == 0


def test_dashboard_gross_debt_and_receipt_totals_agree_after_refund(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        person = Person(first_name="Former", last_name="Credit")
        session.add(person)
        session.flush()
        learner = Student(
            school_id=ids["school"],
            person_id=person.id,
            admission_no="CREDIT-001",
            gender="other",
            status="completed",
        )
        session.add(learner)
        session.flush()
        session.add(
            LedgerEntry(
                school_id=ids["school"],
                period_id=ids["period"],
                student_id=learner.id,
                entry_type="opening_balance",
                amount=Decimal("-500000"),
                reference="CREDIT-OPENING",
            )
        )
        session.commit()

    original = client.post("/api/v1/payments", json=payment_payload(ids))
    assert original.status_code == 201, original.text
    refund = client.post(
        f"/api/v1/payments/{original.json()['id']}/corrections",
        json={
            "action": "refund",
            "amount": 50000,
            "reason": "Confirmed duplicate collection",
            "idempotency_key": "dashboard-refund-001",
        },
    )
    assert refund.status_code == 200, refund.text
    params = {"school_id": str(ids["school"]), "period_id": str(ids["period"])}
    dashboard = client.get("/api/v1/dashboard", params=params)
    register = client.get("/api/v1/payments/register", params=params)
    report = client.get(
        "/api/v1/reports/collections",
        params={**params, "start_date": "2020-01-01", "end_date": "2030-12-31"},
    )
    assert dashboard.status_code == register.status_code == report.status_code == 200
    metrics = dashboard.json()["metrics"]
    assert Decimal(metrics["billed"]) == Decimal("400000")
    assert Decimal(metrics["collected"]) == Decimal("200000")
    assert Decimal(metrics["outstanding"]) == Decimal("200000")
    assert metrics["activeLearners"] == 1
    assert metrics["accountsInArrears"] == 1
    assert dashboard.json()["activity"][0]["status"] == "POSTED"
    assert sum(
        (Decimal(day["amount"]) for day in dashboard.json()["dailyCollections"]), Decimal("0")
    ) == Decimal("200000")
    summary = register.json()["summary"]
    assert summary["receipts"] == 1
    assert summary["corrections"] == 1
    assert Decimal(summary["net_collected"]) == Decimal(report.json()["collected"])


def test_receipt_register_paginates_all_period_rows_and_filters_server_side(
    payment_workspace,
) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        for number in range(205):
            payment = Payment(
                school_id=ids["school"],
                period_id=ids["period"],
                receipt_no=f"PAGE-RECEIPT-{number:06d}",
                external_reference=f"PAGE-SOURCE-{number:06d}",
                payer_name="Sarah Kato",
                channel="cash" if number % 2 else "schoolpay",
                amount=Decimal("1"),
            )
            session.add(payment)
            session.flush()
            session.add_all(
                [
                    PaymentAllocation(
                        payment_id=payment.id,
                        student_id=ids["learner"],
                        allocation_type="fees",
                        amount=Decimal("1"),
                    ),
                    SettlementAnchor(
                        payment_id=payment.id,
                        commitment_hash=f"{number + 1:064x}",
                        status="pending",
                    ),
                    LedgerEntry(
                        school_id=ids["school"],
                        period_id=ids["period"],
                        student_id=ids["learner"],
                        entry_type="payment",
                        amount=Decimal("-1"),
                        payment_id=payment.id,
                        reference=f"PAGE-LEDGER-{number:06d}",
                    ),
                ]
            )
        session.commit()

    base = {"school_id": str(ids["school"]), "period_id": str(ids["period"])}
    first = client.get("/api/v1/payments/register", params=base)
    last = client.get("/api/v1/payments/register", params={**base, "page": 9})
    assert first.status_code == last.status_code == 200
    assert first.json()["total"] == last.json()["total"] == 205
    assert len(first.json()["items"]) == 25
    assert len(last.json()["items"]) == 5
    assert not {item["id"] for item in first.json()["items"]} & {
        item["id"] for item in last.json()["items"]
    }
    assert first.json()["summary"] == {
        "receipts": 205,
        "corrections": 0,
        "net_collected": "205.00",
    }
    exact = client.get("/api/v1/payments/register", params={**base, "q": "PAGE-RECEIPT-000201"})
    assert exact.status_code == 200
    assert exact.json()["total"] == 1
    assert exact.json()["items"][0]["receipt_no"] == "PAGE-RECEIPT-000201"
    literal_wildcard = client.get("/api/v1/payments/register", params={**base, "q": "%"})
    assert literal_wildcard.status_code == 200
    assert literal_wildcard.json()["total"] == 0
    schoolpay = client.get("/api/v1/payments/register", params={**base, "channel": "schoolpay"})
    assert schoolpay.status_code == 200
    assert schoolpay.json()["total"] == 103
    assert (
        client.get("/api/v1/payments/register", params={**base, "page_size": 101}).status_code
        == 422
    )
    assert (
        client.get(
            "/api/v1/payments/register", params={**base, "transaction_type": "invalid"}
        ).status_code
        == 422
    )
    assert (
        client.get(
            "/api/v1/payments/register",
            params={**base, "school_id": str(ids["other_school"])},
        ).status_code
        == 403
    )


def test_receipt_register_filters_uganda_day_amount_and_order(payment_workspace) -> None:
    engine, ids, client = payment_workspace
    with Session(engine) as session:
        for day, amount in ((10, Decimal("10")), (11, Decimal("20")), (12, Decimal("30"))):
            payment = Payment(
                school_id=ids["school"],
                period_id=ids["period"],
                receipt_no=f"FILTER-R-{day}",
                external_reference=f"FILTER-S-{day}",
                channel="cash",
                amount=amount,
                received_at=datetime(2027, 1, day, 22, 30, tzinfo=UTC),
            )
            session.add(payment)
            session.flush()
            session.add_all(
                [
                    PaymentAllocation(
                        payment_id=payment.id,
                        student_id=ids["learner"],
                        allocation_type="fees",
                        amount=amount,
                    ),
                    SettlementAnchor(
                        payment_id=payment.id,
                        commitment_hash=f"{day:064x}",
                        status="pending",
                    ),
                ]
            )
        session.commit()

    base = {"school_id": str(ids["school"]), "period_id": str(ids["period"])}
    url = "/api/v1/payments/register"
    latest = client.get(url, params=base)
    assert latest.status_code == 200, latest.text
    assert [item["amount"] for item in latest.json()["items"]] == ["30.00", "20.00", "10.00"]
    day = client.get(
        url, params={**base, "start_date": "2027-01-12", "end_date": "2027-01-12"}
    )
    assert day.status_code == 200, day.text
    assert [item["amount"] for item in day.json()["items"]] == ["20.00"]
    assert day.json()["summary"]["net_collected"] == "60.00"
    amount = client.get(url, params={**base, "min_amount": "15", "max_amount": "25"})
    assert amount.status_code == 200, amount.text
    assert [item["amount"] for item in amount.json()["items"]] == ["20.00"]
    oldest = client.get(url, params={**base, "sort_order": "asc"})
    assert [item["amount"] for item in oldest.json()["items"]] == ["10.00", "20.00", "30.00"]
    assert client.get(
        url, params={**base, "start_date": "2027-01-13", "end_date": "2027-01-12"}
    ).status_code == 422
    assert client.get(
        url, params={**base, "min_amount": "30", "max_amount": "10"}
    ).status_code == 422
    assert client.get(url, params={**base, "sort_by": "payer_name"}).status_code == 422
