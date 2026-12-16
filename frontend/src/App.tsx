import { useEffect, useRef, useState } from 'react'
import { createPoseDetector } from './ai/poseService'
import { ExerciseEngine } from './ai/exerciseEngine'
import { POSE_CONNECTIONS } from './ai/geometry'
import { getWorkouts, type WorkoutSessionItem } from './services/api'
import type { Exercise, CoachingResult } from './types'
import { Navbar } from './components/Navbar'
import { Hero } from './components/Hero'
import { ExerciseCards } from './components/ExerciseCards'
import { Features } from './components/Features'
import { ProgressSection } from './components/ProgressSection'
import { Footer } from './components/Footer'
import { goToSection } from './components/navigation'
import { CameraIcon, LightbulbIcon, PlayIcon, StopIcon } from './components/icons'

const engine = new ExerciseEngine()

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const detectorRef = useRef<any>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | null>(null)
  const runningRef = useRef(false)
  const isDemoRef = useRef(false)
  const demoTimeRef = useRef(0)

  const [exercise, setExercise] = useState<Exercise>('squat')
  const [status, setStatus] = useState('Ready. Select Start Camera or Demo Mode.')
  const [statusType, setStatusType] = useState<'idle' | 'active' | 'warning' | 'error'>('idle')
  const [feedback, setFeedback] = useState('Position yourself in full view of the camera.')
  const [result, setResult] = useState<CoachingResult | null>(null)
  const [reps, setReps] = useState(0)
  const [history, setHistory] = useState<WorkoutSessionItem[]>([])
  const [isDemo, setIsDemo] = useState(false)

  useEffect(() => {
    loadHistory()
    return () => stop()
  }, [])

  async function loadHistory() {
    try {
      const items = await getWorkouts('demo-user')
      setHistory(items)
    } catch {
      // Backend optional on startup
    }
  }

  async function startCamera() {
    stop()
    isDemoRef.current = false
    setIsDemo(false)
    try {
      setStatus('Requesting camera permission…')
      setStatusType('active')
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      const video = videoRef.current!
      video.srcObject = stream
      await video.play()

      setStatus('Loading MoveNet pose model…')
      detectorRef.current = await createPoseDetector()
      engine.reset()
      runningRef.current = true
      setStatus('Tracking body landmarks in real-time')
      setStatusType('active')
      loopCamera()
    } catch (error) {
      console.error(error)
      setStatus('Camera unavailable. Switch to Demo Simulation Mode below.')
      setStatusType('warning')
      setFeedback('Camera access was blocked or not found. You can test full pose coaching using Demo Simulation Mode!')
    }
  }

  function startDemo() {
    stop()
    isDemoRef.current = true
    setIsDemo(true)
    engine.reset()
    runningRef.current = true
    demoTimeRef.current = 0
    setStatus('Running GymSense Motion Simulator')
    setStatusType('active')
    setFeedback('Simulating realistic biomechanical workout movement.')
    loopDemo()
  }

  function stop() {
    runningRef.current = false
    isDemoRef.current = false
    setIsDemo(false)
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setStatus('Stopped. Ready to begin.')
    setStatusType('idle')
  }

  async function loopCamera() {
    if (!runningRef.current || isDemoRef.current || !videoRef.current) return

    const video = videoRef.current
    const canvas = canvasRef.current
    if (video && canvas && video.videoWidth > 0 && video.videoHeight > 0) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }
    }

    if (detectorRef.current && video.videoWidth > 0) {
      const poses = await detectorRef.current.estimatePoses(video, { flipHorizontal: false })
      if (poses.length) {
        const pose = poses[0]
        drawPose(pose)
        const r = engine.process(pose, exercise)
        setResult(r)
        setReps(engine.getReps())
        setFeedback(r.feedback)
        setStatus('Tracking body landmarks in real-time')
        setStatusType('active')
      } else {
        setStatus('No person detected')
        setStatusType('warning')
        setFeedback('Move fully into camera view so your body is visible.')
      }
    }
    frameRef.current = requestAnimationFrame(loopCamera)
  }

  function loopDemo() {
    if (!runningRef.current || !isDemoRef.current) return
    demoTimeRef.current += 0.04
    const t = demoTimeRef.current
    const canvas = canvasRef.current

    if (canvas) {
      if (canvas.width !== 640 || canvas.height !== 480) {
        canvas.width = 640
        canvas.height = 480
      }
    }

    const pose = generateSimulatedPose(exercise, t)
    drawPose(pose)
    const r = engine.process(pose, exercise)
    setResult(r)
    setReps(engine.getReps())
    setFeedback(r.feedback)

    frameRef.current = requestAnimationFrame(loopDemo)
  }

  function generateSimulatedPose(ex: Exercise, t: number) {
    const cycle = (Math.sin(t) + 1) / 2 // 0 to 1 smooth oscillation
    const keypoints: Array<{ name: string; x: number; y: number; score: number }> = []

    if (ex === 'squat') {
      const hipY = 220 + cycle * 90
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

  function changeExercise(value: Exercise) {
    stop()
    engine.reset()
    setExercise(value)
    setReps(0)
    setResult(null)
    setFeedback('Position yourself side-on to the camera.')
    setStatus('Ready. Select Start Camera or Demo Mode.')
  }

  return (
    <div className="app" id="top">
      <a className="skip-link" href="#workout">
        Skip to workout
      </a>

      <Navbar onStartWorkout={() => goToSection('workout')} />

      <main>
        <Hero
          exercise={exercise}
          reps={reps}
          score={result ? result.score : null}
          state={statusType}
          onStartCamera={() => {
            goToSection('workout')
            startCamera()
          }}
          onStartDemo={() => {
            goToSection('workout')
            startDemo()
          }}
        />

        <Features />

        <ExerciseCards
          current={exercise}
          onSelect={(value) => {
            changeExercise(value)
            goToSection('workout')
          }}
        />

        <section id="workout" className="section workout-section" tabIndex={-1} aria-labelledby="workout-title">
          <div className="container">
            <div className="workout-head">
              <div className="section-head section-head-inline">
                <h2 id="workout-title">Live coaching</h2>
              </div>
              <div className={`status-pill status-pill-${statusType}`} role="status" aria-live="polite">
                <span className={`status-indicator status-${statusType}`} aria-hidden="true" />
                <span className="tag">{status}</span>
              </div>
            </div>

            <div className="toolbar card">
              <div className="toolbar-group">
                <label htmlFor="exercise-select">Exercise</label>
                <select
                  id="exercise-select"
                  value={exercise}
                  onChange={(e) => changeExercise(e.target.value as Exercise)}
                >
                  <option value="squat">Squat</option>
                  <option value="pushup">Push-up</option>
                  <option value="curl">Bicep Curl</option>
                </select>
              </div>

              <div className="toolbar-actions">
                <button type="button" className="btn btn-primary" onClick={startCamera}>
                  <CameraIcon />
                  Start camera
                </button>
                <button type="button" className="btn btn-secondary" onClick={startDemo}>
                  <PlayIcon />
                  Demo mode
                </button>
                <button type="button" className="btn btn-danger" onClick={stop}>
                  <StopIcon />
                  Stop
                </button>
              </div>
            </div>

            <div className="grid">
              <section className="card video-card" aria-label="Camera view">
                <div className="video-wrap">
                  {isDemo ? (
                    <div className="demo-canvas-placeholder">
                      <div className="demo-badge">MOTION SIMULATOR ACTIVE</div>
                    </div>
                  ) : (
                    <video ref={videoRef} autoPlay muted playsInline />
                  )}
                  <canvas ref={canvasRef} className={isDemo ? 'demo-canvas' : ''} />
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
              </section>

              <aside className="sidebar" aria-label="Session metrics">
                <section className="card metrics-card glass-panel">
                  <h3>Live metrics</h3>
                  <div className="metrics-grid">
                    <Metric label="Reps" value={reps} highlight />
                    <Metric label="Form Score" value={result ? `${result.score}/100` : '—'} />
                    <Metric label="Phase" value={result?.phase ?? '—'} />
                    <Metric
                      label="Body Angle"
                      value={result?.angle !== null && result?.angle !== undefined ? `${Math.round(result.angle)}°` : '—'}
                    />
                  </div>
                </section>
              </aside>
            </div>
          </div>
        </section>

        <ProgressSection history={history} />
      </main>

      <Footer />
    </div>
  )
}

function Metric({ label, value, highlight = false }: { label: string; value: string | number; highlight?: boolean }) {
  return (
    <div className={`metric ${highlight ? 'metric-highlight' : ''}`}>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
    </div>
  )
}
