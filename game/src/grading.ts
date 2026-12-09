import { answerHash } from '../../content/lib/answers.mjs'
import HASHES from './generated/answers.json'
import type { Question, Resolve, Ticket } from './content'
import type { TicketState } from './store'

const hashes = HASHES as Record<string, string>

/** Check a free-text or multiple-choice answer. */
export async function checkAnswer(q: Question, value: string): Promise<boolean> {
  if (q.options) return Number(value) === q.answer
  const key = q.answer as string
  const expected = hashes[key]
  if (!expected) {
    console.warn('No answer hash for', key)
    return false
  }
  return (await answerHash(key, value, q.mode ?? 'text')) === expected
}

/** Points for one question given attempts and hints used. */
export function questionScore(q: Question, a: { correct: boolean; attempts: number } | undefined, hints: number) {
  const max = q.points ?? 10
  if (!a?.correct) return 0
  const attemptFactor = Math.max(0.5, 1 - 0.1 * (a.attempts - 1))
  const hintFactor = Math.max(0.4, 1 - 0.15 * hints)
  return Math.round(max * attemptFactor * hintFactor)
}

/** Each notesMustMention entry may list alternatives separated by "|". */
export function mentionResults(notes: string, must: string[]) {
  const n = notes.toLowerCase()
  return must.map((m) => ({ term: m.split('|')[0], ok: m.split('|').some((alt) => n.includes(alt.toLowerCase())) }))
}

export const RESOLVE_POINTS = { classification: 15, severity: 5, escalate: 5, notes: 15, handover: 40 }

export function ticketMax(t: Ticket) {
  let m = 0
  for (const q of t.questions ?? []) m += q.points ?? 10
  if (t.labCheck) m += t.labCheck.points
  if (t.resolve) {
    if (t.resolve.kind === 'note') m += RESOLVE_POINTS.handover
    else m += RESOLVE_POINTS.classification + RESOLVE_POINTS.severity + RESOLVE_POINTS.escalate + RESOLVE_POINTS.notes
  }
  return m
}

export interface ResolveInput {
  classification?: string
  severity?: string
  escalate?: boolean
  notes: string
}

export function scoreTicket(t: Ticket, st: TicketState, input: ResolveInput, slaMet: boolean) {
  const breakdown: { label: string; got: number; max: number }[] = []
  let qGot = 0
  let qMax = 0
  for (const q of t.questions ?? []) {
    qMax += q.points ?? 10
    qGot += questionScore(q, st.answers[q.id], st.hints[q.id] ?? 0)
  }
  if (qMax) breakdown.push({ label: 'Investigation questions', got: qGot, max: qMax })
  if (t.labCheck) breakdown.push({ label: 'Lab check (real Splunk)', got: st.lab?.pass ? t.labCheck.points : 0, max: t.labCheck.points })
  const r = t.resolve
  if (r) {
    if (r.kind === 'note') {
      const m = mentionResults(input.notes, r.notesMustMention)
      const frac = m.filter((x) => x.ok).length / m.length
      const lenOk = input.notes.trim().length >= (r.minLength ?? 0)
      breakdown.push({ label: 'Handover content', got: Math.round(RESOLVE_POINTS.handover * frac * (lenOk ? 1 : 0.5)), max: RESOLVE_POINTS.handover })
    } else {
      breakdown.push({ label: 'Classification', got: input.classification === r.classification ? RESOLVE_POINTS.classification : 0, max: RESOLVE_POINTS.classification })
      const sevOk = Array.isArray(r.severity) ? r.severity.includes(input.severity ?? '') : r.severity === input.severity
      breakdown.push({ label: 'Severity', got: sevOk ? RESOLVE_POINTS.severity : 0, max: RESOLVE_POINTS.severity })
      const escOk = r.escalate === null || r.escalate === undefined || r.escalate === input.escalate
      breakdown.push({ label: 'Escalation decision', got: escOk ? RESOLVE_POINTS.escalate : 0, max: RESOLVE_POINTS.escalate })
      const m = mentionResults(input.notes, r.notesMustMention)
      breakdown.push({ label: 'Notes cite the evidence', got: Math.round((RESOLVE_POINTS.notes * m.filter((x) => x.ok).length) / m.length), max: RESOLVE_POINTS.notes })
    }
  }
  let score = breakdown.reduce((s, b) => s + b.got, 0)
  const max = breakdown.reduce((s, b) => s + b.max, 0)
  if (slaMet) {
    const bonus = Math.round(max * 0.1)
    breakdown.push({ label: 'SLA met bonus', got: bonus, max: 0 })
    score += bonus
  }
  return { score, max, breakdown }
}

export function resolveReady(t: Ticket, st: TicketState) {
  const missing: string[] = []
  for (const q of t.questions ?? []) if (!st.answers[q.id]?.correct) missing.push(`Answer: ${q.q.slice(0, 60)}${q.q.length > 60 ? '…' : ''}`)
  if (t.labCheck && !st.lab?.pass) missing.push(`Pass the lab check: ${t.labCheck.title}`)
  return missing
}

export function classificationLabel(c?: string) {
  return c === 'TP' ? 'True Positive' : c === 'BTP' ? 'Benign True Positive' : c === 'FP' ? 'False Positive' : '-'
}

export type { Resolve }
