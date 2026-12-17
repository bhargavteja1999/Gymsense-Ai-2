import { describe, it, expect, beforeEach } from 'vitest'
import {
  ExerciseEngine,
  CONFIRM_FRAMES,
  MIN_REP_MS,
  SIDE_SWITCH_FRAMES,
  TRACKING_LOSS_RESET_MS,
} from '../exerciseEngine'
import { angle, keypoint } from '../geometry'
import type { CoachingResult, Exercise } from '../../types'

type Side = 'left' | 'right'
type Kp = { name: string; x: number; y: number; score: number }

const FRAME_MS = 33

/** Unit vector at `deg` from the upward direction (0,-1), turning clockwise in screen space. */
function dir(deg: number) {
  const r = (deg * Math.PI) / 180
  return { x: Math.sin(r), y: -Math.cos(r) }
}

/**
 * Landmarks for one side of the body at the engine's measured angle `deg` for that exercise.
 * squat: thigh angle against the vertical below the knee. pushup and curl: elbow angle.
 */
function sideLandmarks(ex: Exercise, deg: number, side: Side, score: number, dx = 0): Kp[] {
  const kp = (part: string, x: number, y: number): Kp => ({ name: `${side}_${part}`, x: x + dx, y, score })
  if (ex === 'squat') {
    const knee = { x: 300, y: 300 }
    const d = dir(180 - deg)
    const hip = { x: knee.x + d.x * 100, y: knee.y + d.y * 100 }
    return [kp('knee', knee.x, knee.y), kp('hip', hip.x, hip.y), kp('shoulder', hip.x, hip.y - 100)]
  }
  if (ex === 'pushup') {
    const d = dir(deg)
    return [
      kp('shoulder', 200, 200),
      kp('elbow', 200, 260),
      kp('wrist', 200 + d.x * 60, 260 + d.y * 60),
      kp('hip', 350, 205),
      kp('ankle', 500, 210),
    ]
  }
  const d = dir(deg)
  return [kp('shoulder', 300, 100), kp('elbow', 300, 200), kp('wrist', 300 + d.x * 100, 200 + d.y * 100)]
}

interface Cfg {
  ex: Exercise
  /** Angle of the position the user rests in between reps. */
  rest: number
  /** Angle of the far end of the rep. */
  far: number
  /** An angle between the two thresholds. */
  mid: number
  /** Angle that arms a rep, and angle that completes it. */
  armDeg: number
  countDeg: number
  /** A landmark the exercise requires, and one to collapse onto its joint to make the angle degenerate. */
  required: string
  collapse: { part: string; onto: string }
}

const CASES: Cfg[] = [
  { ex: 'squat', rest: 178, far: 90, mid: 130, armDeg: 90, countDeg: 178, required: 'knee', collapse: { part: 'hip', onto: 'knee' } },
  { ex: 'pushup', rest: 178, far: 70, mid: 120, armDeg: 70, countDeg: 178, required: 'wrist', collapse: { part: 'wrist', onto: 'elbow' } },
  { ex: 'curl', rest: 178, far: 30, mid: 100, armDeg: 178, countDeg: 30, required: 'wrist', collapse: { part: 'wrist', onto: 'elbow' } },
]

