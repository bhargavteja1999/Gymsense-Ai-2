import type { Exercise } from '../types'
import { ArrowRightIcon } from './icons'
import { EXERCISE_LABELS, EXERCISE_PHOTOS } from './exerciseInfo'
import { linkClick, workoutPath } from '../router'

interface ExerciseCard {
  id: Exercise
  focus: string
  checks: string
}

// Copy describes what src/ai/exerciseEngine.ts actually measures for each movement.
const CARDS: ExerciseCard[] = [
  {
    id: 'squat',
    focus: 'Legs and glutes',
    checks: 'Knee angle sets your depth and counts each rep.',
  },
  {
    id: 'pushup',
    focus: 'Chest, arms and core',
    checks: 'Elbow bend per rep and a straight body line.',
  },
  {
    id: 'curl',
    focus: 'Biceps',
    checks: 'Elbow angle through the curl and upper-arm swing.',
  },
]

/** Each card opens that exercise's own workout page, where the camera starts already set to it. */
export function ExerciseCards() {
  return (
    <section id="exercises" className="section" tabIndex={-1} aria-labelledby="exercises-title">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">
            <span className="eyebrow-index">02</span> Exercises
          </p>
          <h2 id="exercises-title">Choose your exercise</h2>
          <p className="section-lede">
            Pick a movement to open its workout page. Your camera turns on and tracking starts for that exercise.
          </p>
        </div>

        <ul className="exercise-grid">
          {CARDS.map((card) => {
            const photo = EXERCISE_PHOTOS[card.id]
            const label = EXERCISE_LABELS[card.id]
            const href = workoutPath(card.id)
            return (
              <li key={card.id}>
                <a
                  href={href}
                  className="exercise-card"
                  onClick={linkClick(href)}
                  aria-label={`Open the ${label.toLowerCase()} workout with camera tracking`}
                >
                  <span className="exercise-media">
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      loading="lazy"
                      decoding="async"
                      style={{ objectPosition: photo.cardPosition }}
                    />
                  </span>
                  <span className="exercise-body">
                    <span className="exercise-name">{label}</span>
                    <span className="exercise-focus">{card.focus}</span>
                    <span className="exercise-text">{card.checks}</span>
                    <span className="exercise-action" aria-hidden="true">
                      Start tracking
                      <span className="exercise-arrow">
                        <ArrowRightIcon />
                      </span>
                    </span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
