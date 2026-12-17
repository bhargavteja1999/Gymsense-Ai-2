import { describe, it, expect, vi, afterEach } from 'vitest'
import { ApiError, getWorkouts, saveWorkout, type WorkoutPayload } from './api'

const payload: WorkoutPayload = {
  exercise: 'pushup',
  reps: 12,
  average_score: 84,
  feedback: 'Most frequent issue: Hips are sagging (2x).',
  duration_seconds: 95,
  reps_not_counted: 3,
  form_issues: [{ issue: 'Hips are sagging', count: 2 }],
}

function mockFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl)
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('workout API client', () => {
  it('saves the whole session to its own origin, with the device token', async () => {
    const fetchMock = mockFetch(async () => new Response(JSON.stringify({ id: 1, ...payload }), { status: 201 }))
    await saveWorkout(payload)
    const [url, init] = fetchMock.mock.calls[0]
    // Same-origin: the dev proxy or Nginx forwards it, so no CORS and any host name works.
    expect(url).toBe('/api/v1/workouts')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['X-GymSense-Device']).toMatch(/^[A-Za-z0-9_-]{32,}$/)
    expect(JSON.parse(init.body as string)).toEqual(payload)
  })

  it('reports an unreachable backend when there is no response at all', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(saveWorkout(payload)).rejects.toMatchObject({ name: 'ApiError', kind: 'unreachable' })
  })

  it('treats the dev proxy\'s 502/503/504 as an unreachable backend', async () => {
    for (const status of [502, 503, 504]) {
      mockFetch(async () => new Response('', { status }))
      await expect(saveWorkout(payload)).rejects.toMatchObject({ kind: 'unreachable', status })
    }
  })

  it('reports a refused request separately', async () => {
    mockFetch(async () => new Response('{}', { status: 422 }))
    const err = await saveWorkout(payload).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ kind: 'rejected', status: 422 })
  })

  it('reads history with the same device token', async () => {
    const fetchMock = mockFetch(async () => new Response('[]', { status: 200 }))
    await getWorkouts()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/workouts')
    expect((init.headers as Record<string, string>)['X-GymSense-Device']).toBeTruthy()
  })
})
