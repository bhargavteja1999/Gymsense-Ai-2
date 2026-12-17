import { useEffect, useRef, useState } from 'react'
import videoSrc from '../assets/video/hero-workouts-540p.mp4'
import posterSrc from '../assets/video/hero-workouts-poster.jpg'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function matchesReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches
}

/** True when the browser asks to save data or the connection is very slow: show the poster only. */
function prefersReducedData() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !!connection && (connection.saveData === true || /(^|-)2g$/.test(connection.effectiveType ?? ''))
}

/** Tracks whether the live workout workspace occupies the middle of the viewport. */
function useWorkoutInView() {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const target = document.getElementById('workout')
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: '-30% 0px -30% 0px',
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  return inView
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden')
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

interface AmbientBackgroundProps {
  /** True while a camera or demo session runs: the video pauses and fades out so tracking gets the GPU. */
  suspended: boolean
}

/**
 * Decorative, full-viewport background: a lightly softened stock montage of a man doing
 * squats, push-ups and bicep curls in a gym, blurred under a dark veil. It never uses the webcam. The poster image
 * is the fallback for reduced motion, reduced data, autoplay refusal and load errors.
 */
export function AmbientBackground({ suspended }: AmbientBackgroundProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [reducedMotion, setReducedMotion] = useState(matchesReducedMotion)
  /** The video element is mounted only once the page is idle, so it never competes with first paint. */
  const [loadVideo, setLoadVideo] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const workoutInView = useWorkoutInView()
  const pageVisible = usePageVisible()

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(REDUCED_MOTION)
    const onChange = () => setReducedMotion(query.matches)
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    if (prefersReducedData()) return
    const idle = window.requestIdleCallback
    if (typeof idle === 'function') {
      const id = idle(() => setLoadVideo(true), { timeout: 1500 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(() => setLoadVideo(true), 600)
    return () => window.clearTimeout(id)
  }, [])

  const hidden = suspended || workoutInView
  const showVideo = loadVideo && !failed && !reducedMotion
  const shouldPlay = showVideo && !hidden && pageVisible

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (shouldPlay) {
      video.muted = true // set as a property too: autoplay policies check it, and React may not reflect the attribute
      video.play()?.catch(() => setPlaying(false)) // autoplay refused (e.g. power saving): the poster stays
    } else {
      video.pause()
    }
  }, [shouldPlay, showVideo])

  return (
    <div className={`ambient ${hidden ? 'is-hidden' : ''}`} aria-hidden="true">
      <div className="ambient-media" style={{ backgroundImage: `url(${posterSrc})` }}>
        {showVideo && (
          <video
            ref={videoRef}
            className={`ambient-video ${playing ? 'is-playing' : ''}`}
            src={videoSrc}
            poster={posterSrc}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            disablePictureInPicture
            tabIndex={-1}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <div className="ambient-veil" />
    </div>
  )
}
