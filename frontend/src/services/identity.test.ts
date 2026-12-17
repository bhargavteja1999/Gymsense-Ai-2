import { describe, it, expect, beforeEach, vi } from 'vitest'

describe('getDeviceToken', () => {
  beforeEach(() => {
    vi.resetModules()
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
  })

  it('creates one unguessable token and reuses it', async () => {
    const { getDeviceToken } = await import('./identity')
    const token = getDeviceToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(getDeviceToken()).toBe(token)
    expect(localStorage.getItem('gymsense.deviceToken')).toBe(token)
  })

  it('gives different browsers different tokens', async () => {
    const a = (await import('./identity')).getDeviceToken()
    vi.resetModules()
    localStorage.setItem('gymsense.deviceToken', '')
    const b = (await import('./identity')).getDeviceToken()
    expect(a).not.toBe(b)
  })
})
