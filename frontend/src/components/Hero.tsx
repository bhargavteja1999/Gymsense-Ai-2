import { ArrowRightIcon, BoltIcon, NoWearableIcon, PlayIcon, TargetIcon } from './icons'

export type SessionState = 'idle' | 'active' | 'warning' | 'error'

interface HeroProps {
  onStartWorkout: () => void
  onStartDemo: () => void
}

const TRUST = [
  { icon: <BoltIcon />, label: 'Real-time rep counting' },
  { icon: <TargetIcon />, label: 'Three coached movements' },
  { icon: <NoWearableIcon />, label: 'No wearable required' },
]

export function Hero({ onStartWorkout, onStartDemo }: HeroProps) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero-inner">
        <div className="hero-copy">
          <p className="hero-kicker">
            <span aria-hidden="true">✦</span> Computer-vision workout coach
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

          <ul className="hero-trust">
            {TRUST.map((item) => (
              <li key={item.label}>
                <span className="hero-trust-icon">{item.icon}</span>
                {item.label}
              </li>
            ))}
          </ul>
        </div>

      </div>
    </section>
  )
}
