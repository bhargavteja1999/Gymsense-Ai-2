import type { Exercise } from '../types'
import { ArrowRightIcon, CheckIcon } from './icons'
import { EXERCISE_LABELS, EXERCISE_PHOTOS } from './exerciseInfo'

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
    checks: 'Knee angle sets your squat depth and counts each rep.',
  },
  {
    id: 'pushup',
    focus: 'Chest, arms and core',
    checks: 'Elbow bend per rep and a straight shoulder-to-ankle line.',
  },
  {
    id: 'curl',
    focus: 'Biceps',
    checks: 'Elbow angle through the curl and upper-arm swing.',
  },
]

interface ExerciseCardsProps {
  current: Exercise
  onSelect: (exercise: Exercise) => void
}

export function ExerciseCards({ current, onSelect }: ExerciseCardsProps) {
  return (
    <section id="exercises" className="section" tabIndex={-1} aria-labelledby="exercises-title">
      <div className="container">
        <div className="section-head">
          <h2 id="exercises-title">Pick a movement to coach</h2>
          <p className="section-lede">
            Each exercise has its own form rules. Choosing one resets the session and opens the workout.
          </p>
        </div>

        <ul className="exercise-grid">
          {CARDS.map((card) => {
            const selected = card.id === current
            const photo = EXERCISE_PHOTOS[card.id]
            return (
              <li key={card.id}>
                <button
                  type="button"
                  className={`exercise-card ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => onSelect(card.id)}
                >
                  <span className="exercise-media">
                    <img src={photo.src} alt={photo.alt} loading="lazy" style={{ objectPosition: photo.cardPosition }} />
                    {selected && (
                      <span className="exercise-badge glass">
                        <CheckIcon /> Selected
                      </span>
                    )}
                  </span>
                  <span className="exercise-body">
                    <span className="exercise-focus">{card.focus}</span>
                    <span className="exercise-name">{EXERCISE_LABELS[card.id]}</span>
                    <span className="exercise-text">{card.checks}</span>
                    <span className="exercise-action" aria-hidden="true">
                      <ArrowRightIcon />
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
