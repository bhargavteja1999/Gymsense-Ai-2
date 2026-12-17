import json
from datetime import datetime, timezone
from pydantic import BaseModel, Field, field_validator


EXERCISES = {"squat", "pushup", "curl"}


class FormIssue(BaseModel):
    """One kind of form problem and how many times it happened in the session."""
    issue: str = Field(min_length=1, max_length=120)
    count: int = Field(ge=1, le=100_000)


class WorkoutCreate(BaseModel):
    # No user_id: the owner is taken from the caller's device token (app.core.identity).
    exercise: str
    reps: int = Field(ge=0)
    average_score: int | None = Field(default=None, ge=0, le=100)
    feedback: str | None = Field(default=None, max_length=500)
    # Optional session details; clients that do not send them still save.
    duration_seconds: int | None = Field(default=None, ge=0, le=86_400)
    reps_not_counted: int | None = Field(default=None, ge=0, le=100_000)
    form_issues: list[FormIssue] | None = Field(default=None, max_length=10)

    @field_validator("exercise")
    @classmethod
    def validate_exercise(cls, value: str) -> str:
        if value not in EXERCISES:
            raise ValueError(f"Unsupported exercise. Must be one of: {sorted(EXERCISES)}")
        return value


class WorkoutOut(BaseModel):
    id: int
    exercise: str
    reps: int
    average_score: int | None
    feedback: str | None
    duration_seconds: int | None = None
    reps_not_counted: int | None = None
    form_issues: list[FormIssue] | None = None
    started_at: datetime

    model_config = {"from_attributes": True}

    @field_validator("form_issues", mode="before")
    @classmethod
    def parse_issues(cls, value):
        # Stored as JSON text; a row that cannot be read shows no issues rather than failing the whole history.
        if isinstance(value, str):
            try:
                return json.loads(value)
            except ValueError:
                return None
        return value

    @field_validator("started_at")
    @classmethod
    def as_utc(cls, value: datetime) -> datetime:
        # Stored values are UTC; a naive one (SQLite) must not be read as the browser's local time.
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
