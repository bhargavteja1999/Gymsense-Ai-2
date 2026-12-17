import { angle, distance, keypoint, MIN_SEGMENT_RATIO } from './geometry'
import type { CoachingResult, Exercise, Point } from '../types'

type Side = 'left' | 'right'

/**
 * Where the tracked joint angle sits on a frame.
 * arm: the position that must be reached before a rep can count (bottom of a squat or push-up, arm straight in a curl).
 * count: the position that completes the rep (standing, arms locked out, arm fully curled).
 * mid: between the two thresholds.
 */
type Zone = 'arm' | 'count' | 'mid'
type EndZone = 'arm' | 'count'
/** side: camera beside the body (the default). front: camera on the floor ahead of the user's head. */
type PushupView = 'side' | 'front'

/** Phase labels shown for each zone, unchanged from before (a curl's DOWN is the straight arm, UP the curled one). */
const PHASES: Record<Zone, string> = { arm: 'DOWN', count: 'UP', mid: 'MID' }

/** A zone must be seen on this many consecutive valid frames before it is accepted (about 100 ms at 30 fps). */
export const CONFIRM_FRAMES = 3
/**
 * A rep faster than this is treated as noise and not counted. A rep is timed over its full cycle: from the end of
 * the previous rep (last frame in the completing position), or for the first rep from when it was armed.
 */
export const MIN_REP_MS = 400
/** After this long without a valid frame, any half-finished rep is discarded. */
export const TRACKING_LOSS_RESET_MS = 1000
/** The other side must be at least this much more confident (mean keypoint score)... */
export const SIDE_SWITCH_MARGIN = 0.1
/** ...for this many consecutive frames before tracking switches to it. */
export const SIDE_SWITCH_FRAMES = 5
/** How long each arm's elbow-angle history is kept for curl arm selection. */
const ARM_HISTORY_MS = 2000

/**
 * Every tunable threshold, in degrees unless stated. Pass overrides to the constructor to change them;
 * anything left out keeps its default.
 */
export interface ExerciseConfig {
  squat: {
    /** Thigh angle (against the vertical below the knee: 180 standing, 90 thighs parallel) above which the user is standing. */
    standAbove: number
    /** Thigh angle below which the squat is deep enough to count. */
    depthBelow: number
    /** Forward lean of the torso (hip to shoulder, from vertical) above which the user is told to keep their chest up... */
    leanWarn: number
    /** ...and above which, held for rep.faultFrames frames, the rep is not counted (torso close to horizontal). */
    leanReject: number
    /** How much further the torso may lean than the shin before coaching (needs the ankle; skipped without it). */
    torsoShinGap: number
  }
  pushup: {
    /** Elbow angle above which the arms are locked out. */
    lockoutAbove: number
    /** Elbow angle below which the push-up is deep enough to count. */
    depthBelow: number
    /** Steepest the shoulder-to-ankle line may be, from horizontal, for the frame to be a push-up at all (allows inclines). */
    maxBodyTilt: number
    /** Shoulder-hip-ankle angle below which the plank is coached... */
    plankWarnBelow: number
    /** ...and below which, held for rep.faultFrames frames, the rep is not counted. */
    plankRejectBelow: number
    /**
     * Minimum landmark confidence. Lower than for standing exercises: a body lying side-on hides half its
     * landmarks and the detector is less sure of the rest, so 0.35 rejected most real push-up frames.
     */
    minKeypointScore: number
    /** Front view (camera ahead of the head): shoulder width above this multiple of upper-arm length. */
    frontShoulderRatio: number
    /** Front view: hips more than this many shoulder widths below the shoulders mean the user is upright. */
    frontStandingHipDrop: number
    /** Front view: hands that move more than this many shoulder widths are not planted on the floor. */
    frontHandDrift: number
    /** Front view: how long (ms) the user's lockout height is remembered, to calibrate depth. */
    frontCalibrationMs: number
  }
  curl: {
    /** Elbow angle above which the arm is straight. */
    extendedAbove: number
    /** Elbow angle below which the arm is fully curled. */
    curledBelow: number
    /** Change in torso lean from the user's own resting posture that counts as swinging... */
    swingWarn: number
    /** ...and the change that, held for rep.faultFrames frames, means the rep was cheated and is not counted. */
    swingReject: number
    /** Torso lean from vertical, whatever the resting posture, above which the user is told to stand tall. */
    uprightWarn: number
    /** Angle between upper arm and torso (or vertical, without a hip) above which the elbow is drifting... */
    elbowDriftWarn: number
    /** ...and above which, held for rep.faultFrames frames, the shoulder did the lift and the rep is not counted. */
    elbowDriftReject: number
    /** The other arm must move this many degrees more than the tracked arm... */
    activeArmMargin: number
    /** ...measured as the elbow-angle range over this window (ms). */
    motionWindowMs: number
  }
  rep: {
    /** Degrees past the starting threshold a movement must go to be treated as an attempted rep. */
    minAttempt: number
    /** Degrees back from the furthest point that mean the user has reversed. */
    turnaround: number
    /** Consecutive frames a rep-rejecting fault must persist before the rep is marked bad (one bad frame is noise). */
    faultFrames: number
    /** How long a rep result message (counted, not counted) stays on screen, in ms. */
    noticeMs: number
    /** Score deducted on frames where the user is reversing out of an incomplete rep. */
    incompletePenalty: number
  }
}

