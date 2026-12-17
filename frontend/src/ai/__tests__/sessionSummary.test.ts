import { describe, it, expect } from 'vitest'
import { ExerciseEngine, issueLabel } from '../exerciseEngine'

/** Squat side view: thigh angle (180 standing, 90 parallel) and torso lean from vertical. */
function squat(thigh: number, lean = 0) {
  const r = (d: number) => (d * Math.PI) / 180
  const knee = { x: 300, y: 330 }
  const hip = { x: knee.x - Math.sin(r(180 - thigh)) * 110, y: knee.y - Math.cos(r(180 - thigh)) * 110 }
  const shoulder = { x: hip.x + Math.sin(r(lean)) * 120, y: hip.y - Math.cos(r(lean)) * 120 }
  return {
    keypoints: [
      { name: 'left_shoulder', ...shoulder, score: 0.9 },
      { name: 'left_hip', ...hip, score: 0.9 },
      { name: 'left_knee', ...knee, score: 0.9 },
    ],
  }
}

function session() {
  const engine = new ExerciseEngine()
  let t = 0
  const feed = (pose: ReturnType<typeof squat>, n = 1) => {
    for (let i = 0; i < n; i++) {
      engine.process(pose, 'squat', t)
      t += 33
    }
  }
  const rep = (depth: number, lean = 0) => {
    feed(squat(178), 6)
    for (let i = 1; i <= 15; i++) feed(squat(178 - ((178 - depth) * i) / 15, lean))
    feed(squat(depth, lean), 6)
    for (let i = 1; i <= 15; i++) feed(squat(depth + ((178 - depth) * i) / 15, lean))
    feed(squat(178), 6)
  }
  return { engine, feed, rep, elapsed: () => t }
}

describe('session summary', () => {
  it('is empty before anything is tracked', () => {
    const s = new ExerciseEngine().getSessionSummary()
    expect(s).toEqual({
      reps: 0,
      repsNotCounted: 0,
      averageScore: null,
      durationSeconds: null,
      formIssues: [],
      feedback: 'No reps completed.',
    })
  })

  it('reports clean reps, score and duration', () => {
    const { engine, rep } = session()
    rep(85)
    rep(85)
    const s = engine.getSessionSummary()
    expect(s.reps).toBe(2)
    expect(s.repsNotCounted).toBe(0)
    expect(s.averageScore).toBe(100)
    expect(s.formIssues).toEqual([])
    expect(s.feedback).toBe('Clean form: no form issues detected.')
    // 2 reps x 48 frames x 33 ms, first to last tracked frame.
    expect(s.durationSeconds).toBe(Math.round((2 * 48 - 1) * 33 / 1000))
  })

  it('counts reps that did not count, and names why', () => {
    const { engine, rep } = session()
    rep(85)
    rep(125) // shallow
    rep(125) // shallow
    const s = engine.getSessionSummary()
    expect(s.reps).toBe(1)
    expect(s.repsNotCounted).toBe(2)
    expect(s.formIssues).toEqual([{ issue: 'Go deeper', count: 2 }])
    expect(s.feedback).toBe('Most frequent issue: Go deeper (2x).')
    expect(s.averageScore!).toBeLessThan(100)
  })

  it('counts a form problem once per episode, not once per frame', () => {
    const { engine, rep } = session()
    rep(85, 58) // one long episode of leaning too far forward...
    rep(85, 58) // ...and another
    const issues = engine.getSessionSummary().formIssues
    const lean = issues.find((f) => f.issue === 'Keep your chest up')
    expect(lean?.count).toBe(2)
  })

  it('ignores a form problem that only flickers for a frame', () => {
    const { engine, feed } = session()
    feed(squat(178), 10)
    feed(squat(178, 60), 1)
    feed(squat(178), 10)
    expect(engine.getSessionSummary().formIssues).toEqual([])
  })

  it('records rushed reps', () => {
    const { engine, feed } = session()
    feed(squat(178), 3)
    feed(squat(85), 3)
    feed(squat(178), 3)
    const s = engine.getSessionSummary()
    expect(s.repsNotCounted).toBe(1)
    expect(s.formIssues[0].issue).toBe('Slow down and control the movement')
  })

  it('is cleared by reset()', () => {
    const { engine, rep } = session()
    rep(125)
    engine.reset()
    expect(engine.getSessionSummary().repsNotCounted).toBe(0)
    expect(engine.getSessionSummary().formIssues).toEqual([])
  })

  it('short labels drop the coaching detail after the colon', () => {
    expect(issueLabel('Hips are sagging: brace your core.')).toBe('Hips are sagging')
    expect(issueLabel('Keep your upper arm stationary instead of swinging forward.')).toBe(
      'Keep your upper arm stationary instead of swinging forward',
    )
  })
})
