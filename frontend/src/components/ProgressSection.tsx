import type { WorkoutSessionItem } from '../services/api'
import type { Exercise } from '../types'
import { EXERCISE_LABELS } from './exerciseInfo'

const EXERCISE_ORDER: Exercise[] = ['squat', 'pushup', 'curl']

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function labelFor(exercise: string) {
  return EXERCISE_LABELS[exercise as Exercise] ?? exercise
}

/** Summarises saved sessions. Every number here is derived from the history passed in. */
export function ProgressSection({ history }: { history: WorkoutSessionItem[] }) {
  const sessions = history.length
  const totalReps = history.reduce((sum, item) => sum + item.reps, 0)
  const scores = history
    .map((item) => item.average_score)
    .filter((score): score is number => typeof score === 'number' && Number.isFinite(score))
  const averageScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const bestScore = scores.length ? Math.round(Math.max(...scores)) : null

  const byExercise = EXERCISE_ORDER.map((id) => {
    const items = history.filter((item) => item.exercise === id)
    return { id, sessions: items.length, reps: items.reduce((sum, item) => sum + item.reps, 0) }
  })
  const maxReps = Math.max(1, ...byExercise.map((entry) => entry.reps))

  const recent = [...history]
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
    .slice(0, 6)

  return (
    <section id="progress" className="section" tabIndex={-1} aria-labelledby="progress-title">
      <div className="container">
        <div className="section-head">
          <h2 id="progress-title">Your training history</h2>
          <p className="section-lede">A summary of the workout sessions saved to the GymSense backend.</p>
        </div>

        {sessions === 0 ? (
          <div className="card empty-state">
            <h3>No saved sessions yet</h3>
            <p>
              Saved workouts will appear here with your reps and form scores. If you expected to see
              sessions, check that the GymSense backend is running.
            </p>
          </div>
        ) : (
          <div className="progress-layout">
            <dl className="stat-grid">
              <div className="stat card glass-panel">
                <dt>Sessions</dt>
                <dd>{sessions}</dd>
              </div>
              <div className="stat card glass-panel">
                <dt>Total reps</dt>
                <dd>{totalReps}</dd>
              </div>
              <div className="stat card glass-panel">
                <dt>Average form score</dt>
                <dd>{averageScore !== null ? averageScore : '—'}</dd>
              </div>
              <div className="stat card glass-panel">
                <dt>Best form score</dt>
                <dd>{bestScore !== null ? bestScore : '—'}</dd>
              </div>
            </dl>

            <div className="card breakdown-card">
              <h3>Reps by exercise</h3>
              <ul className="breakdown-list">
                {byExercise.map((entry) => (
                  <li key={entry.id}>
                    <div className="breakdown-row">
                      <span className="breakdown-name">{labelFor(entry.id)}</span>
                      <span className="breakdown-value">
                        {entry.reps} reps · {entry.sessions} {entry.sessions === 1 ? 'session' : 'sessions'}
                      </span>
                    </div>
                    <div className="breakdown-track" aria-hidden="true">
                      <div className="breakdown-fill" style={{ width: `${(entry.reps / maxReps) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card sessions-card">
              <h3>Recent sessions</h3>
              <div className="table-scroll">
                <table className="sessions-table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Exercise</th>
                      <th scope="col" className="num">Reps</th>
                      <th scope="col" className="num">Form score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((item) => (
                      <tr key={item.id}>
                        <td>{formatDate(item.started_at)}</td>
                        <td>{labelFor(item.exercise)}</td>
                        <td className="num">{item.reps}</td>
                        <td className="num">{item.average_score ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
