from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.identity import get_owner_id
from app.schemas.workout import WorkoutCreate, WorkoutOut
from app.services.workouts import create_workout, list_workouts

router = APIRouter(prefix="/api/v1/workouts", tags=["workouts"])


@router.post("", response_model=WorkoutOut, status_code=201)
def create(payload: WorkoutCreate, owner_id: str = Depends(get_owner_id), db: Session = Depends(get_db)):
    return create_workout(db, owner_id, payload)


@router.get("", response_model=list[WorkoutOut])
def history(
    limit: int | None = Query(default=None, ge=1, le=500),
    owner_id: str = Depends(get_owner_id),
    db: Session = Depends(get_db),
):
    """The calling device's own sessions, newest first. There is no way to ask for another user's."""
    return list_workouts(db, owner_id, limit)
