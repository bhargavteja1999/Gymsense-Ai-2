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

interface ExercisePhoto {
  src: string
  alt: string
  /** CSS object-position keeping the person in frame in the exercise card. */
  cardPosition: string
  /** CSS object-position keeping the person in frame in the hero. */
  heroPosition: string
}

/** One photo per exercise, each showing that exact movement. */
export const EXERCISE_PHOTOS: Record<Exercise, ExercisePhoto> = {
  squat: {
    src: squatPhoto,
    alt: 'A man holding a bodyweight squat in a bright living room',
    cardPosition: '50% 74%',
    heroPosition: '50% 68%',
  },
  pushup: {
    src: pushupPhoto,
    alt: 'A man in a push-up plank on a blue mat at home',
    cardPosition: '40% 50%',
    heroPosition: '42% 50%',
  },
  curl: {
    src: curlPhoto,
    alt: 'A smiling woman curling a small red dumbbell at home',
    cardPosition: '52% 45%',
    heroPosition: '55% 40%',
  },
}
