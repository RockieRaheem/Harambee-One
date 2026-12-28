"""School-scoped historical placement labels for financial account discovery."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from harambeeone_api.models import (
    AcademicClass,
    AcademicPeriod,
    AcademicYear,
    Enrollment,
    Stream,
)


def last_placements(
    session: Session,
    *,
    school_id: uuid.UUID,
    through_period: AcademicPeriod,
    student_ids: set[uuid.UUID],
) -> dict[uuid.UUID, tuple[uuid.UUID | None, str | None, str | None]]:
    """Return each learner's latest placement no later than the selected period."""
    if not student_ids:
        return {}
    rows = session.execute(
        select(Enrollment.student_id, Enrollment.class_id, AcademicClass.name, Stream.name)
        .join(AcademicPeriod, AcademicPeriod.id == Enrollment.period_id)
        .join(AcademicYear, AcademicYear.id == AcademicPeriod.academic_year_id)
        .outerjoin(AcademicClass, AcademicClass.id == Enrollment.class_id)
        .outerjoin(Stream, Stream.id == Enrollment.stream_id)
        .where(
            Enrollment.student_id.in_(student_ids),
            AcademicPeriod.school_id == school_id,
            (AcademicYear.year < through_period.academic_year.year)
            | (
                (AcademicYear.year == through_period.academic_year.year)
                & (AcademicPeriod.sequence <= through_period.sequence)
            ),
        )
        .order_by(
            AcademicYear.year.desc(),
            AcademicPeriod.sequence.desc(),
            Enrollment.id.desc(),
        )
    ).all()
    placements: dict[uuid.UUID, tuple[uuid.UUID | None, str | None, str | None]] = {}
    for student_id, class_id, class_name, stream_name in rows:
        placements.setdefault(student_id, (class_id, class_name, stream_name))
    return placements
