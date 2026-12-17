import json

from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.workout import WorkoutSession
from app.schemas.workout import WorkoutCreate


def create_workout(db: Session, owner_id: str, payload: WorkoutCreate) -> WorkoutSession:
    # The owner always comes from the caller's device token, never from the request body.
    data = payload.model_dump()
    issues = data.pop("form_issues")
    item = WorkoutSession(user_id=owner_id, **data, form_issues=json.dumps(issues) if issues is not None else None)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def list_workouts(db: Session, owner_id: str, limit: int | None = None) -> list[WorkoutSession]:
    query = (
        select(WorkoutSession)
        .where(WorkoutSession.user_id == owner_id)
        .order_by(WorkoutSession.started_at.desc(), WorkoutSession.id.desc())
    )
    if limit is not None:
        query = query.limit(limit)
    return list(db.scalars(query).all())
