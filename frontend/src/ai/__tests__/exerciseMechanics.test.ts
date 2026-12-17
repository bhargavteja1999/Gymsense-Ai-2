import { describe, it, expect, beforeEach } from 'vitest'
import { ExerciseEngine, DEFAULT_CONFIG, SIDE_SWITCH_FRAMES } from '../exerciseEngine'
import { generateSimulatedPose } from '../demoPose'
import type { CoachingResult, Exercise } from '../../types'

/**
 * Per-exercise mechanics: depth and range, form faults, incomplete reps and the demo simulator.
 * Poses are built from limb lengths and joint angles and moved smoothly, the way a real rep would be.
 */

type Side = 'left' | 'right'
type Kp = { name: string; x: number; y: number; score: number }
type XY = { x: number; y: number }
type Pose = { keypoints: Kp[] }

const FRAME_MS = 33
const rad = (d: number) => (d * Math.PI) / 180
/** Point `len` from `from` at `deg` clockwise from straight up (image y grows downward). */
const polar = (from: XY, len: number, d: number): XY => ({
  x: from.x + Math.sin(rad(d)) * len,
  y: from.y - Math.cos(rad(d)) * len,
})
const named = (side: Side, score: number, parts: Record<string, XY>, dx = 0): Kp[] =>
  Object.entries(parts).map(([part, p]) => ({ name: `${side}_${part}`, x: p.x + dx, y: p.y, score }))

/** Squat side view, facing right. thigh: engine angle (180 standing, 90 parallel); lean: torso from vertical. */
function squatPose(o: { thigh: number; lean?: number; shin?: number; ankle?: boolean; side?: Side; score?: number }): Pose {
  const ankle = { x: 300, y: 440 }
  const knee = polar(ankle, 110, o.shin ?? 0)
  const hip = polar(knee, 110, -(180 - o.thigh))
  const shoulder = polar(hip, 120, o.lean ?? 0)
  const parts: Record<string, XY> = { shoulder, hip, knee }
  if (o.ankle !== false) parts.ankle = ankle
  return { keypoints: named(o.side ?? 'left', o.score ?? 0.9, parts) }
}

/**
 * Push-up side view. elbow: elbow angle; align: shoulder-hip-ankle angle (below 180 = bent at the hip);
 * pike: bend upward instead of sagging; tilt: body line from horizontal (0 = flat plank, 90 = standing).
 */
function pushupPose(o: { elbow: number; align?: number; pike?: boolean; tilt?: number }): Pose {
  const tilt = o.tilt ?? 3
  const shoulder = { x: 200, y: 300 }
  const ankle = { x: shoulder.x + 330 * Math.cos(rad(tilt)), y: shoulder.y + 330 * Math.sin(rad(tilt)) }
  // Hip at the middle of the body, pushed off the line (perpendicular) to bend the body by 180 - align.
  const off = 165 * Math.tan(rad((180 - (o.align ?? 180)) / 2)) * (o.pike ? -1 : 1)
  const nx = -Math.sin(rad(tilt))
  const ny = Math.cos(rad(tilt))
  const hip = { x: (shoulder.x + ankle.x) / 2 + nx * off, y: (shoulder.y + ankle.y) / 2 + ny * off }
  const elbow = { x: shoulder.x, y: shoulder.y + 60 }
  const wrist = polar(elbow, 60, o.elbow)
  return { keypoints: named('left', 0.9, { shoulder, elbow, wrist, hip, ankle }) }
}

/**
 * Curl side view, facing right. elbow: elbow angle; drift: upper arm forward of the torso;
 * lean: torso lean from vertical (positive forward).
 */
