import type { Exercise } from '../types'

type Kp = { name: string; x: number; y: number; score: number }
type XY = { x: number; y: number }

/**
 * Demo-mode motion simulator: a side-on figure doing one rep per 2π of `t`, starting from the rest position
 * (standing, arms locked out, arm straight). Each pose is built from fixed limb lengths and joint angles so
 * the engine sees the same geometry a real, well-performed rep would give it.
 */
export function generateSimulatedPose(ex: Exercise, t: number): { keypoints: Kp[] } {
  // 0 at rest, 1 at the far end of the rep, easing in and out like a controlled rep.
  const c = (1 - Math.cos(t)) / 2
  if (ex === 'squat') return squat(c)
  if (ex === 'pushup') return pushup(c)
  return curl(c)
}

const rad = (deg: number) => (deg * Math.PI) / 180
/** Point `len` away from `from`, at `deg` clockwise from straight up (image y grows downward). */
const polar = (from: XY, len: number, deg: number): XY => ({
  x: from.x + Math.sin(rad(deg)) * len,
  y: from.y - Math.cos(rad(deg)) * len,
})
const kp = (name: string, p: XY, score: number): Kp => ({ name, x: p.x, y: p.y, score })

function squat(c: number) {
  // Facing right. At the bottom the thighs are just below parallel, shins lean 35° and the torso 40°:
  // an upright squat with the torso roughly parallel to the shins.
  const ankle = { x: 300, y: 440 }
  const knee = polar(ankle, 110, 35 * c)
  const hip = polar(knee, 110, -95 * c)
  const shoulder = polar(hip, 120, 40 * c)
  const elbow = polar(shoulder, 60, 80 + 10 * c) // arms reach forward for balance
  const wrist = polar(elbow, 55, 85 + 10 * c)
  const right = (p: XY): XY => ({ x: p.x + 8, y: p.y })
  return {
    keypoints: [
      kp('left_shoulder', shoulder, 0.95),
      kp('left_hip', hip, 0.95),
      kp('left_knee', knee, 0.95),
      kp('left_ankle', ankle, 0.95),
      kp('left_elbow', elbow, 0.9),
      kp('left_wrist', wrist, 0.9),
      kp('right_shoulder', right(shoulder), 0.8),
      kp('right_hip', right(hip), 0.8),
      kp('right_knee', right(knee), 0.8),
      kp('right_ankle', right(ankle), 0.8),
    ],
  }
}

/** The upper of the two points at distance r1 from p1 and r2 from p2 (the circles must intersect). */
function intersectUpper(p1: XY, r1: number, p2: XY, r2: number): XY {
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const d = Math.hypot(dx, dy)
  const along = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - along * along))
  const mx = p1.x + (dx * along) / d
  const my = p1.y + (dy * along) / d
  const a = { x: mx + (dy * h) / d, y: my - (dx * h) / d }
  const b = { x: mx - (dy * h) / d, y: my + (dx * h) / d }
  return a.y < b.y ? a : b
}

function pushup(c: number) {
  // Facing left, hands fixed on the floor, toes as the pivot: the body stays a rigid straight plank and
  // only its angle changes. The elbow angle drives the movement, from 172° (locked out) to 70° (chest low).
  const upper = 70
  const fore = 70
  const bodyLen = 330 // shoulder to ankle
  const wrist = { x: 200, y: 420 }
  const ankle = { x: 540, y: 405 }
  const elbowDeg = 172 - 102 * c
  const reach = Math.sqrt(upper * upper + fore * fore - 2 * upper * fore * Math.cos(rad(elbowDeg)))
  const shoulder = intersectUpper(wrist, reach, ankle, bodyLen)
  const elbowBack = pickElbow(shoulder, wrist, upper, fore)
  const along = (f: number): XY => ({ x: shoulder.x + (ankle.x - shoulder.x) * f, y: shoulder.y + (ankle.y - shoulder.y) * f })
  return {
    keypoints: [
      kp('left_shoulder', shoulder, 0.95),
      kp('left_elbow', elbowBack, 0.95),
      kp('left_wrist', wrist, 0.95),
      kp('left_hip', along(0.48), 0.95),
      kp('left_knee', along(0.74), 0.9),
      kp('left_ankle', ankle, 0.95),
    ],
  }
}

/** Elbow position for a two-link arm from shoulder to wrist, bending toward the feet (larger x). */
function pickElbow(shoulder: XY, wrist: XY, upper: number, fore: number): XY {
  const dx = wrist.x - shoulder.x
  const dy = wrist.y - shoulder.y
  const d = Math.hypot(dx, dy)
  const along = (upper * upper - fore * fore + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, upper * upper - along * along))
  const mx = shoulder.x + (dx * along) / d
  const my = shoulder.y + (dy * along) / d
  const a = { x: mx + (dy * h) / d, y: my - (dx * h) / d }
  const b = { x: mx - (dy * h) / d, y: my + (dx * h) / d }
  return a.x > b.x ? a : b
}

function curl(c: number) {
  // Facing right, standing upright. The working (near) arm curls from 165° to 40° with the elbow drifting
  // forward only slightly; the far arm hangs still and is less visible, as it would be side-on.
  const shoulder = { x: 320, y: 160 }
  const hip = { x: 318, y: 330 }
  const elbow = polar(shoulder, 80, 180 - 6 * c)
  const elbowDeg = 165 - 125 * c
  // Forearm direction: the elbow-to-shoulder direction turned forward by the elbow angle.
  const upDeg = -6 * c // elbow-to-shoulder direction, clockwise from straight up
  const wrist = polar(elbow, 70, upDeg + elbowDeg)
  const far = (p: XY): XY => ({ x: p.x + 10, y: p.y })
  return {
    keypoints: [
      kp('left_shoulder', shoulder, 0.95),
      kp('left_elbow', elbow, 0.95),
      kp('left_wrist', wrist, 0.95),
      kp('left_hip', hip, 0.9),
      kp('right_shoulder', far(shoulder), 0.6),
      kp('right_elbow', far(polar(shoulder, 80, 178)), 0.6),
      kp('right_wrist', far(polar(polar(shoulder, 80, 178), 70, 182)), 0.6),
      kp('right_hip', far(hip), 0.6),
    ],
  }
}
