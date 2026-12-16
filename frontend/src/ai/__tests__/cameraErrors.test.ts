import { describe, expect, it } from 'vitest'
import { cameraError, describeCameraError } from '../cameraErrors'

function domError(name: string) {
  return Object.assign(new Error(name), { name })
}

describe('describeCameraError', () => {
  it('treats a blocked permission as denied', () => {
    expect(describeCameraError(domError('NotAllowedError')).kind).toBe('denied')
    expect(describeCameraError(domError('SecurityError')).kind).toBe('denied')
  })

  it('reports a missing camera', () => {
    expect(describeCameraError(domError('NotFoundError')).kind).toBe('not-found')
    expect(describeCameraError(domError('OverconstrainedError')).kind).toBe('not-found')
  })

  it('reports a camera held by another app', () => {
    expect(describeCameraError(domError('NotReadableError')).kind).toBe('in-use')
  })

  it('falls back to unknown for anything else', () => {
    expect(describeCameraError(new Error('boom')).kind).toBe('unknown')
    expect(describeCameraError(undefined).kind).toBe('unknown')
    expect(describeCameraError('nope').kind).toBe('unknown')
  })

  it('always gives a title and a message', () => {
    const info = cameraError('model')
    expect(info.title.length).toBeGreaterThan(0)
    expect(info.message.length).toBeGreaterThan(0)
  })
})
