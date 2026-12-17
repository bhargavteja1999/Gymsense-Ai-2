import type { WorkoutSessionItem } from '../services/api'
import type { Exercise } from '../types'
import { EXERCISE_LABELS } from './exerciseInfo'

const EXERCISE_ORDER: Exercise[] = ['squat', 'pushup', 'curl']
/** Sessions shown in the score chart and the table, so the table is the chart's data view. */
const RECENT_LIMIT = 8

function formatDate(value: string, withYear = true) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, withYear
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { day: 'numeric', month: 'short' })
}

function labelFor(exercise: string) {
  return EXERCISE_LABELS[exercise as Exercise] ?? exercise
}

function isScore(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, value))
}

/** Summarises saved sessions. Every number here is derived from the history passed in. */
export function ProgressSection({ history, unavailable = false }: { history: WorkoutSessionItem[]; unavailable?: boolean }) {
  const sessions = history.length
  const totalReps = history.reduce((sum, item) => sum + item.reps, 0)
  const scores = history.map((item) => item.average_score).filter(isScore)
  const averageScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const bestScore = scores.length ? Math.round(Math.max(...scores)) : null

  const byExercise = EXERCISE_ORDER.map((id) => {
    const items = history.filter((item) => item.exercise === id)
    return { id, sessions: items.length, reps: items.reduce((sum, item) => sum + item.reps, 0) }
  })
  const maxReps = Math.max(1, ...byExercise.map((entry) => entry.reps))

  const recent = [...history]
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
    .slice(0, RECENT_LIMIT)
  // Oldest first, so the chart reads left to right in time.
  const timeline = [...recent].reverse()
  const timelineScores = timeline.map((item) => item.average_score).filter(isScore)
  const timelineAverage = timelineScores.length
    ? Math.round(timelineScores.reduce((a, b) => a + b, 0) / timelineScores.length)
    : null
  const latestScored = [...timeline].reverse().find((item) => isScore(item.average_score))

  return (
    <section id="progress" className="section" tabIndex={-1} aria-labelledby="progress-title">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">
            <span className="eyebrow-index">03</span> Progress
          </p>
          <h2 id="progress-title">Your training history</h2>
          <p className="section-lede">Every number here comes from the camera sessions you have saved.</p>
        </div>

        {sessions === 0 ? (
          <div className="empty-state">
            <h3>{unavailable ? 'Workout history is unavailable' : 'No saved sessions yet'}</h3>
            <p>
              {unavailable
                ? 'The GymSense backend could not be reached, so saved sessions cannot be shown. Start the backend and reload the page.'
                : 'Finish a camera session and choose Save session. Your reps and form scores will appear here.'}
            </p>
          </div>
        ) : (
          <div className="progress-layout">
            <dl className="stat-strip">
              <div className="stat">
                <dt>Sessions</dt>
                <dd>{sessions}</dd>
              </div>
              <div className="stat">
                <dt>Total reps</dt>
                <dd>{totalReps}</dd>
              </div>
              <div className="stat">
                <dt>Average form score</dt>
                <dd>{averageScore !== null ? averageScore : '—'}</dd>
              </div>
              <div className="stat">
                <dt>Best form score</dt>
                <dd>{bestScore !== null ? bestScore : '—'}</dd>
              </div>
            </dl>

            <figure className="panel chart-card">
              <figcaption className="panel-head">
                <h3>Form score by session</h3>
                <span className="panel-note">
                  Last {timeline.length} {timeline.length === 1 ? 'session' : 'sessions'}, out of 100
                </span>
              </figcaption>

              <div className="score-chart">
                <div className="score-axis" aria-hidden="true">
                  <span>100</span>
                  <span>50</span>
                  <span>0</span>
                </div>
                <div className="score-plot">
                  <div className="score-grid" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  {timelineAverage !== null && (
                    <div className="score-average" style={{ bottom: `${clampScore(timelineAverage)}%` }} aria-hidden="true">
                      <span>Avg {timelineAverage}</span>
                    </div>
                  )}
                  <ol className="score-columns" aria-label="Form score for each recent session, oldest first">
                    {timeline.map((item) => {
                      const score = item.average_score
                      const scored = isScore(score)
                      const text = `${formatDate(item.started_at)}, ${labelFor(item.exercise)}: ${
                        scored ? `form score ${Math.round(score)} out of 100` : 'no form score'
                      }`
                      return (
                        <li key={item.id} className="score-slot" tabIndex={0} aria-label={text}>
                          {scored ? (
                            <span className="score-column" style={{ height: `${clampScore(score)}%` }}>
                              {item === latestScored && <span className="score-cap">{Math.round(score)}</span>}
                            </span>
                          ) : (
                            <span className="score-missing" aria-hidden="true" />
                          )}
                          <span className="chart-tooltip" role="presentation">
                            <strong>{scored ? Math.round(score) : '—'}</strong>
                            <span>
                              {labelFor(item.exercise)} · {formatDate(item.started_at, false)}
                            </span>
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              </div>
              <div className="score-dates" aria-hidden="true">
                <span>{timeline.length ? formatDate(timeline[0].started_at, false) : ''}</span>
                <span>{timeline.length > 1 ? formatDate(timeline[timeline.length - 1].started_at, false) : ''}</span>
              </div>
            </figure>

            <div className="panel breakdown-card">
              <div className="panel-head">
                <h3>Reps by exercise</h3>
                <span className="panel-note">All saved sessions</span>
              </div>
              <ul className="breakdown-list">
                {byExercise.map((entry) => (
                  <li key={entry.id}>
                    <div className="breakdown-row">
                      <span className="breakdown-name">
                        {labelFor(entry.id)}
                        <span className="breakdown-sessions">
                          {entry.sessions} {entry.sessions === 1 ? 'session' : 'sessions'}
                        </span>
                      </span>
                      <span className="breakdown-value">{entry.reps}</span>
                    </div>
                    <div className="breakdown-track" aria-hidden="true">
                      <div className="breakdown-fill" style={{ width: `${(entry.reps / maxReps) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="panel sessions-card">
              <div className="panel-head">
                <h3>Recent sessions</h3>
                <span className="panel-note">Newest first</span>
              </div>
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
                        <td className="num">{isScore(item.average_score) ? Math.round(item.average_score) : '—'}</td>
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