export const DEFAULT_CONFIG: ExerciseConfig = {
  squat: { standAbove: 155, depthBelow: 105, leanWarn: 50, leanReject: 70, torsoShinGap: 25 },
  pushup: {
    lockoutAbove: 150,
    depthBelow: 100,
    maxBodyTilt: 45,
    plankWarnBelow: 160,
    plankRejectBelow: 145,
    minKeypointScore: 0.25,
    frontShoulderRatio: 0.6,
    frontStandingHipDrop: 0.8,
    frontHandDrift: 0.25,
    frontCalibrationMs: 15000,
  },
  curl: {
    extendedAbove: 150,
    curledBelow: 55,
    swingWarn: 10,
    swingReject: 20,
    uprightWarn: 25,
    elbowDriftWarn: 25,
    elbowDriftReject: 40,
    activeArmMargin: 25,
    motionWindowMs: 800,
  },
  rep: { minAttempt: 15, turnaround: 8, faultFrames: 3, noticeMs: 1800, incompletePenalty: 25 },
}

export type ExerciseConfigOverrides = { [K in keyof ExerciseConfig]?: Partial<ExerciseConfig[K]> }

/**
 * The tracked angle runs between a low end and a high end. Squat and push-up reps start high (standing,
 * locked out) and arm at the low end; a curl starts high (straight arm, where it arms) and counts at the low end.
 */
interface ZoneSpec {
  low: EndZone
  lowBelow: number
  highAbove: number
}

interface Messages {
  good: string
  notVisible: string
  /** The rep turned back before reaching the low end / high end. */
  missedLow: string
  missedHigh: string
  counted: (lowest: number) => string
}

const MESSAGES: Record<Exercise, Messages> = {
  squat: {
    good: 'Good squat mechanics.',
    notVisible: 'Move into frame so your shoulder, hip and knee are visible.',
    missedLow: 'Go deeper: squat until your thighs are about parallel to the floor.',
    missedHigh: 'Stand all the way up to finish each rep.',
    counted: (lowest) => `Good rep: depth ${Math.round(lowest)}°.`,
  },
  pushup: {
    good: 'Good push-up position.',
    notVisible: 'Show your full side profile to the camera.',
    missedLow: 'Go lower: bend your elbows to about 90°.',
    missedHigh: 'Push all the way up until your arms are straight.',
    counted: () => 'Good rep: full range.',
  },
  curl: {
    good: 'Good bicep curl form.',
    notVisible: 'Show your arm clearly to the camera.',
    missedLow: 'Curl all the way up: bring the weight to your shoulder.',
    missedHigh: 'Lower the weight until your arm is fully straight.',
    counted: () => 'Good rep: full range.',
  },
}

const NOT_COUNTED = 'Rep not counted.'

/** A form problem seen on one frame. A rejecting fault that persists stops the current rep from counting. */
interface Fault {
  message: string
  penalty: number
  reject?: boolean
}

/** What happened in a whole session, for saving to history. */
export interface SessionSummary {
  reps: number
  /** Attempts that did not count: incomplete range, rushed, or voided by bad form. */
  repsNotCounted: number
  /** Average form score over tracked frames, or null if the body was never tracked. */
  averageScore: number | null
  /** From the first to the last tracked frame, or null if nothing was tracked. */
  durationSeconds: number | null
  /** Form problems, each counted once per episode (not per frame), most frequent first. */
  formIssues: { issue: string; count: number }[]
  /** One line describing the session's form. */
  feedback: string
}

/** Short name for a coaching message, for history: the part before the colon, without a final period. */
export function issueLabel(message: string): string {
  return message.split(':')[0].trim().replace(/\.$/, '')
}

interface SideSelection {
  side: Side
  points: Record<string, Point>
  avgScore: number
}

interface Notice {
  text: string
  until: number
  /** Rep-rejection notices outrank live form cues; a "good rep" notice does not. */
  important: boolean
}

const otherEnd = (z: EndZone): EndZone => (z === 'arm' ? 'count' : 'arm')
const deg = (rad: number) => (rad * 180) / Math.PI

/** Angle of the segment base -> top from straight up, 0 to 180, ignoring which way it leans. */
function leanFromVertical(base: Point, top: Point): number {
  return deg(Math.atan2(Math.abs(top.x - base.x), base.y - top.y))
}

export class ExerciseEngine {
  private readonly cfg: ExerciseConfig

  private phase = 'UNKNOWN'
  private reps = 0
  private scoreSamples: number[] = []
  /** Whole-session totals over frames where the body was tracked; this is what gets saved. */
  private sessionScoreSum = 0
  private sessionScoreCount = 0
  private exercise: Exercise | null = null

  // Rep state machine
  private candidateZone: Zone | null = null
  private candidateFrames = 0
  /** True once the arm zone has been confirmed; the next confirmed count zone completes a rep. */
  private armed = false
  /** Time of the last confirmed frame in the count zone: where the previous rep ended. */
  private lastCountTime: number | null = null
  /** Time the current rep was armed; the rep start when there is no previous rep to time from. */
  private armTime: number | null = null
  private lastValidTime: number | null = null

