from datetime import datetime, timezone
from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.db import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class WorkoutSession(Base):
    __tablename__ = "workout_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # SHA-256 of the owning device's token (see app.core.identity); never sent to clients.
    user_id: Mapped[str] = mapped_column(String(128), index=True)
    exercise: Mapped[str] = mapped_column(String(32), index=True)
    reps: Mapped[int] = mapped_column(Integer, default=0)
    average_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Session details. Nullable, so older clients and rows saved before they existed stay valid.
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    reps_not_counted: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # JSON list of {"issue": str, "count": int}, most frequent first.
    form_issues: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Always UTC. SQLite drops the zone, so WorkoutOut re-attaches it when serialising.
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
