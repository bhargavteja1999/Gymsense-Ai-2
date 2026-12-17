import { ArrowRightIcon, PlayIcon } from './icons'

export type SessionState = 'idle' | 'active' | 'warning' | 'error'

interface HeroProps {
  onStartWorkout: () => void
  onStartDemo: () => void
}

/** Compact facts about how tracking works; each one is true of the shipped app. */
const INDICATORS = [
  { value: '17', label: 'Body keypoints tracked every frame' },
  { value: '3', label: 'Coached movements' },
  { value: '0', label: 'Wearables required' },
  { value: '100%', label: 'Pose tracking in your browser' },
]

export function Hero({ onStartWorkout, onStartDemo }: HeroProps) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="hero-kicker">
            <span className="hero-kicker-dot" aria-hidden="true" />
            Computer-vision workout coach
          </p>
          <h1 id="hero-title">
            Train with a coach that <em>watches your form.</em>
          </h1>
          <p className="hero-lede">
            GymSense follows your movement through your webcam, counts every rep and scores your technique
            on squats, push-ups and bicep curls, with pose estimation running right in your browser.
          </p>

          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={onStartWorkout}>
              Start workout
              <ArrowRightIcon />
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={onStartDemo}>
              <PlayIcon />
              Try demo mode
            </button>
          </div>
        </div>

        <ul className="hero-indicators" aria-label="At a glance">
          {INDICATORS.map((item) => (
            <li key={item.label}>
              <span className="hero-indicator-value">{item.value}</span>
              <span className="hero-indicator-label">{item.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