describe.each(CASES)('ExerciseEngine: $ex', (cfg) => {
  let engine: ExerciseEngine
  let t: number
  let results: CoachingResult[]

  beforeEach(() => {
    engine = new ExerciseEngine()
    t = 0
    results = []
  })

  /** Feeds `frames` frames of a pose, one every FRAME_MS (or `dt`) milliseconds. */
  function feed(pose: { keypoints: Kp[] }, frames: number, dt = FRAME_MS) {
    for (let i = 0; i < frames; i++) {
      results.push(engine.process(pose, cfg.ex, t))
      t += dt
    }
  }
  const at = (deg: number, side: Side = 'left', score = 0.9) => ({ keypoints: sideLandmarks(cfg.ex, deg, side, score) })
  const both = (leftDeg: number, leftScore: number, rightDeg: number, rightScore: number) => ({
    keypoints: [...sideLandmarks(cfg.ex, leftDeg, 'left', leftScore), ...sideLandmarks(cfg.ex, rightDeg, 'right', rightScore, 5)],
  })
  const without = (pose: { keypoints: Kp[] }, name: string) => ({ keypoints: pose.keypoints.filter((k) => k.name !== name) })
  const completedFrames = () => results.filter((r) => r.repCompleted).length

  /** One realistic rep (about 1.5 s) built from `make`: rest, through the middle, far end, back through the middle, rest. */
  function repWith(make: (deg: number) => { keypoints: Kp[] }, hold = 10) {
    feed(make(cfg.rest), hold)
    feed(make(cfg.mid), 6)
    feed(make(cfg.far), hold)
    feed(make(cfg.mid), 6)
    feed(make(cfg.rest), hold)
  }
  const rep = (hold = 10) => repWith((deg) => at(deg), hold)

  describe('valid complete reps', () => {
    it('counts each full rep once and flags it on exactly one frame', () => {
      rep()
      expect(engine.getReps()).toBe(1)
      expect(completedFrames()).toBe(1)
      rep()
      rep()
      expect(engine.getReps()).toBe(3)
      expect(completedFrames()).toBe(3)
    })

    it('marks repCompleted on the frame that counted the rep', () => {
      rep()
      const idx = results.findIndex((r) => r.repCompleted)
      expect(idx).toBeGreaterThan(0)
      expect(results.slice(0, idx).every((r) => !r.repCompleted)).toBe(true)
    })

    it('reports phases only once they are confirmed', () => {
      feed(at(cfg.rest), CONFIRM_FRAMES - 1)
      expect(results.at(-1)!.phase).toBe('UNKNOWN')
      feed(at(cfg.rest), 1)
      expect(results.at(-1)!.phase).not.toBe('UNKNOWN')
    })

    it('holding a position does not count extra reps', () => {
      rep()
      feed(at(cfg.rest), 60)
      expect(engine.getReps()).toBe(1)
    })
  })

  describe('noisy frames', () => {
    it('ignores a single-frame spike to the far position', () => {
      feed(at(cfg.rest), 10)
      feed(at(cfg.far), 1)
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
    })

    it('ignores a spike shorter than the confirmation window', () => {
      feed(at(cfg.rest), 10)
      feed(at(cfg.far), CONFIRM_FRAMES - 1)
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
    })

    it('alternating noise never confirms a zone', () => {
      for (let i = 0; i < 30; i++) {
        feed(at(cfg.rest), 1)
        feed(at(cfg.far), 1)
      }
      expect(engine.getReps()).toBe(0)
    })

    it('does not count a rep completed faster than the minimum rep duration', () => {
      // Every zone is confirmed, but the whole movement takes far less than MIN_REP_MS.
      feed(at(cfg.rest), CONFIRM_FRAMES)
      feed(at(cfg.far), CONFIRM_FRAMES)
      feed(at(cfg.rest), CONFIRM_FRAMES)
      expect((CONFIRM_FRAMES * 3 - 1) * FRAME_MS).toBeLessThan(MIN_REP_MS)
      expect(engine.getReps()).toBe(0)
      // A normal rep straight afterwards still counts.
      rep()
      expect(engine.getReps()).toBe(1)
    })
  })

  describe('missing or low-confidence landmarks', () => {
    it('does not count when a required landmark is missing at the far position', () => {
      feed(at(cfg.rest), 10)
      feed(without(at(cfg.far), `left_${cfg.required}`), 10)
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
      expect(results[15].angle).toBeNull()
      expect(results[15].repCompleted).toBe(false)
    })

    it('treats low-confidence landmarks as missing', () => {
      feed(at(cfg.rest), 10)
      feed(at(cfg.far, 'left', 0.2), 10)
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
      expect(results[15].angle).toBeNull()
    })

    it('rejects landmarks with non-finite coordinates', () => {
      const pose = at(cfg.far)
      pose.keypoints.find((k) => k.name === `left_${cfg.required}`)!.x = NaN
      feed(at(cfg.rest), 10)
      feed(pose, 10)
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
    })

    it('a missing landmark between frames breaks the consecutive-frame run', () => {
      feed(at(cfg.rest), 10)
      for (let i = 0; i < 6; i++) {
        feed(at(cfg.far), CONFIRM_FRAMES - 1)
        feed(without(at(cfg.far), `left_${cfg.required}`), 1)
      }
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
    })
  })

  describe('side selection', () => {
    it('uses the complete side even when an incomplete side is more confident', () => {
      const pose = (deg: number) => ({
        keypoints: [
          ...without(at(deg, 'left', 0.99), `left_${cfg.required}`).keypoints,
          ...sideLandmarks(cfg.ex, deg, 'right', 0.5, 5),
        ],
      })
      repWith(pose)
      expect(results[0].angle).not.toBeNull()
      expect(engine.getReps()).toBe(1)
    })

    it('stays on the tracked side when the other side is only slightly more confident', () => {
      // Left does the rep; the static right side is a little more confident but within the switch margin.
      feed(both(cfg.rest, 0.9, cfg.rest, 0.85), 10) // left is chosen first
      repWith((deg) => both(deg, 0.9, cfg.rest, 0.98))
      expect(engine.getReps()).toBe(1)
      expect(results.every((r) => r.angle !== null)).toBe(true)
    })

    it('ignores a brief confidence spike on the other side', () => {
      feed(both(cfg.rest, 0.7, cfg.rest, 0.6), 10)
      feed(both(cfg.mid, 0.7, cfg.rest, 0.6), 6)
      feed(both(cfg.far, 0.7, cfg.rest, 0.6), 10)
      const spike = 3
      expect(spike).toBeLessThan(SIDE_SWITCH_FRAMES)
      feed(both(cfg.far, 0.7, cfg.rest, 0.99), spike)
      feed(both(cfg.mid, 0.7, cfg.rest, 0.6), 6)
      feed(both(cfg.rest, 0.7, cfg.rest, 0.6), 10)
      expect(engine.getReps()).toBe(1)
    })

    it('a sustained switch to the other side discards the rep in progress instead of counting it', () => {
      // Left reaches the arming position; then the right side, already at the completing position, takes over.
      feed(both(cfg.armDeg, 0.9, cfg.countDeg, 0.5), 10)
      feed(both(cfg.armDeg, 0.5, cfg.countDeg, 0.95), 20)
      expect(engine.getReps()).toBe(0)
      expect(completedFrames()).toBe(0)
    })

    it('switches immediately when no side has been chosen yet', () => {
      repWith((deg) => at(deg, 'right'))
      expect(engine.getReps()).toBe(1)
    })
  })

  describe('degenerate angles', () => {
    it('never counts a collapsed joint as a rep', () => {
      const collapsed = () => {
        const pose = at(cfg.far)
        const onto = pose.keypoints.find((k) => k.name === `left_${cfg.collapse.onto}`)!
        const part = pose.keypoints.find((k) => k.name === `left_${cfg.collapse.part}`)!
        part.x = onto.x
        part.y = onto.y
        return pose
      }
      feed(at(cfg.rest), 10)
      feed(collapsed(), 10)
      feed(at(cfg.rest), 10)
      expect(engine.getReps()).toBe(0)
      expect(results[15].angle).toBeNull()
    })
  })

  describe('tracking loss', () => {
    it('discards a half-finished rep after sustained loss with no frames', () => {
      feed(at(cfg.rest), 10)
      feed(at(cfg.armDeg), 10)
      t += TRACKING_LOSS_RESET_MS + 500
      feed(at(cfg.countDeg), 10)
      expect(engine.getReps()).toBe(0)
    })

    it('discards a half-finished rep after sustained loss with empty frames', () => {
      feed(at(cfg.rest), 10)
      feed(at(cfg.armDeg), 10)
      feed({ keypoints: [] }, Math.ceil((TRACKING_LOSS_RESET_MS + 500) / FRAME_MS))
      feed(at(cfg.countDeg), 10)
      expect(engine.getReps()).toBe(0)
    })

    it('keeps a rep across a brief dropout', () => {
      feed(at(cfg.rest), 10)
      feed(at(cfg.armDeg), 10)
      feed({ keypoints: [] }, 5)
      feed(at(cfg.mid), 6)
      feed(at(cfg.countDeg), 10)
      expect(engine.getReps()).toBe(1)
    })

    it('counts normally again after recovering from tracking loss', () => {
      feed(at(cfg.rest), 10)
      t += TRACKING_LOSS_RESET_MS + 500
      rep()
      expect(engine.getReps()).toBe(1)
    })
  })
})

