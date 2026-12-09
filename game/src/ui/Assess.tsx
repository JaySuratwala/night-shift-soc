import { useEffect, useMemo, useRef, useState } from 'react'
import type { Day, Week } from '../content'
import { checkAnswer } from '../grading'
import { getSplunkWeb } from '../lab'
import { update, useProgress, type ExamAttempt } from '../store'
import { Markdown } from './Markdown'
import { fmtDur } from './TicketView'

function useCountdown(endAt: number | null) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!endAt) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [endAt])
  return endAt ? Math.max(0, endAt - now) : 0
}

function shuffle<T>(a: T[]) {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

export function QuizRunner({ day, onDone }: { day: Day; onDone: () => void }) {
  const quiz = day.quiz
  const order = useMemo(() => shuffle(quiz.questions.map((_, i) => i)), [quiz])
  const [startedAt] = useState(Date.now())
  const [picks, setPicks] = useState<Record<number, number>>({})
  const [result, setResult] = useState<null | { pct: number; passed: boolean }>(null)
  const left = useCountdown(result ? null : startedAt + quiz.minutes * 60e3)

  const submit = () => {
    if (result) return
    const correct = quiz.questions.filter((q, i) => picks[i] === q.answer).length
    const pct = Math.round((correct / quiz.questions.length) * 100)
    const passed = pct >= quiz.passPct
    update((d) => {
      const firstPass = passed && !(d.quizzes[day.id] ?? []).some((a) => a.passed)
      d.quizzes[day.id] = [...(d.quizzes[day.id] ?? []), { at: Date.now(), pct, passed }]
      if (firstPass) d.xp += Math.round(pct / 2)
    })
    setResult({ pct, passed })
  }
  const submitRef = useRef(submit)
  submitRef.current = submit
  useEffect(() => {
    if (!result && left === 0) submitRef.current()
  }, [left, result])

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div className="row">
        <h2 style={{ margin: 0, flex: 1 }}>
          Day {day.day} quiz: {day.title}
        </h2>
        {!result && <span className={`timer ${left < 60e3 ? 'low' : ''}`}>{fmtDur(left)}</span>}
      </div>
      {result && (
        <div className={`card ${result.passed ? 'ok' : 'bad'}`}>
          <b>
            {result.pct}%: {result.passed ? 'Passed ✓' : `Not yet (need ${quiz.passPct}%)`}
          </b>
          <div className="small muted">Review below. Wrong answers show the explanation.</div>
        </div>
      )}
      {order.map((qi, n) => {
        const q = quiz.questions[qi]
        const pick = picks[qi]
        return (
          <div className="q" key={qi}>
            <div className="qtext">
              <b>{n + 1}.</b> <Markdown md={q.q} className="md inline" />
            </div>
            <div className="opts">
              {q.options.map((o, oi) => {
                const cls = result ? (oi === q.answer ? 'ok' : oi === pick ? 'bad' : '') : ''
                return (
                  <label key={oi} className={`${pick === oi ? 'sel' : ''} ${cls}`}>
                    <input type="radio" name={`quiz-${qi}`} checked={pick === oi} disabled={!!result} onChange={() => setPicks({ ...picks, [qi]: oi })} />
                    {o}
                  </label>
                )
              })}
            </div>
            {result && pick !== q.answer && q.explain && <div className="hint">{q.explain}</div>}
          </div>
        )
      })}
      <div className="row">
        {!result ? (
          <button className="btn primary" onClick={submit} disabled={Object.keys(picks).length === 0}>
            Submit ({Object.keys(picks).length}/{quiz.questions.length} answered)
          </button>
        ) : (
          <button className="btn primary" onClick={onDone}>
            Back to assessments
          </button>
        )}
      </div>
    </div>
  )
}

