/** Why a camera session could not start, in terms a user can act on. */
export type CameraErrorKind = 'denied' | 'not-found' | 'in-use' | 'unsupported' | 'disconnected' | 'model' | 'unknown'

export interface CameraErrorInfo {
  kind: CameraErrorKind
  title: string
  message: string
}

const MESSAGES: Record<CameraErrorKind, Omit<CameraErrorInfo, 'kind'>> = {
  denied: {
    title: 'Camera access was blocked',
    message: 'Allow camera access for this site in your browser settings, then try again. Demo mode works without a camera.',
  },
  'not-found': {
    title: 'No camera found',
    message: 'Connect a webcam and try again, or use demo mode to see how tracking works.',
  },
  'in-use': {
    title: 'Camera is busy',
    message: 'Another app or tab may be using your camera. Close it and try again.',
  },
  unsupported: {
    title: 'Camera not available here',
    message: 'This browser or page cannot access a camera. Use a recent browser over HTTPS or localhost.',
  },
  disconnected: {
    title: 'Camera disconnected',
    message: 'The camera stopped sending video. Reconnect it and try again.',
  },
  model: {
    title: 'Pose model failed to load',
    message: 'MoveNet could not be initialised. Check your connection and try again.',
  },
  unknown: {
    title: 'Camera could not start',
    message: 'Something went wrong while starting the camera. Try again, or use demo mode.',
  },
}

/** Maps a getUserMedia / video playback error to a user-facing explanation. */
export function describeCameraError(error: unknown): CameraErrorInfo {
  const name = error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : ''
  let kind: CameraErrorKind = 'unknown'
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') kind = 'denied'
  else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') kind = 'not-found'
  else if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') kind = 'in-use'
  else if (name === 'NotSupportedError' || name === 'TypeError') kind = 'unsupported'
  return { kind, ...MESSAGES[kind] }
}

export function cameraError(kind: CameraErrorKind): CameraErrorInfo {
  return { kind, ...MESSAGES[kind] }
}

/** True when this browser exposes getUserMedia (it is absent on insecure origins). */
export function canUseCamera(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'
}