describe('ExerciseEngine: shared', () => {
  function createPose(keypointsMap: Record<string, { x: number; y: number; score?: number }>) {
    const keypoints = Object.entries(keypointsMap).map(([name, kp]) => ({ name, x: kp.x, y: kp.y, score: kp.score ?? 0.9 }))
    return { keypoints }
  }

  it('handles missing pushup wrist keypoints safely', () => {
    const engine = new ExerciseEngine()
    const res = engine.process(
      createPose({
        left_shoulder: { x: 100, y: 100 },
        left_hip: { x: 100, y: 200 },
        left_ankle: { x: 100, y: 300 },
        left_elbow: { x: 120, y: 150 },
      }),
      'pushup',
    )
    expect(res.feedback).toContain('Show your full side profile to the camera.')
    expect(res.score).toBe(0)
    expect(res.repCompleted).toBe(false)
  })

  it('reports confidence for the chosen side', () => {
    const engine = new ExerciseEngine()
    const res = engine.process(
      createPose({ right_shoulder: { x: 100, y: 100 }, right_hip: { x: 100, y: 200 }, right_knee: { x: 100, y: 300 } }),
      'squat',
    )
    expect(res.feedback).not.toContain('Move into frame')
    expect(res.confidence).toBeGreaterThan(0.5)
  })

  it('session score averages only tracked frames and resets', () => {
    const engine = new ExerciseEngine()
    expect(engine.getSessionScore()).toBeNull()
    engine.process(createPose({ left_shoulder: { x: 100, y: 100 }, left_hip: { x: 100, y: 200 }, left_knee: { x: 100, y: 300 } }), 'squat')
    engine.process(createPose({}), 'squat') // out of frame: scored 0 live, but not saved
    expect(engine.getSessionScore()).toBe(100)
    engine.reset()
    expect(engine.getSessionScore()).toBeNull()
  })
})