  // Per-rep tracking
  /** The end zone most recently confirmed: movement away from it is an excursion toward the other end. */
  private anchor: EndZone | null = null
  /** Furthest sustained progress (degrees past the anchor's threshold) of the current excursion. */
  private peak = 0
  /** Angles of the last few consecutive valid frames, so one noisy frame cannot set the peak. */
  private recent: number[] = []
  /** Lowest angle since the user was last at rest: a squat's or push-up's depth. */
  private repLow = Infinity
  private lastRepDepth: number | null = null
  /** Consecutive frames with a rep-rejecting fault, and the fault latched for the current rep. */
  private faultRun = 0
  private repFault: string | null = null
  private notice: Notice | null = null

  // Session summary
  private firstTrackedTime: number | null = null
  private lastTrackedTime: number | null = null
  private repsNotCounted = 0
  /** Times each form issue happened in the session. */
  private issueCounts = new Map<string, number>()
  /** Consecutive frames each live fault has been shown, to count an episode once it persists. */
  private faultStreaks = new Map<string, number>()

  // Side selection
  private side: Side | null = null
  private challengerFrames = 0
  /** Recent elbow angles per arm, for picking the arm that is actually curling. */
  private armHistory: Record<Side, { t: number; a: number }[]> = { left: [], right: [] }
  /** The user's resting torso lean during curls (signed degrees), to measure swing against. */
  private torsoBaseline: number | null = null

  // Push-up view
  /** Which way the camera sees the push-up; changes only after SIDE_SWITCH_FRAMES frames agree. */
  private pushupView: PushupView | null = null
  private viewChallengerFrames = 0
  /** Front view: where the hands are planted, recent shoulder heights, and sustained heights for calibration. */
  private handAnchor: { x: number; y: number } | null = null
  private frontRecent: number[] = []
  private frontHeights: { t: number; d: number }[] = []

  constructor(overrides: ExerciseConfigOverrides = {}) {
    this.cfg = {
      squat: { ...DEFAULT_CONFIG.squat, ...overrides.squat },
      pushup: { ...DEFAULT_CONFIG.pushup, ...overrides.pushup },
      curl: { ...DEFAULT_CONFIG.curl, ...overrides.curl },
      rep: { ...DEFAULT_CONFIG.rep, ...overrides.rep },
    }
  }

  reset() {
    this.phase = 'UNKNOWN'
    this.reps = 0
    this.scoreSamples = []
    this.sessionScoreSum = 0
    this.sessionScoreCount = 0
    this.exercise = null
    this.lastRepDepth = null
    this.notice = null
    this.firstTrackedTime = null
    this.lastTrackedTime = null
    this.repsNotCounted = 0
    this.issueCounts = new Map()
    this.faultStreaks = new Map()
    this.resetRepState()
    this.resetTracking()
  }

  /** Discards any rep in progress without counting it. */
  private resetRepState() {
    this.phase = 'UNKNOWN'
    this.candidateZone = null
    this.candidateFrames = 0
    this.armed = false
    this.lastCountTime = null
    this.armTime = null
    this.anchor = null
    this.peak = 0
    this.recent = []
    this.repLow = Infinity
    this.faultRun = 0
    this.repFault = null
  }

  /** Forgets who is being tracked: side, arm motion history and resting posture. */
  private resetTracking() {
    this.lastValidTime = null
    this.side = null
    this.challengerFrames = 0
    this.armHistory = { left: [], right: [] }
    this.torsoBaseline = null
    this.pushupView = null
    this.viewChallengerFrames = 0
    this.resetPushupView()
  }

  private resetPushupView() {
    this.handAnchor = null
    this.frontRecent = []
    this.frontHeights = []
  }

  getReps() {
    return this.reps
  }

  /** Lowest tracked angle of the last counted rep (squat thigh angle, push-up or curl elbow angle), or null. */
  getLastRepDepth(): number | null {
    return this.lastRepDepth
  }

  /** Average form score across the whole session (0-100), or null if the body was never tracked. */
  getSessionScore(): number | null {
    return this.sessionScoreCount ? Math.round(this.sessionScoreSum / this.sessionScoreCount) : null
  }

  getSessionSummary(): SessionSummary {
    const formIssues = [...this.issueCounts.entries()]
      .map(([issue, count]) => ({ issue, count }))
      .sort((a, b) => b.count - a.count || a.issue.localeCompare(b.issue))
      .slice(0, 10)
    const durationSeconds =
      this.firstTrackedTime !== null && this.lastTrackedTime !== null
        ? Math.round((this.lastTrackedTime - this.firstTrackedTime) / 1000)
        : null
    const top = formIssues[0]
    const feedback = top
      ? `Most frequent issue: ${top.issue} (${top.count}x).`
      : this.reps > 0
        ? 'Clean form: no form issues detected.'
        : 'No reps completed.'
    return {
      reps: this.reps,
      repsNotCounted: this.repsNotCounted,
      averageScore: this.getSessionScore(),
      durationSeconds,
      formIssues,
      feedback,
    }
  }

  private recordIssue(message: string) {
    const label = issueLabel(message)
    this.issueCounts.set(label, (this.issueCounts.get(label) ?? 0) + 1)
  }