function curlArm(o: { elbow: number; drift?: number; lean?: number; hip?: boolean }, side: Side, score: number, dx = 0): Kp[] {
  const lean = o.lean ?? 0
  const drift = o.drift ?? 0
  const hip = { x: 320, y: 330 }
  const shoulder = polar(hip, 170, lean)
  const elbow = polar(shoulder, 80, 180 + lean - drift)
  const wrist = polar(elbow, 70, lean - drift + o.elbow)
  const parts: Record<string, XY> = { shoulder, elbow, wrist }
  if (o.hip !== false) parts.hip = hip
  return named(side, score, parts, dx)
}
const curlPose = (o: Parameters<typeof curlArm>[0], side: Side = 'left', score = 0.9): Pose => ({
  keypoints: curlArm(o, side, score),
})

/** A small harness: feeds frames at FRAME_MS and records every result. */
function harness(ex: Exercise, engine = new ExerciseEngine()) {
  let t = 0
  const results: CoachingResult[] = []
  const h = {
    engine,
    results,
    feed(pose: Pose, frames = 1) {
      for (let i = 0; i < frames; i++) {
        results.push(engine.process(pose, ex, t))
        t += FRAME_MS
      }
    },
    /** Moves smoothly from one value to another over `frames` frames. */
    move(from: number, to: number, frames: number, make: (v: number) => Pose) {
      for (let i = 1; i <= frames; i++) h.feed(make(from + ((to - from) * i) / frames))
    },
    /** rest -> far -> rest at a controlled tempo (about 1.7 s), holding briefly at each end. */
    rep(rest: number, far: number, make: (v: number) => Pose, hold = 6) {
      h.feed(make(rest), hold)
      h.move(rest, far, 15, make)
      h.feed(make(far), hold)
      h.move(far, rest, 15, make)
      h.feed(make(rest), hold)
    },
    feedbacks: () => results.map((r) => r.feedback),
    saw: (text: string) => results.some((r) => r.feedback.includes(text)),
    reps: () => engine.getReps(),
  }
  return h
}

