/**
 * This browser's private device token. Saved sessions belong to it, so each person's
 * history stays in their own browser and no one else can read it.
 *
 * The token is a random secret kept in localStorage. Clearing site data starts a new,
 * empty history on this device.
 */
const STORAGE_KEY = 'gymsense.deviceToken'
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/

let memoryToken: string | null = null

function generateToken(): string {
  // getRandomValues also works on plain http (e.g. a phone on the LAN), unlike randomUUID.
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  let binary = ''
  bytes.forEach((b) => (binary += String.fromCharCode(b)))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function getDeviceToken(): string {
  if (memoryToken) return memoryToken
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && TOKEN_RE.test(stored)) return (memoryToken = stored)
    const token = generateToken()
    localStorage.setItem(STORAGE_KEY, token)
    return (memoryToken = token)
  } catch {
    // Storage blocked (private mode, strict settings): history lasts for this tab only.
    return (memoryToken = generateToken())
  }
}