  /** A rep attempt that did not count, and why. */
  private notCounted(reason: string, now: number) {
    this.repsNotCounted += 1
    this.notify(`${NOT_COUNTED} ${reason}`, now, true)
  }

  /**
   * Processes one frame. `now` is the frame time in milliseconds; it defaults to the current time
   * and only needs passing in tests or when replaying recorded frames.
   */
  process(pose: any, exercise: Exercise, now: number = performance.now()): CoachingResult {
    // Sustained tracking loss (whether or not frames reached the engine) abandons any half-done rep.
    if (this.lastValidTime !== null && now - this.lastValidTime > TRACKING_LOSS_RESET_MS) {
      this.resetRepState()
      this.resetTracking()
    }
    // A rep in progress for one exercise means nothing for another.
    if (this.exercise !== null && this.exercise !== exercise) {
      this.resetRepState()
      this.resetTracking()
    }
    this.exercise = exercise
    if (exercise === 'squat') return this.squat(pose, now)
    if (exercise === 'pushup') return this.pushup(pose, now)
    return this.curl(pose, now)
  }

  private finish(
    score: number,
    angleValue: number | null,
    feedback: string,
    confidence: number,
    repCompleted = false,
  ): CoachingResult {
    const validScore = Number.isFinite(score) ? score : 0
    const safeScore = Math.max(0, Math.min(100, Math.round(validScore)))
    this.scoreSamples.push(safeScore)
    if (this.scoreSamples.length > 20) this.scoreSamples.shift()
    // Frames without the body in view (no angle) say nothing about form, so they are left out.
    if (angleValue !== null && Number.isFinite(angleValue)) {
      this.sessionScoreSum += safeScore
      this.sessionScoreCount += 1
    }

    const avg = this.scoreSamples.length
      ? Math.round(this.scoreSamples.reduce((a, b) => a + b, 0) / this.scoreSamples.length)
      : 0

    return {
      phase: this.phase,
      repCompleted,
      score: avg,
      angle: angleValue !== null && Number.isFinite(angleValue) ? angleValue : null,
      feedback,
      confidence: Number.isFinite(confidence) ? confidence : 0,
      engine: 'landmark-rules',
      engineVersion: '0.4.0',
    }
  }

  /** A frame whose landmarks cannot be trusted: it breaks any run of consecutive frames and is never counted. */
  private invalid(feedback: string): CoachingResult {
    this.candidateZone = null
    this.candidateFrames = 0
    this.recent = []
    this.faultRun = 0
    this.faultStreaks = new Map()
    return this.finish(0, null, feedback, 0.2)
  }

  private notify(text: string, now: number, important: boolean) {
    this.notice = { text, until: now + this.cfg.rep.noticeMs, important }
  }

  private zones(ex: Exercise): ZoneSpec {
    if (ex === 'squat') return { low: 'arm', lowBelow: this.cfg.squat.depthBelow, highAbove: this.cfg.squat.standAbove }
    if (ex === 'pushup') return { low: 'arm', lowBelow: this.cfg.pushup.depthBelow, highAbove: this.cfg.pushup.lockoutAbove }
    return { low: 'count', lowBelow: this.cfg.curl.curledBelow, highAbove: this.cfg.curl.extendedAbove }
  }

  /** Degrees an angle has moved past the anchor's threshold toward the other end (negative while still inside it). */
  private progress(a: number, spec: ZoneSpec): number {
    return this.anchor === spec.low ? a - spec.lowBelow : spec.highAbove - a
  }

  /** The cue for an excursion from the anchor that falls short of the other end. */
  private missedCue(ex: Exercise, spec: ZoneSpec): string {
    return otherEnd(this.anchor!) === spec.low ? MESSAGES[ex].missedLow : MESSAGES[ex].missedHigh
  }

  /**
   * Feeds one valid frame's zone into the rep state machine. Returns true when this frame completes a rep.
   * A zone only takes effect after CONFIRM_FRAMES consecutive frames, so a single noisy frame cannot move it.
   */
  private advance(zone: Zone, now: number, ex: Exercise, spec: ZoneSpec): boolean {
    this.lastValidTime = now
    if (zone === this.candidateZone) this.candidateFrames += 1
    else {
      this.candidateZone = zone
      this.candidateFrames = 1
    }
    if (this.candidateFrames < CONFIRM_FRAMES) return false

    this.phase = PHASES[zone]
    let completed = false

    if (zone === 'count' && this.armed) {
      this.armed = false
      const start = this.lastCountTime ?? this.armTime
      // Too fast to be a real rep: drop it, and require a fresh arm before the next one.
      if (start !== null && now - start >= MIN_REP_MS) {
        if (this.repFault) {
          // The fault itself was already recorded as an issue when it persisted.
          this.notCounted(this.repFault, now)
        } else {
          this.reps += 1
          completed = true
          this.lastRepDepth = this.repLow
          this.notify(MESSAGES[ex].counted(this.repLow), now, false)
        }
      } else {
        const reason = 'Slow down and control the movement.'
        this.recordIssue(reason)
        this.notCounted(reason, now)
      }
      this.armTime = null
      this.repFault = null
    } else if (zone === 'arm' && !this.armed) {
      this.armed = true
      this.armTime = now
    }

    if (zone !== 'mid') {
      // Back where the excursion started without reaching the other end: an incomplete rep.
      if (zone === this.anchor && this.peak >= this.cfg.rep.minAttempt) {
        const cue = this.missedCue(ex, spec)
        this.recordIssue(cue)
        this.notCounted(cue, now)
      }
      this.anchor = zone
      this.peak = 0
    }

    const rest = otherEnd(spec.low)
    if (zone === rest) {
      // At rest with clean form: the next rep starts with a clean slate.
      if (this.faultRun === 0) this.repFault = null
      this.repLow = Infinity
    }

    // Updated after the completion test, so the rep that ends here is timed from the previous one.
    if (zone === 'count') this.lastCountTime = now
    return completed
  }

