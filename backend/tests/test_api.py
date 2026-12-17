import os
import secrets
os.environ["DATABASE_URL"] = "sqlite:///./test.db"
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def device() -> dict[str, str]:
    """Headers for a brand-new device, so tests never see each other's rows."""
    return {"X-GymSense-Device": secrets.token_urlsafe(32)}


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_create_and_read_workout():
    me = device()
    payload = {"exercise": "squat", "reps": 10, "average_score": 88, "feedback": "Good depth"}
    response = client.post("/api/v1/workouts", json=payload, headers=me)
    assert response.status_code == 201
    data = response.json()
    assert data["reps"] == 10
    assert "user_id" not in data
    assert data["started_at"].endswith(("Z", "+00:00"))

    response = client.get("/api/v1/workouts", headers=me)
    assert response.status_code == 200
    items = response.json()
    assert len(items) == 1
    assert items[0]["exercise"] == "squat"


def test_history_is_private_to_each_device():
    alice, bob = device(), device()
    client.post("/api/v1/workouts", json={"exercise": "curl", "reps": 5}, headers=alice)
    # A user_id in the body must not let Bob write into someone else's history.
    client.post("/api/v1/workouts", json={"user_id": "anything", "exercise": "pushup", "reps": 7}, headers=bob)

    alice_items = client.get("/api/v1/workouts", headers=alice).json()
    bob_items = client.get("/api/v1/workouts", headers=bob).json()
    assert [i["exercise"] for i in alice_items] == ["curl"]
    assert [i["exercise"] for i in bob_items] == ["pushup"]


def test_history_newest_first_and_limit():
    me = device()
    for reps in (1, 2, 3):
        client.post("/api/v1/workouts", json={"exercise": "squat", "reps": reps}, headers=me)
    items = client.get("/api/v1/workouts", headers=me).json()
    assert [i["reps"] for i in items] == [3, 2, 1]
    assert [i["reps"] for i in client.get("/api/v1/workouts?limit=2", headers=me).json()] == [3, 2]


def test_device_token_required():
    assert client.get("/api/v1/workouts").status_code == 401
    assert client.get("/api/v1/workouts", headers={"X-GymSense-Device": "short"}).status_code == 401
    assert client.post("/api/v1/workouts", json={"exercise": "squat", "reps": 1}).status_code == 401
    # The old per-user URL no longer exists, so nobody can read history by guessing an ID.
    assert client.get("/api/v1/workouts/demo-user", headers=device()).status_code in (404, 405)


def test_session_details_are_saved_and_returned():
    me = device()
    payload = {
        "exercise": "pushup",
        "reps": 12,
        "average_score": 84,
        "feedback": "Most frequent issue: Hips are sagging (2x).",
        "duration_seconds": 95,
        "reps_not_counted": 3,
        "form_issues": [{"issue": "Hips are sagging", "count": 2}, {"issue": "Go lower", "count": 1}],
    }
    created = client.post("/api/v1/workouts", json=payload, headers=me)
    assert created.status_code == 201
    item = client.get("/api/v1/workouts", headers=me).json()[0]
    for key in ("reps", "average_score", "feedback", "duration_seconds", "reps_not_counted", "form_issues"):
        assert item[key] == payload[key], key


def test_older_clients_without_details_still_save():
    me = device()
    response = client.post("/api/v1/workouts", json={"exercise": "curl", "reps": 4}, headers=me)
    assert response.status_code == 201
    item = client.get("/api/v1/workouts", headers=me).json()[0]
    assert item["duration_seconds"] is None
    assert item["reps_not_counted"] is None
    assert item["form_issues"] is None


def test_session_details_are_validated():
    me = device()
    base = {"exercise": "squat", "reps": 1}
    bad = [
        {"duration_seconds": -1},
        {"reps_not_counted": -2},
        {"form_issues": [{"issue": "", "count": 1}]},
        {"form_issues": [{"issue": "x", "count": 0}]},
        {"form_issues": [{"issue": f"issue {i}", "count": 1} for i in range(11)]},
    ]
    for extra in bad:
        assert client.post("/api/v1/workouts", json={**base, **extra}, headers=me).status_code == 422, extra


def test_cors_allows_the_dev_server_on_127_0_0_1():
    response = client.options(
        "/api/v1/workouts",
        headers={"Origin": "http://127.0.0.1:5173", "Access-Control-Request-Method": "POST"},
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"


def test_database_from_an_older_version_is_upgraded(tmp_path):
    """A database created before the session-detail columns existed must accept new sessions."""
    from sqlalchemy import create_engine, inspect, text
    from app.core.db import add_missing_columns

    old = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with old.begin() as conn:
        conn.execute(text(
            "CREATE TABLE workout_sessions (id INTEGER NOT NULL PRIMARY KEY, user_id VARCHAR(128) NOT NULL, "
            "exercise VARCHAR(32) NOT NULL, reps INTEGER NOT NULL, average_score INTEGER, feedback TEXT, "
            "started_at DATETIME NOT NULL)"
        ))
        conn.execute(text(
            "INSERT INTO workout_sessions (user_id, exercise, reps, started_at) VALUES ('u', 'squat', 5, '2026-01-01')"
        ))

    added = add_missing_columns(old)
    assert sorted(added) == [
        "workout_sessions.duration_seconds",
        "workout_sessions.form_issues",
        "workout_sessions.reps_not_counted",
    ]
    columns = {c["name"] for c in inspect(old).get_columns("workout_sessions")}
    assert {"duration_seconds", "reps_not_counted", "form_issues"} <= columns
    assert add_missing_columns(old) == []  # running it again changes nothing
    with old.begin() as conn:
        assert conn.execute(text("SELECT reps FROM workout_sessions")).scalar() == 5  # old rows kept
