import { useEffect, useRef, useState } from 'react'
import { createPoseDetector } from './ai/poseService'
import { ExerciseEngine } from './ai/exerciseEngine'
import { POSE_CONNECTIONS } from './ai/geometry'
import { cameraError, canUseCamera, describeCameraError, type CameraErrorInfo } from './ai/cameraErrors'
import { getWorkouts, saveWorkout, type WorkoutSessionItem } from './services/api'
import type { Exercise, CoachingResult } from './types'
import { Navbar } from './components/Navbar'
import { Hero, type SessionState } from './components/Hero'
import { ExerciseCards } from './components/ExerciseCards'
import { Features } from './components/Features'
import { ProgressSection } from './components/ProgressSection'
import { AmbientBackground } from './components/AmbientBackground'
import { goToSection } from './components/navigation'
import { EXERCISE_LABELS } from './components/exerciseInfo'
import { AlertIcon, CameraIcon, CheckIcon, LightbulbIcon, PlayIcon, SaveIcon, StopIcon } from './components/icons'

const engine = new ExerciseEngine()
const USER_ID = 'demo-user'

/**
 * Where the workout session is in its lifecycle.
 * requesting: waiting for camera permission. loading: MoveNet initialising.
 * ready: camera and model up, waiting for the first pose. tracking: counting.
 */
type SessionPhase = 'idle' | 'requesting' | 'loading' | 'ready' | 'tracking' | 'no-person' | 'demo' | 'stopped' | 'error'
type SessionMode = 'camera' | 'demo'
type SaveState = 'idle' | 'saving' | 'saved' | 'failed'

const PHASE_STATUS: Record<SessionPhase, string> = {
  idle: 'Camera off',
  requesting: 'Waiting for camera permission…',
  loading: 'Loading MoveNet pose model…',
  ready: 'Ready. Step into frame to begin',
  tracking: 'Tracking',
  'no-person': 'No person detected',
  demo: 'Demo mode: motion simulator',
  stopped: 'Stopped',
  error: 'Camera unavailable',
}

function toSessionState(phase: SessionPhase): SessionState {
  if (phase === 'idle' || phase === 'stopped') return 'idle'
  if (phase === 'no-person') return 'warning'
  if (phase === 'error') return 'error'
  return 'active'
}