describe('squat mechanics', () => {
  let h: ReturnType<typeof harness>
  const at = (thigh: number) => squatPose({ thigh, lean: 180 - thigh > 0 ? (180 - thigh) * 0.4 : 0, shin: (180 - thigh) * 0.35 })
  beforeEach(() => {
    h = harness('squat')
  })

  it('counts a full-depth squat and reports its lowest angle', () => {
    h.rep(178, 85, at)
    expect(h.reps()).toBe(1)
    expect(h.engine.getLastRepDepth()).toBeCloseTo(85, 0)
    expect(h.saw('Good rep: depth 85°')).toBe(true)
    expect(h.engine.getSessionScore()).toBe(100)
  })

  it('tracks the lowest angle of each descent separately', () => {
    h.rep(178, 98, at)
    expect(h.engine.getLastRepDepth()).toBeCloseTo(98, 0)
    h.rep(178, 80, at)
    expect(h.engine.getLastRepDepth()).toBeCloseTo(80, 0)
    expect(h.reps()).toBe(2)
  })

  it('does not count a shallow squat, cues "Go deeper" live and after, and lowers the score', () => {
    h.rep(178, 125, at)
    expect(h.reps()).toBe(0)
    const fb = h.feedbacks()
    const firstCue = fb.findIndex((f) => f.startsWith('Go deeper'))
    expect(firstCue).toBeGreaterThan(0) // live, while rising out of the shallow squat
    expect(fb.at(-1)).toMatch(/^Rep not counted\. Go deeper/) // and after returning to standing
    expect(h.engine.getSessionScore()!).toBeLessThan(100)
  })

  it('does not nag about a small knee bend that was never a squat attempt', () => {
    h.rep(178, 150, at)
    expect(h.reps()).toBe(0)
    expect(h.saw('Go deeper')).toBe(false)
  })

  it('a deep rep after a shallow one still counts', () => {
    h.rep(178, 125, at)
    h.rep(178, 88, at)
    expect(h.reps()).toBe(1)
  })

  it('cues "Stand all the way up" when the user pulses at the bottom without standing', () => {
    h.feed(at(178), 6)
    h.move(178, 85, 15, at)
    h.move(85, 135, 10, at) // half-way up
    h.move(135, 85, 10, at) // and back down
    h.move(85, 178, 15, at)
    h.feed(at(178), 6)
    expect(h.saw('Stand all the way up')).toBe(true)
    expect(h.reps()).toBe(1) // the two descents are one rep, not two
  })

  it('scores excessive forward lean below 100 but still counts the rep', () => {
    const leaning = (thigh: number) => squatPose({ thigh, lean: 55, shin: 35 })
    h.rep(178, 85, leaning)
    expect(h.reps()).toBe(1)
    expect(h.saw('Keep your chest up')).toBe(true)
    expect(h.engine.getSessionScore()!).toBeLessThan(90)
  })

  it('does not count a rep with the torso close to horizontal', () => {
    const folded = (thigh: number) => squatPose({ thigh, lean: thigh < 140 ? 78 : 10, shin: 30 })
    h.rep(178, 85, folded)
    expect(h.reps()).toBe(0)
    expect(h.saw('Rep not counted. Chest up')).toBe(true)
  })

  it('flags a torso leaning much further than the shins (hips shooting back)', () => {
    h.rep(178, 90, (thigh) => squatPose({ thigh, lean: thigh < 140 ? 45 : 0, shin: thigh < 140 ? 10 : 0 }))
    expect(h.saw('torso should stay roughly parallel to your shins')).toBe(true)
  })

  it('does not flag a torso parallel to the shins', () => {
    h.rep(178, 90, (thigh) => squatPose({ thigh, lean: thigh < 140 ? 40 : 0, shin: thigh < 140 ? 35 : 0 }))
    expect(h.saw('parallel to your shins')).toBe(false)
    expect(h.engine.getSessionScore()).toBe(100)
  })

  it('works without an ankle (torso-shin check skipped)', () => {
    h.rep(178, 85, (thigh) => squatPose({ thigh, lean: 20, ankle: false }))
    expect(h.reps()).toBe(1)
  })

  it('a one-frame dip to full depth is neither a rep nor a shallow-squat cue', () => {
    h.feed(at(178), 10)
    h.feed(at(85), 1)
    h.feed(at(178), 10)
    expect(h.reps()).toBe(0)
    expect(h.saw('Go deeper')).toBe(false)
  })

  it('a collapsed torso (shoulder on the hip) is rejected as not visible', () => {
    const pose = at(120)
    const hip = pose.keypoints.find((k) => k.name === 'left_hip')!
    const shoulder = pose.keypoints.find((k) => k.name === 'left_shoulder')!
    shoulder.x = hip.x + 2
    shoulder.y = hip.y - 2
    h.feed(pose, 1)
    expect(h.results[0].angle).toBeNull()
  })

  it('honours a configured depth threshold', () => {
    const strict = harness('squat', new ExerciseEngine({ squat: { depthBelow: 90 } }))
    strict.rep(178, 100, at)
    expect(strict.reps()).toBe(0)
    strict.rep(178, 85, at)
    expect(strict.reps()).toBe(1)
    // Other settings keep their defaults.
    expect(DEFAULT_CONFIG.squat.depthBelow).toBe(105)
  })
})