  /**
   * Shared tail of every exercise: runs the rep state machine on the tracked angle, latches persistent
   * rep-rejecting faults, detects incomplete reps, and picks the score and the one message to show.
   */
  private evaluate(
    ex: Exercise,
    a: number,
    faults: Fault[],
    confidence: number,
    now: number,
    good = MESSAGES[ex].good,
  ): CoachingResult {
    const spec = this.zones(ex)
    const zone: Zone = a < spec.lowBelow ? spec.low : a > spec.highAbove ? otherEnd(spec.low) : 'mid'

    if (this.firstTrackedTime === null) this.firstTrackedTime = now
    this.lastTrackedTime = now
    // A form issue counts once per episode, when it has persisted for rep.faultFrames frames.
    const streaks = new Map<string, number>()
    for (const f of faults) {
      const run = (this.faultStreaks.get(f.message) ?? 0) + 1
      streaks.set(f.message, run)
      if (run === this.cfg.rep.faultFrames) this.recordIssue(f.message)
    }
    this.faultStreaks = streaks

    const rejecting = faults.find((f) => f.reject)
    if (rejecting) {
      this.faultRun += 1
      if (this.faultRun >= this.cfg.rep.faultFrames && this.repFault === null) this.repFault = rejecting.message
    } else this.faultRun = 0

    // The excursion's furthest point is the furthest position held for CONFIRM_FRAMES consecutive frames.
    this.recent.push(a)
    if (this.recent.length > CONFIRM_FRAMES) this.recent.shift()
    if (this.anchor && this.recent.length === CONFIRM_FRAMES) {
      const sustained = Math.min(...this.recent.map((x) => this.progress(x, spec)))
      if (sustained > this.peak) this.peak = sustained
    }
    this.repLow = Math.min(this.repLow, a)

    const completed = this.advance(zone, now, ex, spec)

    // Live cue: the user has clearly reversed out of an attempt that has not reached the other end.
    let cue: string | null = null
    if (zone === 'mid' && this.anchor && this.peak >= this.cfg.rep.minAttempt && this.recent.length === CONFIRM_FRAMES) {
      const latest = Math.max(...this.recent.map((x) => this.progress(x, spec)))
      if (latest <= this.peak - this.cfg.rep.turnaround) cue = this.missedCue(ex, spec)
    }

    const penalty = faults.reduce((sum, f) => sum + f.penalty, 0) + (cue ? this.cfg.rep.incompletePenalty : 0)
    const worst = [...faults].sort((x, y) => Number(!!y.reject) - Number(!!x.reject) || y.penalty - x.penalty)[0]
    const notice = this.notice && now < this.notice.until ? this.notice : null
    const feedback =
      (notice?.important ? notice.text : null) ?? worst?.message ?? cue ?? notice?.text ?? good

    return this.finish(100 - penalty, a, feedback, confidence, completed)
  }

  /**
   * Chooses which side of the body to track. Only a side with every required landmark is eligible.
   * Once a side is chosen, the other side must be clearly more confident for several frames before
   * tracking switches, and a switch discards the rep in progress (angles from two limbs are not comparable).
   * Returns null when no side can be used on this frame.
   */
  private selectSide(pose: any, parts: string[], minScore?: number): SideSelection | null {
    const left = this.selectSideOf(pose, 'left', parts, minScore)
    const right = this.selectSideOf(pose, 'right', parts, minScore)

    if (this.side === null) {
      const first = left && right ? (right.avgScore > left.avgScore ? right : left) : left ?? right
      if (first) {
        this.side = first.side
        this.challengerFrames = 0
      }
      return first
    }

    const current = this.side === 'left' ? left : right
    const other = this.side === 'left' ? right : left
    const otherIsBetter = other !== null && (current === null || other.avgScore > current.avgScore + SIDE_SWITCH_MARGIN)

    if (!otherIsBetter) {
      this.challengerFrames = 0
      return current
    }

    this.challengerFrames += 1
    if (this.challengerFrames < SIDE_SWITCH_FRAMES) return current // null if the current side is incomplete: frame skipped

    this.side = other!.side
    this.challengerFrames = 0
    this.resetRepState()
    return other
  }

