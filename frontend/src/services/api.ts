import type { Exercise } from '../types'
import { getDeviceToken } from './identity'

/**
 * Empty by default: requests go to the page's own origin. The Vite dev and preview servers proxy /api
 * to the backend (vite.config.ts) and Nginx does in Docker, so the browser never needs CORS and the app
 * works the same from localhost, 127.0.0.1 or another device on the network. Set VITE_API_BASE only to
 * call a backend somewhere else directly.
 */
const API_BASE = import.meta.env.VITE_API_BASE ?? ''

export interface FormIssue {
  issue: string
  count: number
}

export interface WorkoutSessionItem {
  id: number
  exercise: Exercise
  reps: number
  average_score: number | null
  feedback: string | null
  /** Session details; null for sessions saved before they were recorded. */
  duration_seconds?: number | null
  reps_not_counted?: number | null
  form_issues?: FormIssue[] | null
  /** ISO 8601, UTC. */
  started_at: string
}

export interface WorkoutPayload {
  exercise: Exercise
  reps: number
  average_score: number | null
  feedback: string
  duration_seconds: number | null
  reps_not_counted: number
  form_issues: FormIssue[]
}

/**
 * Why a request failed. unreachable: no response at all (backend not running, wrong address).
 * rejected: the backend answered with an error status.
 */
export class ApiError extends Error {
  constructor(
    readonly kind: 'unreachable' | 'rejected',
    readonly status: number | null,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Every workout request carries this device's token; the server only ever returns its own sessions. */
function deviceHeaders(extra: Record<string, string> = {}) {
  return { 'X-GymSense-Device': getDeviceToken(), ...extra }
}

async function request(path: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, init)
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err
    throw new ApiError('unreachable', null, `Could not reach the GymSense backend: ${(err as Error)?.message ?? err}`)
  }
  // The dev proxy answers 502/503/504 itself when the backend behind it is not running.
  if ([502, 503, 504].includes(response.status)) {
    throw new ApiError('unreachable', response.status, `The GymSense backend is not responding (${response.status}).`)
  }
  if (!response.ok) {
    throw new ApiError('rejected', response.status, `The GymSense backend refused the request (${response.status}).`)
  }
  return response
}

export async function saveWorkout(payload: WorkoutPayload): Promise<WorkoutSessionItem> {
  const response = await request('/api/v1/workouts', {
    method: 'POST',
    headers: deviceHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  })
  return response.json()
}

/** This device's saved sessions, newest first. */
export async function getWorkouts(signal?: AbortSignal): Promise<WorkoutSessionItem[]> {
  const response = await request('/api/v1/workouts', { headers: deviceHeaders(), signal })
  return response.json()
}
