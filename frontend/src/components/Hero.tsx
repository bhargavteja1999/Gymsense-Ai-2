import type { Exercise } from '../types'
import { CameraIcon, CounterIcon, PlayIcon, PoseIcon, SimulatorIcon } from './icons'
import { EXERCISE_LABELS, EXERCISE_PHOTOS } from './exerciseInfo'

export type SessionState = 'idle' | 'active' | 'warning' | 'error'

interface HeroProps {
  exercise: Exercise
  reps: number
  /** Live rolling form score from the current session; null before any frame is scored. */
  score: number | null
  /** Workout status, used to show a neutral ready state until tracking starts. */
  state: SessionState
  onStartCamera: () => void
  onStartDemo: () => void
}

const STATE_LABEL: Record<SessionState, string> = {
  idle: 'Ready to start',
  active: 'Tracking',
  warning: 'Check camera',
  error: 'Unavailable',
}

export function Hero({ exercise, reps, score, state, onStartCamera, onStartDemo }: HeroProps) {
  const photo = EXERCISE_PHOTOS[exercise]
  // Before a session produces a scored frame there is nothing real to show.
  const hasData = score !== null || reps > 0
  const label = state === 'idle' && hasData ? 'Stopped' : STATE_LABEL[state]

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="hero-badge">Computer-vision workout coach</p>
          <h1 id="hero-title">
            Train with a coach that <em>watches your form.</em>
          </h1>
          <p className="hero-lede">
            GymSense follows your movement through your webcam, counts every rep and scores your
            technique on squats, push-ups and bicep curls, with pose estimation running right in
            your browser.
          </p>

          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={onStartCamera}>
              <CameraIcon />
              Start camera
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={onStartDemo}>
              <PlayIcon />
              Try demo mode
            </button>
          </div>

          <ul className="hero-points">
            <li><CounterIcon /> Live rep count and form score</li>
            <li><PoseIcon /> Pose model runs on your device</li>
            <li><SimulatorIcon /> Demo mode, no camera needed</li>
          </ul>
        </div>

        <div className="hero-visual">
          <figure className="hero-photo">
            <img
              key={exercise}
              src={photo.src}
              alt={photo.alt}
              style={{ objectPosition: photo.heroPosition }}
              fetchPriority="high"
            />
          </figure>

          <div className="float-card glass" aria-hidden="true">
            <span className="float-label">{EXERCISE_LABELS[exercise]}</span>
            <span className="float-reps">
              <span className="float-value">{hasData ? reps : '—'}</span>
              <span className="float-unit">reps</span>
            </span>
            {score !== null && (
              <span className="float-score">
                Form score <strong>{score}</strong>/100
              </span>
            )}
            <span className={`float-state float-state-${hasData && state === 'idle' ? 'stopped' : state}`}>
              {label}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
