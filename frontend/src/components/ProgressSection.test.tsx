import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProgressSection, formatDuration } from './ProgressSection'
import type { WorkoutSessionItem } from '../services/api'

const session = (over: Partial<WorkoutSessionItem>): WorkoutSessionItem => ({
  id: 1,
  exercise: 'pushup',
  reps: 12,
  average_score: 84,
  feedback: 'Most frequent issue: Hips are sagging (2x).',
  duration_seconds: 95,
  reps_not_counted: 3,
  form_issues: [{ issue: 'Hips are sagging', count: 2 }],
  started_at: '2026-12-17T12:00:00Z',
  ...over,
})
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('history section', () => {
  it('shows every recorded number for a saved session', () => {
    const html = renderToStaticMarkup(<ProgressSection history={[session({})]} />)
    const row = text(html.slice(html.indexOf('<tbody>')))
    expect(row).toContain('Push-up')
    expect(row).toMatch(/\b12\b/) // reps
    expect(row).toMatch(/\b3\b/) // not counted
    expect(row).toMatch(/\b84\b/) // form score
    expect(row).toContain('1:35') // duration
    expect(html).toContain('aria-expanded="false"')
    for (const heading of ['Reps', 'Not counted', 'Form score', 'Duration']) expect(html).toContain(`>${heading}<`)
  })

  it('shows a dash, not zero, for details an older session never recorded', () => {
    const html = renderToStaticMarkup(
      <ProgressSection
        history={[session({ duration_seconds: null, reps_not_counted: undefined, form_issues: null })]}
      />,
    )
    const row = text(html.slice(html.indexOf('<tbody>')))
    expect(row.match(/—/g)?.length).toBe(2)
  })

  it('offers all sessions when there are more than the recent few', () => {
    const many = Array.from({ length: 11 }, (_, i) =>
      session({ id: i + 1, started_at: new Date(Date.UTC(2026, 11, i + 1)).toISOString() }),
    )
    const html = renderToStaticMarkup(<ProgressSection history={many} />)
    expect(html).toContain('Show all 11 sessions')
    expect(text(html)).toContain('8 of 11')
  })

  it('explains an unavailable backend', () => {
    const html = renderToStaticMarkup(<ProgressSection history={[]} unavailable />)
    expect(html).toContain('Workout history is unavailable')
  })

  it('formats durations', () => {
    expect(formatDuration(95)).toBe('1:35')
    expect(formatDuration(5)).toBe('0:05')
    expect(formatDuration(null)).toBe('—')
    expect(formatDuration(undefined)).toBe('—')
  })
})