describe('ExerciseEngine: squat thigh collapse', () => {
  it('rejects a thigh that has collapsed relative to the torso', () => {
    const engine = new ExerciseEngine()
    // Hip 10 px from the knee with a 100 px torso: a detection error, not a deep squat.
    const pose = {
      keypoints: [
        { name: 'left_shoulder', x: 310, y: 200, score: 0.9 },
        { name: 'left_hip', x: 310, y: 300, score: 0.9 },
        { name: 'left_knee', x: 300, y: 300, score: 0.9 },
      ],
    }
    const res = engine.process(pose, 'squat', 0)
    expect(res.angle).toBeNull()
  })
})

describe('geometry', () => {
  const p = (x: number, y: number) => ({ x, y, score: 1, name: 'p' })

  it('measures ordinary angles', () => {
    expect(angle(p(0, -10), p(0, 0), p(10, 0))).toBeCloseTo(90)
    expect(angle(p(0, -10), p(0, 0), p(0, 10))).toBeCloseTo(180)
  })

  it('returns null for zero-length segments', () => {
    expect(angle(p(0, 0), p(0, 0), p(10, 0))).toBeNull()
    expect(angle(p(0, -10), p(0, 0), p(0, 0))).toBeNull()
  })

  it('returns null when one segment has collapsed relative to the other', () => {
    expect(angle(p(0, -100), p(0, 0), p(5, 0))).toBeNull()
    expect(angle(p(0, -100), p(0, 0), p(30, 0))).toBeCloseTo(90)
  })

  it('keypoint() rejects low-confidence and non-finite landmarks', () => {
    const pose = {
      keypoints: [
        { name: 'a', x: 1, y: 1, score: 0.2 },
        { name: 'b', x: NaN, y: 1, score: 0.9 },
        { name: 'c', x: 1, y: 1, score: 0.9 },
      ],
    }
    expect(keypoint(pose, 'a')).toBeNull()
    expect(keypoint(pose, 'b')).toBeNull()
    expect(keypoint(pose, 'c')).not.toBeNull()
  })
})
