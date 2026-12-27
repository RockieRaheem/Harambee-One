"""Preserve reviewed same-term learner placement changes.

Revision ID: e4b1c9d7f205
Revises: a0c4e8f9d217
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e4b1c9d7f205"
down_revision: str | None = "a0c4e8f9d217"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "learner_placement_changes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "school_id", sa.Uuid(), sa.ForeignKey("schools.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column(
            "student_id",
            sa.Uuid(),
            sa.ForeignKey("students.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "period_id",
            sa.Uuid(),
            sa.ForeignKey("academic_periods.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("request_key", sa.String(80), nullable=False),
        sa.Column(
            "source_class_id", sa.Uuid(), sa.ForeignKey("academic_classes.id"), nullable=False
        ),
        sa.Column("source_stream_id", sa.Uuid(), sa.ForeignKey("streams.id")),
        sa.Column(
            "target_class_id", sa.Uuid(), sa.ForeignKey("academic_classes.id"), nullable=False
        ),
        sa.Column("target_stream_id", sa.Uuid(), sa.ForeignKey("streams.id")),
        sa.Column("source_label", sa.String(180), nullable=False),
        sa.Column("target_label", sa.String(180), nullable=False),
        sa.Column("period_label", sa.String(120), nullable=False),
        sa.Column("reason", sa.String(500), nullable=False),
        sa.Column("balance_at_move", sa.Numeric(18, 2), nullable=False),
        sa.Column("fee_status", sa.String(32), nullable=False),
        sa.Column("requirement_status", sa.String(32), nullable=False),
        sa.Column("actor", sa.String(254), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.UniqueConstraint("school_id", "request_key", name="uq_placement_change_request"),
        sa.CheckConstraint(
            "source_class_id <> target_class_id OR "
            "source_stream_id IS DISTINCT FROM target_stream_id",
            name="ck_placement_change_is_movement",
        ),
    )
    op.create_index(
        "ix_placement_change_school_student_time",
        "learner_placement_changes",
        ["school_id", "student_id", "created_at"],
    )
    op.execute("ALTER TABLE public.learner_placement_changes ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON TABLE public.learner_placement_changes FROM anon, authenticated")
    op.execute(
        """
        CREATE FUNCTION private.validate_learner_placement_change()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM public.students s
            JOIN public.academic_periods p ON p.id = NEW.period_id
            JOIN public.academic_classes source_class ON source_class.id = NEW.source_class_id
            JOIN public.academic_classes target_class ON target_class.id = NEW.target_class_id
            WHERE s.id = NEW.student_id
              AND s.school_id = NEW.school_id
              AND p.school_id = NEW.school_id
              AND source_class.school_id = NEW.school_id
              AND target_class.school_id = NEW.school_id
          ) THEN
            RAISE EXCEPTION 'Placement evidence crosses a school boundary';
          END IF;
          IF NEW.source_stream_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.streams
            WHERE id = NEW.source_stream_id AND class_id = NEW.source_class_id
          ) THEN
            RAISE EXCEPTION 'Source stream does not belong to source class';
          END IF;
          IF NEW.target_stream_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.streams
            WHERE id = NEW.target_stream_id AND class_id = NEW.target_class_id
          ) THEN
            RAISE EXCEPTION 'Target stream does not belong to target class';
          END IF;
          RETURN NEW;
        END; $$
        """
    )
    op.execute(
        "REVOKE ALL ON FUNCTION private.validate_learner_placement_change() "
        "FROM PUBLIC, anon, authenticated"
    )
    op.execute(
        "CREATE TRIGGER learner_placement_changes_validate BEFORE INSERT "
        "ON public.learner_placement_changes FOR EACH ROW "
        "EXECUTE FUNCTION private.validate_learner_placement_change()"
    )
    op.execute(
        """
        CREATE FUNCTION private.protect_learner_placement_change()
        RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
        BEGIN
          RAISE EXCEPTION 'Learner placement evidence is immutable';
        END; $$
        """
    )
    op.execute(
        "REVOKE ALL ON FUNCTION private.protect_learner_placement_change() "
        "FROM PUBLIC, anon, authenticated"
    )
    op.execute(
        "CREATE TRIGGER learner_placement_changes_immutable BEFORE UPDATE OR DELETE "
        "ON public.learner_placement_changes FOR EACH ROW "
        "EXECUTE FUNCTION private.protect_learner_placement_change()"
    )


def downgrade() -> None:
    op.execute(
        "DROP TRIGGER IF EXISTS learner_placement_changes_immutable "
        "ON public.learner_placement_changes"
    )
    op.execute(
        "DROP TRIGGER IF EXISTS learner_placement_changes_validate "
        "ON public.learner_placement_changes"
    )
    op.execute("DROP FUNCTION IF EXISTS private.protect_learner_placement_change()")
    op.execute("DROP FUNCTION IF EXISTS private.validate_learner_placement_change()")
    op.drop_index("ix_placement_change_school_student_time", table_name="learner_placement_changes")
    op.drop_table("learner_placement_changes")
