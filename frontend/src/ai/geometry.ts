import type { Point } from '../types'

/** Segments shorter than this (in pixels) are treated as collapsed landmarks. */
export const MIN_SEGMENT_PX = 1
/** A segment shorter than this fraction of its partner means the two landmarks have collapsed onto each other. */
export const MIN_SEGMENT_RATIO = 0.2

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/**
 * Angle ABC in degrees, or null when it is meaningless: a segment of (near) zero length, or one
 * collapsed to a small fraction of the other (for example a wrist detected on top of the elbow).
 * A collapsed joint must never read as a fully bent one.
 */
export function angle(a: Point, b: Point, c: Point, minRatio = MIN_SEGMENT_RATIO): number | null {
  const ab = { x: a.x - b.x, y: a.y - b.y }
  const cb = { x: c.x - b.x, y: c.y - b.y }
  const lenAB = Math.hypot(ab.x, ab.y)
  const lenCB = Math.hypot(cb.x, cb.y)
  if (!Number.isFinite(lenAB) || !Number.isFinite(lenCB)) return null
  if (lenAB < MIN_SEGMENT_PX || lenCB < MIN_SEGMENT_PX) return null
  if (Math.min(lenAB, lenCB) < minRatio * Math.max(lenAB, lenCB)) return null
  const cosine = Math.max(-1, Math.min(1, (ab.x * cb.x + ab.y * cb.y) / (lenAB * lenCB)))
  return (Math.acos(cosine) * 180) / Math.PI
}

/** A named keypoint with finite coordinates and at least `threshold` confidence, or null. */
export function keypoint(pose: any, name: string, threshold = 0.35): Point | null {
  if (!pose?.keypoints || !Array.isArray(pose.keypoints)) return null
  const kp = pose.keypoints.find(
    (k: any) =>
      k?.name === name &&
      Number.isFinite(k.x) &&
      Number.isFinite(k.y) &&
      (k.score ?? 1) >= threshold,
  )
  return kp ? { x: kp.x, y: kp.y, score: kp.score ?? 1, name: kp.name } : null
}

export const POSE_CONNECTIONS: [string, string][] = [
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'],
  ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'],
  ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'],
  ['right_shoulder', 'right_hip'],
  ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'],
  ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'],
  ['right_knee', 'right_ankle'],
]