describe('push-up mechanics', () => {
  let h: ReturnType<typeof harness>
  const plank = (elbow: number) => pushupPose({ elbow })
  beforeEach(() => {
    h = harness('pushup')
  })

  it('counts a full push-up in a straight plank', () => {
    h.rep(172, 75, plank)
    expect(h.reps()).toBe(1)
    expect(h.engine.getSessionScore()).toBe(100)
  })

  it('never counts arm bends while standing upright', () => {
    for (let i = 0; i < 3; i++) h.rep(172, 60, (elbow) => pushupPose({ elbow, tilt: 85 }))
    expect(h.reps()).toBe(0)
    expect(h.results.every((r) => r.angle === null)).toBe(true)
    expect(h.saw('Get into a plank')).toBe(true)
  })

  it('accepts an incline push-up within the allowed tilt', () => {
    h.rep(172, 75, (elbow) => pushupPose({ elbow, tilt: 30 }))
    expect(h.reps()).toBe(1)
  })

  it('rejects hands held above the shoulders', () => {
    const pose = pushupPose({ elbow: 172 })
    const shoulder = pose.keypoints.find((k) => k.name === 'left_shoulder')!
    pose.keypoints.find((k) => k.name === 'left_wrist')!.y = shoulder.y - 40
    h.feed(pose, 5)
    expect(h.results.at(-1)!.angle).toBeNull()
    expect(h.results.at(-1)!.feedback).toContain('hands on the floor')
  })

  it('does not count a rep where the hips sag badly at the bottom', () => {
    h.rep(172, 75, (elbow) => pushupPose({ elbow, align: elbow < 120 ? 135 : 178 }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Rep not counted. Hips are sagging')).toBe(true)
  })

  it('does not count a rep where the hips sag on the way up only', () => {
    h.feed(plank(172), 6)
    h.move(172, 75, 15, plank)
    h.feed(plank(75), 6)
    h.move(75, 172, 15, (elbow) => pushupPose({ elbow, align: elbow > 100 && elbow < 150 ? 135 : 178 }))
    h.feed(plank(172), 6)
    expect(h.reps()).toBe(0)
  })

  it('tells piked hips apart from sagging ones', () => {
    h.rep(172, 75, (elbow) => pushupPose({ elbow, align: 135, pike: true }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Hips are too high')).toBe(true)
    expect(h.saw('sagging')).toBe(false)
  })

  it('coaches a mild sag and scores it lower, but still counts the rep', () => {
    h.rep(172, 75, (elbow) => pushupPose({ elbow, align: 153 }))
    expect(h.reps()).toBe(1)
    expect(h.saw('Hips are sagging')).toBe(true)
    expect(h.engine.getSessionScore()!).toBeLessThan(90)
  })

  it('a single bad-alignment frame (detector noise) does not void the rep', () => {
    h.feed(plank(172), 6)
    h.move(172, 75, 15, plank)
    h.feed(pushupPose({ elbow: 75, align: 120 }), 1)
    h.feed(plank(75), 5)
    h.move(75, 172, 15, plank)
    h.feed(plank(172), 6)
    expect(h.reps()).toBe(1)
  })

  it('a sag at the top that is fixed before descending does not void the next rep', () => {
    h.feed(pushupPose({ elbow: 172, align: 135 }), 10)
    h.rep(172, 75, plank)
    expect(h.reps()).toBe(1)
  })

  it('does not count a shallow push-up and says to go lower', () => {
    h.rep(172, 115, plank)
    expect(h.reps()).toBe(0)
    expect(h.saw('Go lower')).toBe(true)
  })

  it('says to push all the way up when the user does not lock out between reps', () => {
    h.feed(plank(172), 6)
    h.move(172, 75, 15, plank)
    h.move(75, 135, 10, plank)
    h.move(135, 75, 10, plank)
    h.move(75, 172, 15, plank)
    h.feed(plank(172), 6)
    expect(h.saw('Push all the way up')).toBe(true)
    expect(h.reps()).toBe(1)
  })
})

describe('bicep curl mechanics', () => {
  let h: ReturnType<typeof harness>
  const arm = (elbow: number) => curlPose({ elbow })
  beforeEach(() => {
    h = harness('curl')
  })

  it('counts a strict curl', () => {
    h.rep(165, 40, arm)
    expect(h.reps()).toBe(1)
    expect(h.engine.getSessionScore()).toBe(100)
  })

  it('tracks the moving arm even when the still arm is detected more confidently', () => {
    const pose = (leftElbow: number): Pose => ({
      keypoints: [...curlArm({ elbow: leftElbow }, 'left', 0.7), ...curlArm({ elbow: 170 }, 'right', 0.95, 6)],
    })
    for (let i = 0; i < 3; i++) h.rep(165, 40, pose)
    expect(h.reps()).toBe(3)
    // Once the left arm is moving, the reported angle follows it, not the still right arm.
    expect(Math.min(...h.results.map((r) => r.angle ?? 999))).toBeLessThan(45)
  })

  it('counts alternating curls on both arms', () => {
    const pose = (l: number, r: number): Pose => ({
      keypoints: [...curlArm({ elbow: l }, 'left', 0.9), ...curlArm({ elbow: r }, 'right', 0.85, 6)],
    })
    for (let i = 0; i < 2; i++) {
      h.rep(165, 40, (v) => pose(v, 165), 10)
      h.rep(165, 40, (v) => pose(165, v), 10)
    }
    expect(h.reps()).toBe(4)
  })

  it('does not flip between arms when both curl together', () => {
    let k = 0
    // Simultaneous curls with independent jitter on each arm and on confidence.
    const pose = (v: number): Pose => {
      k += 1
      const jitter = (s: number) => Math.sin(k * s) * 4
      return {
        keypoints: [
          ...curlArm({ elbow: v + jitter(1.3) }, 'left', 0.8 + Math.sin(k) * 0.15),
          ...curlArm({ elbow: v + jitter(2.1) }, 'right', 0.8 + Math.cos(k) * 0.15, 6),
        ],
      }
    }
    for (let i = 0; i < 4; i++) h.rep(165, 40, pose)
    expect(h.reps()).toBe(4)
  })

  it('needs the other arm to be clearly more active for several frames before switching', () => {
    expect(SIDE_SWITCH_FRAMES).toBeGreaterThan(1)
    // Left curls; the right arm twitches briefly (shorter than the switch window).
    const pose = (l: number, r: number): Pose => ({
      keypoints: [...curlArm({ elbow: l }, 'left', 0.9), ...curlArm({ elbow: r }, 'right', 0.9, 6)],
    })
    h.feed(pose(165, 165), 6)
    h.move(165, 100, 8, (v) => pose(v, 165))
    h.feed(pose(100, 120), 2) // twitch
    h.move(100, 40, 7, (v) => pose(v, 165))
    h.feed(pose(40, 165), 6)
    h.move(40, 165, 15, (v) => pose(v, 165))
    h.feed(pose(165, 165), 6)
    expect(h.reps()).toBe(1)
  })

  it('does not count a rep driven by swinging the torso, and says why', () => {
    h.rep(165, 40, (elbow) => curlPose({ elbow, lean: elbow < 130 ? -25 : 0 }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Rep not counted. Stop swinging')).toBe(true)
  })

  it('coaches a small rock but still counts the rep', () => {
    h.rep(165, 40, (elbow) => curlPose({ elbow, lean: elbow < 130 ? -14 : 0 }))
    expect(h.reps()).toBe(1)
    expect(h.saw('Keep your torso still')).toBe(true)
    expect(h.engine.getSessionScore()!).toBeLessThan(100)
  })

  it("judges swing against the user's own resting posture", () => {
    h.rep(165, 40, (elbow) => curlPose({ elbow, lean: 12 }))
    h.rep(165, 40, (elbow) => curlPose({ elbow, lean: 12 }))
    expect(h.reps()).toBe(2)
    expect(h.saw('torso')).toBe(false)
  })

  it('does not count a curl where the elbow swings forward (shoulder lift)', () => {
    h.rep(165, 40, (elbow) => curlPose({ elbow, drift: elbow < 130 ? 55 : 0 }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Keep your elbow pinned')).toBe(true)
  })

  it('detects elbow drift without a visible hip (against vertical)', () => {
    h.rep(165, 40, (elbow) => curlPose({ elbow, drift: elbow < 130 ? 55 : 0, hip: false }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Keep your elbow pinned')).toBe(true)
  })

  it('allows the slight elbow travel of a normal curl', () => {
    h.rep(165, 40, (elbow) => curlPose({ elbow, drift: elbow < 100 ? 15 : 0 }))
    expect(h.reps()).toBe(1)
    expect(h.engine.getSessionScore()).toBe(100)
  })

  it('does not count a half curl and says to curl all the way up', () => {
    h.rep(165, 90, arm)
    expect(h.reps()).toBe(0)
    expect(h.saw('Curl all the way up')).toBe(true)
  })

  it('says to straighten the arm when the weight is not lowered fully between reps', () => {
    h.rep(165, 40, arm)
    h.move(165, 40, 15, arm)
    h.move(40, 115, 12, arm) // only half-way down
    h.move(115, 40, 12, arm)
    h.feed(arm(40), 6)
    expect(h.saw('Lower the weight until your arm is fully straight')).toBe(true)
    expect(h.reps()).toBe(2) // the two full curls; the re-curl from half-way down is not a third rep
  })

  it('rejects a collapsed forearm instead of reading it as a full curl', () => {
    const pose = arm(60)
    const elbow = pose.keypoints.find((k) => k.name === 'left_elbow')!
    const wrist = pose.keypoints.find((k) => k.name === 'left_wrist')!
    wrist.x = elbow.x + 1
    wrist.y = elbow.y
    h.feed(arm(165), 10)
    h.feed(pose, 10)
    h.feed(arm(165), 10)
    expect(h.reps()).toBe(0)
    expect(h.results[15].angle).toBeNull()
    expect(h.results[15].feedback).toContain('Show your arm clearly')
  })
})

describe('demo simulator', () => {
  const run = (ex: Exercise, frameMs: number) => {
    const engine = new ExerciseEngine()
    const results: CoachingResult[] = []
    let now = 0
    // The page advances the simulator by 0.04 per animation frame; one rep is 2π.
    for (let t = 0; t <= 10 * Math.PI + 0.6; t += 0.04) {
      results.push(engine.process(generateSimulatedPose(ex, t), ex, now))
      now += frameMs
    }
    return { engine, results }
  }

  describe.each(['squat', 'pushup', 'curl'] as Exercise[])('%s', (ex) => {
    it.each([16.7, 33])('completes 5 of 5 reps with clean form at %s ms per frame', (frameMs) => {
      const { engine, results } = run(ex, frameMs)
      expect(engine.getReps()).toBe(5)
      expect(results.filter((r) => r.repCompleted)).toHaveLength(5)
      expect(results.some((r) => r.feedback.startsWith('Rep not counted'))).toBe(false)
      expect(engine.getSessionScore()).toBe(100)
    })
  })

  it('push-up demo is a horizontal plank moving through full range', () => {
    const angles = run('pushup', 16.7).results.map((r) => r.angle!)
    expect(angles.every((a) => a !== null)).toBe(true)
    expect(Math.max(...angles)).toBeGreaterThan(DEFAULT_CONFIG.pushup.lockoutAbove)
    expect(Math.min(...angles)).toBeLessThan(DEFAULT_CONFIG.pushup.depthBelow)
  })
})

describe('push-up detection from a real camera', () => {
  let h: ReturnType<typeof harness>
  beforeEach(() => {
    h = harness('pushup')
  })

  /** Side-view push-up with per-landmark control: confidence, and which parts are on which side. */
  function sidePose(
    elbow: number,
    o: { score?: number; drop?: string[]; farSide?: string[]; align?: number; jitter?: number } = {},
  ): Pose {
    const base = pushupPose({ elbow, align: (o.align ?? 180) + (o.jitter ?? 0) })
    const keypoints = base.keypoints
      .filter((k) => !(o.drop ?? []).includes(k.name.replace('left_', '')))
      .map((k) => {
        const part = k.name.replace('left_', '')
        // Parts listed in farSide are only detected on the far (right) side, a few pixels away.
        return (o.farSide ?? []).includes(part)
          ? { ...k, name: `right_${part}`, x: k.x + 4, score: o.score ?? 0.9 }
          : { ...k, score: o.score ?? 0.9 }
      })
    // A knee between hip and ankle, as the detector reports one.
    const hip = base.keypoints.find((k) => k.name === 'left_hip')!
    const ankle = base.keypoints.find((k) => k.name === 'left_ankle')!
    if (!(o.drop ?? []).includes('knee')) {
      keypoints.push({ name: 'left_knee', x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2, score: o.score ?? 0.9 })
    }
    return { keypoints }
  }

  it('counts push-ups whose landmarks the detector is only fairly sure of (0.3)', () => {
    for (let i = 0; i < 3; i++) h.rep(172, 75, (e) => sidePose(e, { score: 0.3 }))
    expect(h.reps()).toBe(3)
  })

  it('still treats landmarks below the push-up confidence floor as missing', () => {
    h.rep(172, 75, (e) => sidePose(e, { score: 0.2 }))
    expect(h.reps()).toBe(0)
    expect(h.results.every((r) => r.angle === null)).toBe(true)
  })

  it('uses the far-side hip and ankle when the near-side ones are hidden', () => {
    h.rep(172, 75, (e) => sidePose(e, { farSide: ['hip', 'ankle'] }))
    expect(h.reps()).toBe(1)
  })

  it('uses the knee for the body line when the feet are out of frame', () => {
    h.rep(172, 75, (e) => sidePose(e, { drop: ['ankle'] }))
    expect(h.reps()).toBe(1)
    h.rep(172, 75, (e) => sidePose(e, { drop: ['ankle'], align: 135 }))
    expect(h.reps()).toBe(1) // a bad plank is still caught via the knee
    expect(h.saw('Hips are sagging')).toBe(true)
  })

  it('counts with only shoulder and hip for the body (no legs in frame)', () => {
    h.rep(172, 75, (e) => sidePose(e, { drop: ['ankle', 'knee'] }))
    expect(h.reps()).toBe(1)
  })

  it('still rejects standing arm bends when only the knee or only the hip is visible', () => {
    const standing = (e: number, drop: string[]): Pose => {
      // Upright body: hip and knee straight below the shoulder.
      const p = sidePose(e, { drop })
      for (const k of p.keypoints) {
        if (k.name.endsWith('hip')) Object.assign(k, { x: 200, y: 450 })
        if (k.name.endsWith('knee')) Object.assign(k, { x: 200, y: 600 })
        if (k.name.endsWith('ankle')) Object.assign(k, { x: 200, y: 750 })
      }
      return p
    }
    h.rep(172, 60, (e) => standing(e, ['ankle']))
    h.rep(172, 60, (e) => standing(e, ['ankle', 'knee']))
    expect(h.reps()).toBe(0)
  })

  it('counts the elbow range a 2D camera really sees (lockout ~152°, bottom ~95°)', () => {
    for (let i = 0; i < 3; i++) h.rep(152, 95, (e) => sidePose(e))
    expect(h.reps()).toBe(3)
  })

  it('does not void reps because of hip jitter on a lying body', () => {
    // A fresh noisy reading every frame: a 2-frame dip to a "bad" plank every 7 frames, on top of +/-6° noise.
    let k = 0
    const noisy = (e: number) => {
      k += 1
      return sidePose(e, { align: k % 7 < 2 ? 138 : 176, jitter: Math.sin(k * 1.7) * 6 - 6 })
    }
    const hold = (e: number) => {
      for (let i = 0; i < 6; i++) h.feed(noisy(e))
    }
    for (let i = 0; i < 3; i++) {
      hold(172)
      h.move(172, 75, 15, noisy)
      hold(75)
      h.move(75, 172, 15, noisy)
      hold(172)
    }
    expect(h.reps()).toBe(3)
  })

  /**
   * Front view: camera on the floor ahead of the head. depth 0 = arms locked out, 1 = chest low.
   * Hands stay planted; the shoulders drop toward them, elbows flare out to the sides.
   */
  function frontPose(depth: number, o: { hips?: 'plank' | 'standing' | 'hidden'; hands?: number; score?: number } = {}): Pose {
    const score = o.score ?? 0.8
    const sy = 300 + depth * 70
    const handY = 420 - (o.hands ?? 0)
    const parts: Kp[] = [
      { name: 'left_shoulder', x: 260, y: sy, score },
      { name: 'right_shoulder', x: 380, y: sy, score },
      { name: 'left_elbow', x: 240 - depth * 30, y: sy + 55 - depth * 20, score },
      { name: 'right_elbow', x: 400 + depth * 30, y: sy + 55 - depth * 20, score },
      { name: 'left_wrist', x: 250, y: handY, score },
      { name: 'right_wrist', x: 390, y: handY, score },
    ]
    const hips = o.hips ?? 'plank'
    if (hips !== 'hidden') {
      const hy = hips === 'plank' ? 280 : sy + 190
      parts.push({ name: 'left_hip', x: 285, y: hy, score }, { name: 'right_hip', x: 355, y: hy, score })
    }
    return { keypoints: parts }
  }

  it('counts push-ups filmed from the front', () => {
    for (let i = 0; i < 3; i++) h.rep(0, 1, (d) => frontPose(d))
    expect(h.reps()).toBe(3)
    expect(h.saw('Turn side-on')).toBe(true)
  })

  it('counts front-view push-ups with the hips hidden behind the shoulders', () => {
    for (let i = 0; i < 2; i++) h.rep(0, 1, (d) => frontPose(d, { hips: 'hidden' }))
    expect(h.reps()).toBe(2)
  })

  it('front view: a shallow push-up is not counted and gets "Go lower"', () => {
    h.rep(0, 0.3, (d) => frontPose(d))
    expect(h.reps()).toBe(0)
    expect(h.saw('Go lower')).toBe(true)
  })

  it('front view: tolerates a few pixels of hand and shoulder jitter', () => {
    let k = 0
    for (let i = 0; i < 3; i++) {
      h.rep(0, 1, (d) => {
        k += 1
        return frontPose(d + Math.sin(k * 2.3) * 0.03, { hands: Math.sin(k * 1.1) * 4 })
      })
    }
    expect(h.reps()).toBe(3)
  })

  it('front view: never counts arm bends while standing facing the camera', () => {
    // Shoulders still, hands rising toward them (a curl), hips well below the shoulders.
    for (let i = 0; i < 3; i++) h.rep(0, 1, (d) => frontPose(0, { hips: 'standing', hands: d * 90 }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Get into a plank')).toBe(true)
  })

  it('front view: never counts arm bends when the hips are out of frame', () => {
    for (let i = 0; i < 3; i++) h.rep(0, 1, (d) => frontPose(0, { hips: 'hidden', hands: d * 90 }))
    expect(h.reps()).toBe(0)
    expect(h.saw('Keep your hands planted')).toBe(true)
  })

  it('switching between side and front view mid-rep discards that rep, then counts normally', () => {
    h.feed(sidePose(172), 6)
    h.move(172, 75, 15, (e) => sidePose(e))
    h.feed(frontPose(0), 15) // the user turned: the half-done side rep must not complete here
    expect(h.reps()).toBe(0)
    h.rep(0, 1, (d) => frontPose(d))
    expect(h.reps()).toBe(1)
  })

  it('a single frame that looks like the other view does not switch views', () => {
    h.feed(sidePose(172), 6)
    h.move(172, 75, 15, (e) => sidePose(e))
    h.feed(frontPose(1), 1)
    h.feed(sidePose(75), 5)
    h.move(75, 172, 15, (e) => sidePose(e))
    h.feed(sidePose(172), 6)
    expect(h.reps()).toBe(1)
  })
})