  /**
   * Curl arm selection: tracks the arm that is moving, not the one the detector is most sure of.
   * Each arm's elbow-angle range over the motion window measures its activity. The tracked arm is kept
   * unless the other one moves clearly more (by activeArmMargin) for SIDE_SWITCH_FRAMES frames in a row,
   * or the tracked arm stays unusable for that long. Confidence only breaks a tie when neither arm moves.
   */
  private selectCurlArm(pose: any, now: number): (SideSelection & { angle: number }) | null {
    const c = this.cfg.curl
    const read = (side: Side) => {
      const sel = this.selectSideOf(pose, side, ['shoulder', 'elbow', 'wrist'])
      if (!sel) return null
      const a = angle(sel.points.shoulder, sel.points.elbow, sel.points.wrist)
      return a === null ? null : { ...sel, angle: a }
    }
    const left = read('left')
    const right = read('right')
    for (const s of [left, right]) {
      if (!s) continue
      const h = this.armHistory[s.side]
      h.push({ t: now, a: s.angle })
      while (h.length && h[0].t < now - ARM_HISTORY_MS) h.shift()
    }
    const motion = (side: Side) => {
      const window = this.armHistory[side].filter((s) => s.t >= now - c.motionWindowMs).map((s) => s.a)
      return window.length > 1 ? Math.max(...window) - Math.min(...window) : 0
    }

    if (this.side === null) {
      // No motion history yet (it is cleared whenever the side is), so start on the clearer arm;
      // the motion test below moves tracking to the working arm within a fraction of a rep.
      const first = left && right ? (right.avgScore > left.avgScore ? right : left) : left ?? right
      if (first) {
        this.side = first.side
        this.challengerFrames = 0
      }
      return first
    }

    const current = this.side === 'left' ? left : right
    const other = this.side === 'left' ? right : left
    const otherIsActive =
      other !== null && (current === null || motion(other.side) > motion(current.side) + c.activeArmMargin)

    if (!otherIsActive) {
      this.challengerFrames = 0
      return current
    }
    this.challengerFrames += 1
    if (this.challengerFrames < SIDE_SWITCH_FRAMES) return current

    this.side = other!.side
    this.challengerFrames = 0
    this.resetRepState()
    // Alternating curls: the new arm started its rep before tracking moved to it. If its history shows it
    // straight and not yet curled since, arm the rep from that moment so the rep is not lost.
    const h = this.armHistory[other!.side]
    let lastStraight = -1
    h.forEach((s, i) => {
      if (s.a > c.extendedAbove) lastStraight = i
    })
    if (lastStraight >= 0 && h.slice(lastStraight + 1).every((s) => s.a >= c.curledBelow)) {
      this.armed = true
      this.armTime = h[lastStraight].t
      this.anchor = 'arm'
    }
    return other
  }

  /** One side's landmarks with their mean confidence, or null if any is missing. */
  private selectSideOf(pose: any, side: Side, parts: string[], minScore?: number): SideSelection | null {
    const points: Record<string, Point> = {}
    let total = 0
    for (const part of parts) {
      const p = keypoint(pose, `${side}_${part}`, minScore)
      if (!p) return null
      points[part] = p
      total += p.score
    }
    return { side, points, avgScore: total / parts.length }
  }

  private squat(pose: any, now: number): CoachingResult {
    const sel = this.selectSide(pose, ['shoulder', 'hip', 'knee'])
    const notVisible = MESSAGES.squat.notVisible
    if (!sel) return this.invalid(notVisible)
    const { shoulder, hip, knee } = sel.points
    const c = this.cfg.squat

    // Angle of upper leg relative to vertical line from knee down. The reference is as long as the thigh,
    // so only the thigh itself (checked against the torso) can make this angle degenerate.
    const thigh = distance(hip, knee)
    const torso = distance(shoulder, hip)
    if (thigh < MIN_SEGMENT_RATIO * torso || torso < MIN_SEGMENT_RATIO * thigh) return this.invalid(notVisible)
    const a = angle(hip, knee, { x: knee.x, y: knee.y + thigh, score: 1, name: 'reference' })
    if (a === null) return this.invalid(notVisible)

    // Back position. MoveNet has no spine landmarks, so the back is judged by the hip-to-shoulder line:
    // its lean from vertical and, when the ankle is visible, its lean compared with the shin.
    const faults: Fault[] = []
    const lean = leanFromVertical(hip, shoulder)
    if (lean > c.leanReject) {
      faults.push({ message: 'Chest up: your torso is tipping toward the floor.', penalty: 40, reject: true })
    } else if (lean > c.leanWarn) {
      faults.push({
        message: 'Keep your chest up: you are leaning too far forward.',
        penalty: Math.min(30, 10 + (lean - c.leanWarn)),
      })
    }
    const ankle = keypoint(pose, `${sel.side}_ankle`)
    if (ankle && lean <= c.leanReject && distance(knee, ankle) >= MIN_SEGMENT_RATIO * thigh) {
      const shin = leanFromVertical(ankle, knee)
      if (lean - shin > c.torsoShinGap) {
        faults.push({
          message: 'Keep your back more upright: your torso should stay roughly parallel to your shins.',
          penalty: 15,
        })
      }
    }

    return this.evaluate('squat', a, faults, sel.avgScore, now)
  }

