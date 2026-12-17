import { useEffect, useState } from 'react'
import { getWorkouts, type WorkoutSessionItem } from './services/api'
import { Navbar } from './components/Navbar'
import { Hero } from './components/Hero'
import { ExerciseCards } from './components/ExerciseCards'
import { Features } from './components/Features'
import { ProgressSection } from './components/ProgressSection'
import { AmbientBackground } from './components/AmbientBackground'
import { goToSection } from './components/navigation'
import { WorkoutPage } from './pages/WorkoutPage'
import { navigate, useRoute, workoutPath } from './router'

const USER_ID = 'demo-user'

export default function App() {
  const route = useRoute()
  const [history, setHistory] = useState<WorkoutSessionItem[]>([])
  const [historyError, setHistoryError] = useState(false)

  useEffect(() => {
    loadHistory()
  }, [])

  // A new page starts at its top, or at the section named in the URL (e.g. /#exercises).
  useEffect(() => {
    const hash = window.location.hash.slice(1)
    if (route.name === 'home' && hash) {
      requestAnimationFrame(() => goToSection(hash))
    } else {
      window.scrollTo(0, 0)
    }
  }, [route.name, route.name === 'workout' ? route.exercise : null])

  async function loadHistory() {
    try {
      const items = await getWorkouts(USER_ID)
      setHistory(items)
      setHistoryError(false)
    } catch {
      setHistoryError(true) // the backend is optional; Progress explains the empty state
    }
  }

  const onWorkout = route.name === 'workout'

  return (
    <div className="app" id="top">
      <AmbientBackground suspended={onWorkout} />
      <a className="skip-link" href={onWorkout ? '#workout' : '#exercises'}>
        {onWorkout ? 'Skip to workout' : 'Skip to exercises'}
      </a>

      <Navbar onHome={!onWorkout} />

      <main>
        {route.name === 'workout' ? (
          <WorkoutPage
            key={`${route.exercise}-${route.demo}`}
            exercise={route.exercise}
            demo={route.demo}
            userId={USER_ID}
            onSaved={loadHistory}
          />
        ) : (
          <>
            <Hero onStartWorkout={() => goToSection('exercises')} onStartDemo={() => navigate(workoutPath('squat', true))} />
            <Features />
            <ExerciseCards />
            <ProgressSection history={history} unavailable={historyError} />
          </>
        )}
      </main>
    </div>
  )
}
