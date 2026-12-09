// Progress store: plain object persisted to localStorage, exposed to React via useSyncExternalStore.
import { useSyncExternalStore } from 'react'
import { WEEKS, type Day, type Week } from './content'

export interface AnswerState {
  value: string
  correct: boolean
  attempts: number
}

export interface TicketState {
  assignedAt?: number
  pausedMs: number
  pausedAt?: number
  answers: Record<string, AnswerState>
  hints: Record<string, number>
  lab?: { pass: boolean; at: number; details: { ok: boolean; msg: string }[] }
  resolved?: {
    at: number
    classification?: string
    severity?: string
    escalate?: boolean
    notes: string
    score: number
    max: number
    elapsedMs: number
    slaMet: boolean
    breakdown: { label: string; got: number; max: number }[]
  }
}

export interface QuizAttempt {
  at: number
  pct: number
  passed: boolean
}

export interface ExamAttempt {
  startedAt: number
  submittedAt?: number
  answers: Record<string, string>
  score?: number
  pct?: number
  passed?: boolean
  results?: Record<string, boolean>
}

export interface Progress {
  version: 1
  profile?: { name: string; sprite: string; pace: 'paced' | 'self'; startedAt: number }
  xp: number
  rank: string
  lessons: Record<string, number>
  talked: Record<string, number>
  tickets: Record<string, TicketState>
  quizzes: Record<string, QuizAttempt[]>
  exams: Record<string, ExamAttempt[]>
  promotions: { rank: string; at: number }[]
}

const KEY = 'night-shift-soc:v1'
const fresh = (): Progress => ({
  version: 1,
  xp: 0,
  rank: 'SOC Trainee',
  lessons: {},
  talked: {},
  tickets: {},
  quizzes: {},
  exams: {},
  promotions: [],
})

let state: Progress = load()
const listeners = new Set<() => void>()

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...fresh(), ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return fresh()
}

export function getState() {
  return state
}

export function update(fn: (draft: Progress) => void) {
  const draft = structuredClone(state)
  fn(draft)
  state = draft
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((l) => l())
}

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useProgress() {
  return useSyncExternalStore(subscribe, getState)
}

export function resetProgress() {
  state = fresh()
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((l) => l())
}

export function exportProgress() {
  return JSON.stringify(state, null, 2)
}

export function importProgress(json: string) {
  const p = JSON.parse(json)
  if (p.version !== 1) throw new Error('Not a Night Shift SOC save file')
  state = { ...fresh(), ...p }
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((l) => l())
}

export function ticketState(p: Progress, id: string): TicketState {
  return p.tickets[id] ?? { pausedMs: 0, answers: {}, hints: {} }
}

// ---------------------------------------------------------------- derived progress

export const quizPassed = (p: Progress, dayId: string) => (p.quizzes[dayId] ?? []).some((a) => a.passed)
export const bestQuiz = (p: Progress, dayId: string) => Math.max(0, ...(p.quizzes[dayId] ?? []).map((a) => a.pct))

export function dayComplete(p: Progress, day: Day) {
  return !!p.lessons[day.id] && day.tickets.every((t) => p.tickets[t.id]?.resolved) && quizPassed(p, day.id)
}

const DAY_MS = 24 * 3600e3
/** Calendar days since the player clocked in (paced mode unlocks one day per calendar day). */
export function calendarDay(p: Progress, now = Date.now()) {
  if (!p.profile) return 0
  const start = new Date(p.profile.startedAt)
  start.setHours(0, 0, 0, 0)
  return Math.floor((now - start.getTime()) / DAY_MS)
}

export type Lock = { locked: false } | { locked: true; reason: string; until?: number }

export function dayLock(p: Progress, week: Week, idx: number, now = Date.now()): Lock {
  if (idx === 0) return { locked: false }
  const prev = week.days[idx - 1]
  if (!dayComplete(p, prev)) return { locked: true, reason: `Finish Day ${prev.day} (lesson, all tickets, quiz) first.` }
  if (p.profile?.pace === 'paced' && calendarDay(p, now) < idx) {
    const start = new Date(p.profile.startedAt)
    start.setHours(0, 0, 0, 0)
    const until = start.getTime() + idx * DAY_MS
    return { locked: true, reason: 'Paced mode: next day unlocks tomorrow.', until }
  }
  return { locked: false }
}

export const EXAM_COOLDOWN_MS = 12 * 3600e3

export function examLock(p: Progress, week: Week, now = Date.now()): Lock {
  const lastIdx = week.days.length - 1
  if (!week.days.every((d) => dayComplete(p, d))) return { locked: true, reason: 'Complete every day of the week first.' }
  if (p.profile?.pace === 'paced' && calendarDay(p, now) < lastIdx + 1) {
    const start = new Date(p.profile!.startedAt)
    start.setHours(0, 0, 0, 0)
    return { locked: true, reason: 'Paced mode: the solo shift opens tomorrow.', until: start.getTime() + (lastIdx + 1) * DAY_MS }
  }
  const attempts = p.exams[week.exam.id] ?? []
  if (attempts.some((a) => a.passed)) return { locked: false }
  const last = attempts.filter((a) => a.submittedAt).at(-1)
  if (last && now - last.submittedAt! < EXAM_COOLDOWN_MS) {
    return { locked: true, reason: 'Cool-down after a failed attempt.', until: last.submittedAt! + EXAM_COOLDOWN_MS }
  }
  return { locked: false }
}

export function currentDayIndex(p: Progress, week: Week) {
  for (let i = 0; i < week.days.length; i++) if (!dayComplete(p, week.days[i])) return i
  return week.days.length
}

export function elapsedMs(t: TicketState, now = Date.now()) {
  if (!t.assignedAt) return 0
  const end = t.resolved ? t.resolved.at : now
  const pausedNow = t.pausedAt && !t.resolved ? now - t.pausedAt : 0
  return Math.max(0, end - t.assignedAt - t.pausedMs - pausedNow)
}

export const RANKS = ['SOC Trainee', 'SOC Analyst I', 'SOC Analyst II', 'Incident Responder']

export function activeWeek(p: Progress): Week {
  for (const w of WEEKS) if (!(p.exams[w.exam.id] ?? []).some((a) => a.passed)) return w
  return WEEKS[WEEKS.length - 1]
}