  /**
   * Push-ups are tracked from either camera position. Side view (camera beside the body) measures the elbow
   * angle and the plank line. Front view (camera on the floor ahead of the head, how most people place a
   * laptop) cannot see the elbow bend or the plank, so it measures how far the shoulders drop toward the
   * planted hands instead. The view changes only after SIDE_SWITCH_FRAMES frames agree, and a change
   * discards the rep in progress.
   */
  private pushup(pose: any, now: number): CoachingResult {
    const c = this.cfg.pushup
    const kp = (name: string) => keypoint(pose, name, c.minKeypointScore)

    // Front view: both shoulders visible and far apart compared with the upper arms. Side-on, the
    // shoulders overlap.
    let raw: PushupView = 'side'
    const ls = kp('left_shoulder')
    const rs = kp('right_shoulder')
    if (ls && rs) {
      const upperArms = (['left', 'right'] as Side[])
        .map((s) => {
          const sh = kp(`${s}_shoulder`)
          const el = kp(`${s}_elbow`)
          return sh && el ? distance(sh, el) : null
        })
        .filter((d): d is number => d !== null && d > 0)
      if (upperArms.length) {
        const upperArm = upperArms.reduce((a, b) => a + b, 0) / upperArms.length
        if (Math.abs(ls.x - rs.x) > c.frontShoulderRatio * upperArm) raw = 'front'
      }
    }
    if (this.pushupView === null) this.pushupView = raw
    else if (raw !== this.pushupView) {
      this.viewChallengerFrames += 1
      if (this.viewChallengerFrames < SIDE_SWITCH_FRAMES) {
        // Mid-turn the pose fits neither view's measurements: a frame like this must not move the rep.
        return this.invalid(MESSAGES.pushup.notVisible)
      }
      this.pushupView = raw
      this.viewChallengerFrames = 0
      this.resetRepState()
      this.resetPushupView()
    } else this.viewChallengerFrames = 0

    return this.pushupView === 'front' ? this.pushupFront(pose, now, kp) : this.pushupSide(pose, now, kp)
  }

  private pushupSide(pose: any, now: number, kp: (name: string) => Point | null): CoachingResult {
    const c = this.cfg.pushup
    const notVisible = MESSAGES.pushup.notVisible
    // The arm is taken from one side, as one limb. Side-on, the two sides of the body line up in the image,
    // so the hip and foot come from the same side when visible and from the other side otherwise.
    const sel = this.selectSide(pose, ['shoulder', 'elbow', 'wrist'], c.minKeypointScore)
    if (!sel) return this.invalid(notVisible)
    const { shoulder, elbow, wrist } = sel.points
    const other: Side = sel.side === 'left' ? 'right' : 'left'
    const pick = (part: string) => kp(`${sel.side}_${part}`) ?? kp(`${other}_${part}`)
    const hip = pick('hip')
    if (!hip) return this.invalid(notVisible)
    // Feet are often out of frame: the knee carries the body line just as well.
    const foot = pick('ankle') ?? pick('knee')
    const end = foot ?? hip
    const upperArm = distance(shoulder, elbow)
    if (distance(shoulder, end) < MIN_SEGMENT_RATIO * upperArm) return this.invalid(notVisible)

    // Not a push-up position at all (standing, kneeling upright): arm bends here must never count.
    const tilt = deg(Math.atan2(Math.abs(end.y - shoulder.y), Math.abs(end.x - shoulder.x)))
    if (tilt > c.maxBodyTilt) {
      return this.invalid('Get into a plank: your body should be roughly horizontal, side-on to the camera.')
    }
    if (wrist.y < shoulder.y) return this.invalid('Place your hands on the floor, below your shoulders.')

    const elbowAngle = angle(shoulder, elbow, wrist)
    if (elbowAngle === null) return this.invalid(notVisible)

    // Plank alignment, checked on every frame of the rep (a fault must persist for rep.faultFrames frames
    // to void it, so hip jitter cannot). Image y grows downward, so a hip below the shoulder-foot line is
    // sagging and one above it is piking. Without a knee or ankle in view the plank cannot be judged.
    const faults: Fault[] = []
    const alignment = foot ? angle(shoulder, hip, foot) : null
    if (alignment !== null) {
      if (alignment < c.plankWarnBelow) {
        // tilt <= maxBodyTilt keeps the line's dx well away from 0.
        const lineY = shoulder.y + ((foot!.y - shoulder.y) * (hip.x - shoulder.x)) / (foot!.x - shoulder.x)
        const message =
          hip.y > lineY
            ? 'Hips are sagging: brace your core and keep a straight line from shoulders to ankles.'
            : 'Hips are too high: lower them into a straight plank.'
        faults.push(
          alignment < c.plankRejectBelow
            ? { message, penalty: 35, reject: true }
            : { message, penalty: Math.min(25, 10 + (c.plankWarnBelow - alignment)) },
        )
      }
    }

    return this.evaluate('pushup', elbowAngle, faults, sel.avgScore, now)
  }

