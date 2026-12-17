import { describe, expect, it } from 'vitest'
import { parseRoute, workoutPath } from './router'

describe('parseRoute', () => {
  it('maps each exercise path to its workout page', () => {
    expect(parseRoute('/workout/squat')).toEqual({ name: 'workout', exercise: 'squat', demo: false })
    expect(parseRoute('/workout/pushup/')).toEqual({ name: 'workout', exercise: 'pushup', demo: false })
    expect(parseRoute('/workout/curl', '?mode=demo')).toEqual({ name: 'workout', exercise: 'curl', demo: true })
  })

  it('falls back to home for anything else', () => {
    expect(parseRoute('/')).toEqual({ name: 'home' })
    expect(parseRoute('/workout/deadlift')).toEqual({ name: 'home' })
    expect(parseRoute('/workout')).toEqual({ name: 'home' })
  })

  it('builds paths that parse back to the same page', () => {
    expect(parseRoute(workoutPath('pushup'))).toEqual({ name: 'workout', exercise: 'pushup', demo: false })
  })
})