/** The detector is expensive to build, so one instance is shared by every camera session. */
let detectorPromise: Promise<any> | null = null
function getDetector() {
  if (!detectorPromise) {
    detectorPromise = createPoseDetector().catch((error) => {
      detectorPromise = null // allow a retry after a failed load
      throw error
    })
  }
  return detectorPromise
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const detectorRef = useRef<any>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | null>(null)
  const demoTimeRef = useRef(0)
  /** Incremented whenever a session starts or stops; async work from an older session checks it and bails out. */
  const sessionRef = useRef(0)
  /** The exercise the tracking loop scores. Read from the ref so a running loop never sees a stale value. */
  const exerciseRef = useRef<Exercise>('squat')
  const modeRef = useRef<SessionMode | null>(null)

  const [exercise, setExercise] = useState<Exercise>('squat')
  const [mode, setMode] = useState<SessionMode | null>(null)
  const [phase, setPhase] = useState<SessionPhase>('idle')
  const [error, setError] = useState<CameraErrorInfo | null>(null)
  const [feedback, setFeedback] = useState('Choose an exercise to start a session.')
  const [result, setResult] = useState<CoachingResult | null>(null)
  const [reps, setReps] = useState(0)
  const [history, setHistory] = useState<WorkoutSessionItem[]>([])
  const [historyError, setHistoryError] = useState(false)
  /** Which kind of session produced the metrics on screen; only camera sessions can be saved. */
  const [source, setSource] = useState<SessionMode | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('idle')

  useEffect(() => {
    loadHistory()
    return () => teardown()
  }, [])

  async function loadHistory() {
    try {
      const items = await getWorkouts(USER_ID)
      setHistory(items)
      setHistoryError(false)
    } catch {
      setHistoryError(true) // the backend is optional; Progress explains the empty state
    }
  }

  /** Releases the camera and stops any loop. Touches no React state, so it is safe on unmount. */
  function teardown() {
    sessionRef.current += 1
    modeRef.current = null
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    const canvas = canvasRef.current
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
  }

  /** Ends whatever was running and resets the engine for a new session of `next`. Returns the new session token. */
  function beginSession(next: Exercise, nextMode: SessionMode) {
    teardown()
    const token = sessionRef.current
    exerciseRef.current = next
    modeRef.current = nextMode
    engine.reset()
    setExercise(next)
    setMode(nextMode)
    setSource(nextMode)
    setReps(0)
    setResult(null)
    setError(null)
    setSaveState('idle')
    return token
  }

  function failSession(token: number, info: CameraErrorInfo) {
    if (token !== sessionRef.current) return
    teardown()
    setMode(null)
    setError(info)
    setPhase('error')
    setFeedback(info.message)
  }

  /**
   * Starts a camera session for `next`. Called directly from click handlers so
   * getUserMedia runs inside the user's gesture.
   */
  async function startCamera(next: Exercise = exerciseRef.current) {
    const token = beginSession(next, 'camera')

    if (!canUseCamera()) {
      failSession(token, cameraError('unsupported'))
      return
    }

    setPhase('requesting')
    setFeedback('Choose Allow when your browser asks to use the camera.')

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
    } catch (err) {
      console.error(err)
      failSession(token, describeCameraError(err))
      return
    }

    if (token !== sessionRef.current) {
      // The user stopped or switched exercise while the permission prompt was open.
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    streamRef.current = stream
    stream.getVideoTracks()[0]?.addEventListener('ended', () => failSession(token, cameraError('disconnected')))

    const video = videoRef.current
    if (!video) {
      failSession(token, cameraError('unknown'))
      return
    }
    try {
      video.srcObject = stream
      await video.play()
    } catch (err) {
      if (token !== sessionRef.current) return // play() is aborted when a newer session clears srcObject
      console.error(err)
      failSession(token, describeCameraError(err))
      return
    }
    if (token !== sessionRef.current) return

    setPhase('loading')
    setFeedback('Preparing pose estimation. The first load can take a few seconds.')
    try {
      detectorRef.current = await getDetector()
    } catch (err) {
      console.error(err)
      failSession(token, cameraError('model'))
      return
    }
    if (token !== sessionRef.current) return

    // Counting starts only now that the camera and the detector are both ready.
    engine.reset()
    setReps(0)
    setResult(null)
    setPhase('ready')
    setFeedback(`Stand side-on with your whole body in frame to start your ${EXERCISE_LABELS[next].toLowerCase()}s.`)
    loopCamera(token)
  }

  function startDemo(next: Exercise = exerciseRef.current) {
    const token = beginSession(next, 'demo')
    demoTimeRef.current = 0
    setPhase('demo')
    setFeedback('Simulating realistic biomechanical workout movement.')
    loopDemo(token)
  }

  function stop() {
    const hadSession = modeRef.current !== null
    teardown()
    setMode(null)
    setError(null)
    setPhase(hadSession ? 'stopped' : 'idle')
    setFeedback(hadSession ? 'Session stopped. Pick an exercise or start the camera again.' : 'Choose an exercise to start a session.')
  }

  function loopCamera(token: number) {
    const tick = async () => {
      if (token !== sessionRef.current) return
      const video = videoRef.current
      const canvas = canvasRef.current
      const detector = detectorRef.current

      if (video && canvas && detector && video.readyState >= 2 && video.videoWidth > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }

        let poses: any[]
        try {
          poses = await detector.estimatePoses(video, { flipHorizontal: false })
        } catch (err) {
          console.error(err)
          failSession(token, cameraError('model'))
          return
        }
        // A newer session may have started while inference was running: drop this frame.
        if (token !== sessionRef.current) return

        if (poses.length) {
          const pose = poses[0]
          drawPose(pose)
          const r = engine.process(pose, exerciseRef.current)
          setResult(r)
          setReps(engine.getReps())
          setFeedback(r.feedback)
          setPhase(typeof pose.score === 'number' && pose.score < 0.15 ? 'no-person' : 'tracking')
        } else {
          canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
          setPhase('no-person')
          setFeedback('Move fully into camera view so your body is visible.')
        }
      }
      if (token === sessionRef.current) frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }

  function loopDemo(token: number) {
    const tick = () => {
      if (token !== sessionRef.current) return
      demoTimeRef.current += 0.04
      const canvas = canvasRef.current
      if (canvas && (canvas.width !== 640 || canvas.height !== 480)) {
        canvas.width = 640
        canvas.height = 480
      }

      const current = exerciseRef.current
      const pose = generateSimulatedPose(current, demoTimeRef.current)
      drawPose(pose)
      const r = engine.process(pose, current)
      setResult(r)
      setReps(engine.getReps())
      setFeedback(r.feedback)

      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }

  function generateSimulatedPose(ex: Exercise, t: number) {
    const cycle = (Math.sin(t) + 1) / 2 // 0 to 1 smooth oscillation
    const keypoints: Array<{ name: string; x: number; y: number; score: number }> = []

    if (ex === 'squat') {
      // Hip drops to knee level at the bottom so the simulated squat reaches the engine's depth threshold.
      const hipY = 220 + cycle * 135
      const kneeY = 340 + cycle * 20
      const kneeX = 320 + cycle * 40
      const shoulderY = hipY - 100

      keypoints.push(
        { name: 'left_shoulder', x: 300, y: shoulderY, score: 0.95 },
        { name: 'left_hip', x: 300, y: hipY, score: 0.95 },
        { name: 'left_knee', x: kneeX, y: kneeY, score: 0.95 },
        { name: 'left_ankle', x: 300, y: 440, score: 0.95 },
        { name: 'left_elbow', x: 280, y: shoulderY + 40, score: 0.9 },
        { name: 'left_wrist', x: 260, y: shoulderY + 80, score: 0.9 },
        { name: 'right_shoulder', x: 310, y: shoulderY, score: 0.8 },
        { name: 'right_hip', x: 310, y: hipY, score: 0.8 },
        { name: 'right_knee', x: kneeX + 10, y: kneeY, score: 0.8 },
        { name: 'right_ankle', x: 310, y: 440, score: 0.8 }
      )
    } else if (ex === 'pushup') {
      const shoulderY = 220 + cycle * 70
      const elbowX = 240 - cycle * 50

      keypoints.push(
        { name: 'left_shoulder', x: 200, y: shoulderY, score: 0.95 },
        { name: 'left_elbow', x: elbowX, y: shoulderY + 30, score: 0.95 },
        { name: 'left_wrist', x: 200, y: 380, score: 0.95 },
        { name: 'left_hip', x: 360, y: 240, score: 0.95 },
        { name: 'left_ankle', x: 500, y: 260, score: 0.95 }
      )
    } else {
      // Curl
      const wristAngle = (1 - cycle) * Math.PI
      const armLen = 70
      const wristX = 320 + Math.sin(wristAngle) * armLen
      const wristY = 240 + Math.cos(wristAngle) * armLen

      keypoints.push(
        { name: 'left_shoulder', x: 320, y: 160, score: 0.95 },
        { name: 'left_elbow', x: 320, y: 240, score: 0.95 },
        { name: 'left_wrist', x: wristX, y: wristY, score: 0.95 },
        { name: 'left_hip', x: 320, y: 300, score: 0.9 }
      )
    }

    return { keypoints }
  }

  function drawPose(pose: any) {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const keypointsByName: Record<string, { x: number; y: number; score: number }> = {}
    for (const kp of pose.keypoints) {
      if ((kp.score ?? 0) > 0.35) {
        keypointsByName[kp.name] = kp
      }
    }

    // Draw Skeleton Connections
    ctx.lineWidth = 4
    ctx.strokeStyle = '#7A5CF0'
    ctx.shadowColor = 'rgba(30, 27, 58, 0.35)'
    ctx.shadowBlur = 4

    for (const [partA, partB] of POSE_CONNECTIONS) {
      const pA = keypointsByName[partA]
      const pB = keypointsByName[partB]
      if (pA && pB) {
        ctx.beginPath()
        ctx.moveTo(pA.x, pA.y)
        ctx.lineTo(pB.x, pB.y)
        ctx.stroke()
      }
    }

    // Draw Joint Keypoints
    ctx.shadowBlur = 3
    ctx.shadowColor = 'rgba(30, 27, 58, 0.3)'
    for (const kp of pose.keypoints) {
      if ((kp.score ?? 0) > 0.35) {
        ctx.fillStyle = '#5B3FD9'
        ctx.beginPath()
        ctx.arc(kp.x, kp.y, 6, 0, Math.PI * 2)
        ctx.fill()

        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }

    ctx.shadowBlur = 0
  }

  /** Workout selector: a running session restarts in the same mode with the new exercise. */
  function changeExercise(next: Exercise) {
    const runningMode = modeRef.current
    if (runningMode === 'camera') {
      startCamera(next)
    } else if (runningMode === 'demo') {
      startDemo(next)
    } else {
      teardown()
      exerciseRef.current = next
      engine.reset()
      setExercise(next)
      setMode(null)
      setSource(null)
      setReps(0)
      setResult(null)
      setError(null)
      setSaveState('idle')
      setPhase('idle')
      setFeedback('Press Start camera when you are in position.')
    }
  }

  /** Exercise card: select it, open the workout and start the camera in one click. */
  function selectAndStart(next: Exercise) {
    goToSection('workout')
    // A repeat click while this exercise's camera is still starting (no tracking loop yet)
    // would open a second getUserMedia request: let the pending start finish instead.
    // Refs, not state, so two clicks within one render are caught too.
    const starting = modeRef.current === 'camera' && frameRef.current === null
    if (starting && exerciseRef.current === next) return
    startCamera(next)
  }

  async function saveSession() {
    if (source !== 'camera' || reps === 0 || saveState === 'saving') return
    setSaveState('saving')
    try {
      await saveWorkout({
        user_id: USER_ID,
        exercise,
        reps,
        average_score: result?.score ?? 0,
        feedback: (result?.feedback ?? feedback).slice(0, 500),
      })
      setSaveState('saved')
      await loadHistory()
    } catch (err) {
      console.error(err)
      setSaveState('failed')
    }
  }

  const sessionState = toSessionState(phase)
  const isDemo = mode === 'demo'
  const busy = phase === 'requesting' || phase === 'loading'
  const showMetrics = phase === 'tracking' || phase === 'no-person' || phase === 'demo' || phase === 'stopped'
  const canSave = source === 'camera' && reps > 0 && phase !== 'requesting' && phase !== 'loading'
  const statusText =
    phase === 'tracking' ? `Tracking · ${EXERCISE_LABELS[exercise]}` : phase === 'error' && error ? error.title : PHASE_STATUS[phase]

  return (
    <div className="app" id="top">
      <AmbientBackground suspended={mode !== null} />
      <a className="skip-link" href="#exercises">
        Skip to exercises
      </a>

      <Navbar onStartWorkout={() => goToSection('exercises')} />

      <main>
        <Hero
          onStartWorkout={() => goToSection('exercises')}
          onStartDemo={() => {
            goToSection('workout')
            startDemo()
          }}
        />

        <Features />

        <ExerciseCards current={exercise} active={mode !== null} onSelect={selectAndStart} />

        <section id="workout" className="section workout-section" tabIndex={-1} aria-labelledby="workout-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">
                <span className="eyebrow-index">03</span> Workout
              </p>
              <h2 id="workout-title">Live coaching</h2>
              <p className="section-lede">
                Stand side-on with your whole body in frame. Metrics update on every tracked frame.
              </p>
            </div>

            <div className="studio">
              <div className="studio-bar">
                <div className="toolbar-group">
                  <label htmlFor="exercise-select">Exercise</label>
                  <select id="exercise-select" value={exercise} onChange={(e) => changeExercise(e.target.value as Exercise)}>
                    <option value="squat">Squat</option>
                    <option value="pushup">Push-up</option>
                    <option value="curl">Bicep Curl</option>
                  </select>
                </div>

                <div className="toolbar-actions">
                  {mode === null ? (
                    <>
                      <button type="button" className="btn btn-primary" onClick={() => startCamera()}>
                        <CameraIcon />
                        {phase === 'error' ? 'Try again' : 'Start camera'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => startDemo()}>
                        <PlayIcon />
                        Demo mode
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-danger" onClick={stop}>
                      <StopIcon />
                      Stop
                    </button>
                  )}
                  {canSave && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={saveSession}
                      disabled={saveState === 'saving' || saveState === 'saved'}
                    >
                      {saveState === 'saved' ? <CheckIcon /> : <SaveIcon />}
                      {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : 'Save session'}
                    </button>
                  )}
                </div>
              </div>

              <div className="studio-body">
                <section className="stage-column" aria-label="Camera view">
                  <div className={`video-wrap ${isDemo ? 'is-demo' : ''}`} aria-busy={busy}>
                    {/* Always mounted so the stream can attach immediately, whatever was running before. */}
                    <video ref={videoRef} autoPlay muted playsInline hidden={isDemo} />
                    {isDemo && (
                      <div className="demo-canvas-placeholder">
                        <div className="demo-badge">Motion simulator</div>
                      </div>
                    )}
                    <canvas ref={canvasRef} className={isDemo ? 'demo-canvas' : ''} />

                    {(phase === 'idle' || phase === 'stopped') && (
                      <div className="stage-overlay">
                        <span className="stage-overlay-icon">
                          <CameraIcon />
                        </span>
                        <strong>{phase === 'stopped' ? 'Session stopped' : 'Camera is off'}</strong>
                        <span>Video is processed in your browser and never leaves this device.</span>
                      </div>
                    )}

                    {busy && (
                      <div className="stage-overlay stage-overlay-busy">
                        <span className="spinner" aria-hidden="true" />
                        <strong>{phase === 'requesting' ? 'Waiting for camera permission' : 'Loading pose model'}</strong>
                        <span>
                          {phase === 'requesting'
                            ? 'Choose Allow in your browser prompt to continue.'
                            : 'Initialising MoveNet. Counting starts once tracking is ready.'}
                        </span>
                      </div>
                    )}

                    {phase === 'error' && error && (
                      <div className="stage-overlay stage-overlay-error" role="alert">
                        <span className="stage-overlay-icon">
                          <AlertIcon />
                        </span>
                        <strong>{error.title}</strong>
                        <span>{error.message}</span>
                        <div className="stage-overlay-actions">
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => startCamera()}>
                            <CameraIcon />
                            Try again
                          </button>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => startDemo()}>
                            <PlayIcon />
                            Use demo mode
                          </button>
                        </div>
                      </div>
                    )}

                    <div className={`stage-status stage-status-${sessionState}`} role="status" aria-live="polite">
                      <span className="status-dot" aria-hidden="true" />
                      <span>{statusText}</span>
                    </div>
                  </div>

                  <div className="feedback-banner" aria-live="polite">
                    <div className="feedback-icon">
                      <LightbulbIcon />
                    </div>
                    <div>
                      <span className="feedback-label">Coaching cue</span>
                      <div className="feedback-text">{feedback}</div>
                    </div>
                  </div>
                  {saveState === 'failed' && (
                    <p className="save-note" role="alert">
                      The session could not be saved. Check that the GymSense backend is running, then try again.
                    </p>
                  )}
                </section>

                <aside className="metrics" aria-label="Session metrics">
                  <div className="metrics-head">
                    <h3>Live metrics</h3>
                    <span className="metrics-exercise">{EXERCISE_LABELS[exercise]}</span>
                  </div>

                  <div className="metric metric-reps">
                    <span className="metric-label">Reps</span>
                    <strong className="metric-value">{reps}</strong>
                  </div>

                  <div className="metric">
                    <span className="metric-label">Form score</span>
                    <strong className="metric-value">
                      {result && showMetrics ? result.score : '—'}
                      {result && showMetrics && <span className="metric-unit">/100</span>}
                    </strong>
                    <span className="metric-meter" aria-hidden="true">
                      <span style={{ width: `${result && showMetrics ? Math.max(0, Math.min(100, result.score)) : 0}%` }} />
                    </span>
                  </div>

                  <div className="metric-pair">
                    <Metric label="Phase" value={result && showMetrics ? formatPhase(result.phase) : '—'} />
                    <Metric
                      label="Body angle"
                      value={showMetrics && result?.angle !== null && result?.angle !== undefined ? `${Math.round(result.angle)}°` : '—'}
                    />
                  </div>
                </aside>
              </div>
            </div>
          </div>
        </section>

        <ProgressSection history={history} unavailable={historyError} />
      </main>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="metric">
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
    </div>
  )
}

/** The engine reports phases in capitals (UP, DOWN, MID, UNKNOWN); show them in sentence case, UNKNOWN as a dash. */
function formatPhase(phase: string) {
  if (!phase || phase === 'UNKNOWN') return '—'
  return phase.charAt(0) + phase.slice(1).toLowerCase()
}
