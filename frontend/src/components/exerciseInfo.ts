import squatPhoto from '../assets/photos/exercise-squat.jpg'
import pushupPhoto from '../assets/photos/exercise-pushup.jpg'
import curlPhoto from '../assets/photos/exercise-curl.jpg'
import type { Exercise } from '../types'

/** Display names, matching the options in the workout exercise selector. */
export const EXERCISE_LABELS: Record<Exercise, string> = {
  squat: 'Squat',
  pushup: 'Push-up',
  curl: 'Bicep curl',
}

export interface ExercisePhoto {
  src: string
  alt: string
  /** CSS object-position keeping the athlete and equipment in frame in the exercise card. */
  cardPosition: string
}

/**
 * One photo per exercise, each a man performing that exact movement.
 * Sources and licences are listed in src/assets/photos/CREDITS.md.
 */
export const EXERCISE_PHOTOS: Record<Exercise, ExercisePhoto> = {
  squat: {
    src: squatPhoto,
    alt: 'A man squatting with a barbell across his shoulders inside a squat rack',
    cardPosition: '50% 46%',
  },
  pushup: {
    src: pushupPhoto,
    alt: 'A man in a push-up, gripping hex dumbbells as handles on gym matting',
    cardPosition: '50% 55%',
  },
  curl: {
    src: curlPhoto,
    alt: 'A man curling a dumbbell with one arm',
    cardPosition: '42% 40%',
  },
}