export function ExamRunner({ week, onDone }: { week: Week; onDone: () => void }) {
  const p = useProgress()
  const exam = week.exam
  const attempts = p.exams[exam.id] ?? []
  const current = attempts.find((a) => !a.submittedAt)
  const lastDone = [...attempts].reverse().find((a) => a.submittedAt)
  const passed = attempts.some((a) => a.passed)
  const endAt = current ? current.startedAt + exam.minutes * 60e3 : null
  const left = useCountdown(endAt)
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>(current?.answers ?? {})

  const begin = () =>
    update((d) => {
      d.exams[exam.id] = [...(d.exams[exam.id] ?? []), { startedAt: Date.now(), answers: {} }]
    })

  const save = (id: string, v: string) => {
    setDrafts((x) => ({ ...x, [id]: v }))
    update((d) => {
      const a = d.exams[exam.id]?.find((x) => !x.submittedAt)
      if (a) a.answers[id] = v
    })
  }

  const submit = async () => {
    if (busy || !current) return
    setBusy(true)
    const results: Record<string, boolean> = {}
    let got = 0
    let max = 0
    for (const q of exam.questions) {
      max += q.points ?? 5
      const v = drafts[q.id] ?? current.answers[q.id] ?? ''
      const ok = v !== '' && (await checkAnswer(q, v))
      results[q.id] = ok
      if (ok) got += q.points ?? 5
    }
    const pct = Math.round((got / max) * 100)
    const ok = pct >= exam.passPct
    update((d) => {
      const a = d.exams[exam.id]!.find((x) => !x.submittedAt)!
      Object.assign(a, { submittedAt: Date.now(), score: got, pct, passed: ok, results, answers: { ...a.answers, ...drafts } } satisfies Partial<ExamAttempt>)
      if (ok && !d.promotions.some((x) => x.rank === exam.promotesTo)) {
        d.rank = exam.promotesTo
        d.promotions.push({ rank: exam.promotesTo, at: Date.now() })
        d.xp += 200 + got
      }
    })
    setBusy(false)
  }
  const submitRef = useRef(submit)
  submitRef.current = submit
  useEffect(() => {
    if (current && endAt && left === 0) submitRef.current()
  }, [left, current, endAt])

  // Not started: rules + briefing
  if (!current) {
    return (
      <div className="stack" style={{ maxWidth: 820 }}>
        <button className="btn small" onClick={onDone}>
          ← Assessments
        </button>
        <h2 style={{ margin: 0 }}>{exam.title}</h2>
        {lastDone && (
          <div className={`card ${lastDone.passed ? 'ok' : 'bad'}`}>
            <b>
              Last attempt: {lastDone.pct}%: {lastDone.passed ? `Passed. Promoted to ${exam.promotesTo} 🎉` : 'Not passed'}
            </b>
            <div className="small" style={{ marginTop: 6 }}>
              {exam.questions.map((q) => (
                <span key={q.id} className={lastDone.results?.[q.id] ? 'ok' : 'bad'} style={{ marginRight: 10 }}>
                  {lastDone.results?.[q.id] ? '✓' : '✗'} {q.section}: {q.id}
                </span>
              ))}
            </div>
          </div>
        )}
        {!passed && (
          <>
            <div className="card">
              <ul style={{ margin: 0 }}>
                {exam.rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
            <button className="btn primary" onClick={begin}>
              Begin: start the {exam.minutes}-minute clock
            </button>
          </>
        )}
      </div>
    )
  }

  const sections = [...new Set(exam.questions.map((q) => q.section ?? ''))]
  const answered = exam.questions.filter((q) => (drafts[q.id] ?? '').trim() !== '').length
  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <div className="row" style={{ position: 'sticky', top: -22, background: 'var(--bg)', padding: '8px 0', zIndex: 2, borderBottom: '1px solid var(--line)' }}>
        <h2 style={{ margin: 0, flex: 1 }}>{exam.title}</h2>
        <a href={getSplunkWeb()} target="_blank" rel="noreferrer" className="small">
          Splunk ↗
        </a>
        <span className={`timer ${left < 5 * 60e3 ? 'low' : ''}`}>{fmtDur(left)}</span>
      </div>
      <div className="card">
        <Markdown md={exam.briefing} />
      </div>
      {sections.map((s) => (
        <div key={s} className="stack">
          <h3 style={{ marginBottom: 0 }}>{s}</h3>
          {exam.questions
            .filter((q) => (q.section ?? '') === s)
            .map((q) => (
              <div className="q" key={q.id}>
                <div className="qtext">
                  <Markdown md={q.q} className="md inline" /> <span className="muted small">({q.points} pts)</span>
                </div>
                {q.options ? (
                  <div className="opts">
                    {q.options.map((o, i) => (
                      <label key={i} className={drafts[q.id] === String(i) ? 'sel' : ''}>
                        <input type="radio" name={q.id} checked={drafts[q.id] === String(i)} onChange={() => save(q.id, String(i))} />
                        {o}
                      </label>
                    ))}
                  </div>
                ) : (
                  <input className="mono" style={{ width: '100%' }} placeholder={q.placeholder} value={drafts[q.id] ?? ''} onChange={(e) => save(q.id, e.target.value)} />
                )}
              </div>
            ))}
        </div>
      ))}
      <div className="row">
        <span className="muted small" style={{ flex: 1 }}>
          {answered}/{exam.questions.length} answered · answers autosave · graded on submit
        </span>
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => {
            if (answered < exam.questions.length && !confirm(`${exam.questions.length - answered} unanswered. Submit anyway?`)) return
            submit()
          }}
        >
          {busy ? 'Grading…' : 'Submit solo shift'}
        </button>
      </div>
    </div>
  )
}
