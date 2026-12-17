# Gymsense-Ai-2
# GymSense AI — Computer Vision Workout Coach Prototype

## What this prototype proves

This is a browser-based MVP for the GymSense AI concept discussed earlier:

1. Opens the user's camera.
2. Detects a person's body pose using MoveNet.
3. Draws body landmarks over the live video.
4. Calculates joint/body angles.
5. Detects basic exercise phases.
6. Counts repetitions.
7. Produces simple real-time form feedback.
8. Shows a basic form score.

### Supported exercises

- Squat
- Push-up
- Bicep curl

## Tech stack

- React + TypeScript (Vite) frontend
- TensorFlow.js with MoveNet pose estimation
- Browser MediaDevices camera API
- FastAPI backend with SQLite (PostgreSQL in Docker) that stores workout history

Pose tracking and rep counting run entirely in the browser. **Saving sessions and the
history section need the backend running.**

## Run locally

You need two terminals: one for the backend, one for the frontend.

### 1. Backend (saves sessions, serves history)

From the `backend` folder. Create the virtual environment once:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```

Then start it (every time):

```powershell
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Check it at http://localhost:8000/health. It creates `gymsense.db` on first run and adds any
new columns to an existing database automatically.

> Use `.venv`, not the committed `venv` folder: that one was created on another computer and
> points at a Python install that does not exist here.

### 2. Frontend

From the `frontend` folder:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The dev server forwards `/api` to the backend on port 8000, so no
other setup is needed. To use a backend elsewhere, start the dev server with
`GYMSENSE_BACKEND=http://host:port`.

If **Save session** says the backend is not running, start step 1 and choose Save session again:
your reps stay on screen until you leave the workout page.

### Docker (everything in one command)

```bash
docker compose up --build
```

Then open http://localhost:8080.

### Tests

```powershell
cd backend;  .venv\Scripts\python -m pytest -q
cd frontend; npm test; npx tsc -b
```

## Recommended camera setup

For the first prototype test:

- Place the phone/laptop 2–3 meters away.
- Keep the complete body visible.
- Use good lighting.
- Avoid heavy occlusion.
- Start with a side-facing view for squats, push-ups and curls.
- Keep the camera approximately at waist/chest height where possible.

## Current limitations

This is deliberately an MVP, not a production fitness coach.

- It uses simple angle thresholds rather than a trained exercise-specific classifier.
- It mainly analyzes one side of the body.
- It does not yet personalize thresholds to body proportions.
- It does not handle all camera angles robustly.
- It does not identify every possible form mistake.
- Rep counting can fail when landmarks are occluded.
- The score is a prototype heuristic, not a scientifically validated fitness score.
- CDN dependencies require internet access.

## Production architecture after MVP validation

A stronger production version can evolve into:

Camera
→ Pose estimation
→ Landmark normalization
→ Exercise classifier
→ Rep/state machine
→ Form-error detection
→ Personalized feedback
→ Workout/session database
→ Progress analytics

Potential production components:

- MediaPipe Pose Landmarker or a stronger on-device pose model
- React/React Native or Flutter frontend
- FastAPI/Java/Spring Boot backend where server processing is required
- PostgreSQL
- Redis for short-lived session state
- Object storage only when users explicitly opt into recording
- Model monitoring and evaluation pipeline

## Important product principle

For the first validation, do NOT try to support every gym exercise.

Start with 3–5 exercises where pose landmarks can provide clear signals, validate:

- rep-count accuracy
- form-feedback accuracy
- latency
- camera robustness
- user experience

Then expand the exercise library.