  /**
   * Front view. With the hands planted, the shoulders' height above them follows the elbow angle:
   * for an arm of two equal segments, height = lockout height x sin(elbow / 2). The lockout height is the
   * user's own, learned from the highest sustained position, so camera distance and tilt cancel out.
   * The estimated elbow angle then runs through the same rep logic as the side view.
   */
  private pushupFront(pose: any, now: number, kp: (name: string) => Point | null): CoachingResult {
    const c = this.cfg.pushup
    const ls = kp('left_shoulder')
    const rs = kp('right_shoulder')
    const lw = kp('left_wrist')
    const rw = kp('right_wrist')
    if (!ls || !rs || !lw || !rw) return this.invalid('Keep both shoulders and both hands in view.')
    const width = distance(ls, rs)
    if (width < 1) return this.invalid('Keep both shoulders and both hands in view.')
    const shoulders = { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 }
    const hands = { x: (lw.x + rw.x) / 2, y: (lw.y + rw.y) / 2 }

    // Upright: from the front, a plank's hips are hidden behind the shoulders or appear level with or above
    // them (they are further away); a standing user's hips are well below the shoulders.
    const hips = [kp('left_hip'), kp('right_hip')].filter((p): p is Point => p !== null)
    if (hips.length) {
      const hipY = hips.reduce((sum, p) => sum + p.y, 0) / hips.length
      if (hipY - shoulders.y > c.frontStandingHipDrop * width) {
        return this.invalid('Get into a plank: hands on the floor, with the camera in front of you or beside you.')
      }
    }

    if (hands.y <= shoulders.y) return this.invalid('Place your hands on the floor, below your shoulders.')

    // In a push-up the shoulders move and the hands stay put; in a standing arm bend it is the other way round.
    // So depth is measured from where the hands were planted at lockout, never from where they are now:
    // moving the hands alone cannot look like a rep, and hands that leave their spot void the frame.
    const anchor = this.handAnchor ?? hands
    this.handAnchor = anchor
    const drift = Math.hypot(hands.x - anchor.x, hands.y - anchor.y) / width
    if (drift > c.frontHandDrift) return this.invalid('Keep your hands planted on the floor.')
    const height = anchor.y - shoulders.y
    if (height <= 0) return this.invalid('Place your hands on the floor, below your shoulders.')

    this.frontRecent.push(height)
    if (this.frontRecent.length > CONFIRM_FRAMES) this.frontRecent.shift()
    if (this.frontRecent.length === CONFIRM_FRAMES) {
      this.frontHeights.push({ t: now, d: Math.min(...this.frontRecent) })
    }
    while (this.frontHeights.length && this.frontHeights[0].t < now - c.frontCalibrationMs) this.frontHeights.shift()
    const lockout = Math.max(height, ...this.frontHeights.map((h) => h.d))
    const estimate = 2 * deg(Math.asin(Math.min(1, height / lockout)))
    // At lockout the hands may settle or be re-placed: follow them there, and only there.
    if (estimate > c.lockoutAbove) {
      this.handAnchor = { x: anchor.x + 0.2 * (hands.x - anchor.x), y: anchor.y + 0.2 * (hands.y - anchor.y) }
    }

    const confidence = (ls.score + rs.score + lw.score + rw.score) / 4
    return this.evaluate(
      'pushup',
      estimate,
      [],
      confidence,
      now,
      'Good push-up. Turn side-on to the camera to have your plank line checked too.',
    )
  }

  private curl(pose: any, now: number): CoachingResult {
    const sel = this.selectCurlArm(pose, now)
    if (!sel) return this.invalid(MESSAGES.curl.notVisible)
    const { shoulder, elbow } = sel.points
    const a = sel.angle
    const c = this.cfg.curl

    const faults: Fault[] = []
    const upperArm = distance(shoulder, elbow)
    const hip = keypoint(pose, `${sel.side}_hip`)
    const torsoUsable = hip !== null && distance(shoulder, hip) >= MIN_SEGMENT_RATIO * upperArm

    // Upper arm against the torso (or against vertical without a hip): the elbow should stay by the side.
    let drift = deg(Math.atan2(Math.abs(elbow.x - shoulder.x), elbow.y - shoulder.y))
    if (torsoUsable) {
      const torsoAngle = angle(elbow, shoulder, hip!)
      if (torsoAngle !== null) drift = torsoAngle
    }
    if (drift > c.elbowDriftReject) {
      faults.push({ message: 'Keep your elbow pinned to your side: that rep used your shoulder.', penalty: 35, reject: true })
    } else if (drift > c.elbowDriftWarn) {
      faults.push({ message: 'Keep your upper arm stationary instead of swinging forward.', penalty: 20 })
    }

    // Torso swing: lean is compared with the user's own resting posture, learned while the arm is straight.
    if (torsoUsable) {
      const lean = deg(Math.atan2(shoulder.x - hip!.x, hip!.y - shoulder.y))
      if (this.torsoBaseline === null) this.torsoBaseline = lean
      const swing = Math.abs(lean - this.torsoBaseline)
      if (swing > c.swingReject) {
        faults.push({ message: 'Stop swinging: keep your torso still and let your biceps lift.', penalty: 35, reject: true })
      } else if (swing > c.swingWarn) {
        faults.push({ message: 'Keep your torso still: avoid rocking to lift the weight.', penalty: 15 })
      } else if (Math.abs(lean) > c.uprightWarn) {
        faults.push({ message: 'Stand tall: avoid leaning while you curl.', penalty: 10 })
      }
      if (a > c.extendedAbove) this.torsoBaseline += 0.05 * (lean - this.torsoBaseline)
    }

    return this.evaluate('curl', a, faults, sel.avgScore, now)
  }
}
