import { useEffect, useState } from 'react'
import type { Day, Question, Ticket } from '../content'
import { checkAnswer, classificationLabel, mentionResults, resolveReady, scoreTicket, ticketMax, questionScore } from '../grading'
import { runCheck, getSplunkWeb } from '../lab'
import { elapsedMs, ticketState, update, useProgress } from '../store'
import { Markdown } from './Markdown'

export const fmtDur = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(ss).padStart(2, '0')}`
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export function TicketView({ ticket, day, onBack }: { ticket: Ticket; day: Day; onBack: () => void }) {
  const p = useProgress()
  const st = ticketState(p, ticket.id)
  const now = useNow()
  const assigned = !!st.assignedAt
  const resolved = st.resolved
  const elapsed = elapsedMs(st, now)
  const slaMs = ticket.slaMinutes * 60e3
  const over = elapsed > slaMs

  const assign = () =>
    update((d) => {
      d.tickets[ticket.id] = { ...ticketState(d, ticket.id), assignedAt: Date.now(), pausedMs: 0 }
    })
  const togglePause = () =>
    update((d) => {
      const t = ticketState(d, ticket.id)
      if (t.pausedAt) {
        t.pausedMs += Date.now() - t.pausedAt
        t.pausedAt = undefined
      } else t.pausedAt = Date.now()
      d.tickets[ticket.id] = t
    })

  return (
    <div className="stack">
      <button className="btn small" onClick={onBack}>
        ← Queue
      </button>
      <div className="ticket-head">
        <span className={`pill ${ticket.priority}`}>{ticket.priority}</span>
        <span className="mono muted">{ticket.id}</span>
        <h2>{ticket.title}</h2>
      </div>
      <div className="row small muted">
        <span>From: {ticket.from}</span>
        <span>·</span>
        <span>
          Day {day.day}: {day.title}
        </span>
        <span>·</span>
        <span>SLA {ticket.slaMinutes} min</span>
        <span style={{ flex: 1 }} />
        {assigned && (
          <span className={`sla ${over && !resolved ? 'over' : ''}`}>
            {resolved ? (resolved.slaMet ? '✓ within SLA ' : '✗ SLA breached ') : st.pausedAt ? '⏸ ' : '⏱ '}
            {fmtDur(elapsed)} / {fmtDur(slaMs)}
          </span>
        )}
        {assigned && !resolved && (
          <button className="btn small" onClick={togglePause} title="Pause the SLA clock (breaks are allowed in training)">
            {st.pausedAt ? 'Resume' : 'Pause'}
          </button>
        )}
      </div>

      {ticket.alert && (
        <div className="alertbox">
          <div className="row">
            <b>{ticket.alert.rule}</b>
            <span className="pill">{ticket.alert.severity}</span>
          </div>
          <div style={{ marginTop: 6 }}>{ticket.alert.summary}</div>
          <table>
            <tbody>
              <tr>
                <td>time</td>
                <td>{ticket.alert.time}</td>
              </tr>
              <tr>
                <td>host</td>
                <td>{ticket.alert.host}</td>
              </tr>
              {Object.entries(ticket.alert.fields ?? {}).map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!assigned ? (
        <div className="card row">
          <div style={{ flex: 1 }}>
            Assign this ticket to yourself to start working it. <span className="muted">The SLA clock starts now.</span>
          </div>
          <button className="btn primary" onClick={assign}>
            Assign to me
          </button>
        </div>
      ) : (
        <>
          <div className="card">
            <Markdown md={ticket.brief} />
            <div className="row small" style={{ marginTop: 8 }}>
              <a href={getSplunkWeb()} target="_blank" rel="noreferrer">
                Open Splunk ↗
              </a>
              <a href="https://gchq.github.io/CyberChef/" target="_blank" rel="noreferrer">
                CyberChef ↗
              </a>
              <a href="https://attack.mitre.org/" target="_blank" rel="noreferrer">
                MITRE ATT&CK ↗
              </a>
            </div>
          </div>

          {(ticket.questions ?? []).length > 0 && <h3 style={{ marginBottom: 0 }}>Investigation</h3>}
          {(ticket.questions ?? []).map((q, i) => (
            <QuestionBox key={q.id} ticketId={ticket.id} q={q} n={i + 1} disabled={!!resolved} />
          ))}

          {ticket.labCheck && <LabCheckBox ticket={ticket} disabled={!!resolved} />}

          {ticket.resolve && !resolved && <ResolveForm ticket={ticket} />}
          {!ticket.resolve && !resolved && <CompleteTask ticket={ticket} />}
          {resolved && <Outcome ticket={ticket} />}
        </>
      )}
    </div>
  )
}

function QuestionBox({ ticketId, q, n, disabled }: { ticketId: string; q: Question; n: number; disabled: boolean }) {
  const p = useProgress()
  const st = ticketState(p, ticketId)
  const a = st.answers[q.id]
  const hintsShown = st.hints[q.id] ?? 0
  const [val, setVal] = useState(a?.value ?? '')
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<null | 'wrong'>(null)

  const submit = async (v = val) => {
    if (!String(v).trim() || a?.correct) return
    setBusy(true)
    const ok = await checkAnswer(q, String(v))
    setBusy(false)
    update((d) => {
      const t = ticketState(d, ticketId)
      const prev = t.answers[q.id]
      t.answers[q.id] = { value: String(v), correct: ok, attempts: (prev?.attempts ?? 0) + 1 }
      d.tickets[ticketId] = t
    })
    if (!ok) {
      setFlash('wrong')
      setTimeout(() => setFlash(null), 1500)
    }
  }
  const hint = () =>
    update((d) => {
      const t = ticketState(d, ticketId)
      t.hints[q.id] = (t.hints[q.id] ?? 0) + 1
      d.tickets[ticketId] = t
    })

  return (
    <div className={`q ${a?.correct ? 'correct' : ''}`}>
      <div className="qtext">
        <b>{n}.</b> <Markdown md={q.q} className="md inline" />
      </div>
      {q.options ? (
        <div className="opts">
          {q.options.map((o, i) => (
            <label key={i} className={String(i) === val ? 'sel' : ''}>
              <input
                type="radio"
                name={`${ticketId}-${q.id}`}
                checked={String(i) === val}
                disabled={a?.correct || disabled}
                onChange={() => setVal(String(i))}
              />
              {o}
            </label>
          ))}
        </div>
      ) : (
        <input
          className="mono"
          style={{ width: '100%' }}
          value={val}
          placeholder={q.placeholder}
          disabled={a?.correct || disabled}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
      )}
      <div className="row small" style={{ marginTop: 8 }}>
        {a?.correct ? (
          <span className="ok">
            ✓ Correct · {questionScore(q, a, hintsShown)}/{q.points ?? 10} pts
          </span>
        ) : (
          <>
            <button className="btn small primary" disabled={busy || disabled || !val.trim()} onClick={() => submit()}>
              Check
            </button>
            {flash === 'wrong' && <span className="bad">✗ Not quite. Check your search and try again.</span>}
            {a && !a.correct && flash !== 'wrong' && <span className="muted">{a.attempts} attempt(s)</span>}
            <span style={{ flex: 1 }} />
            {(q.hints?.length ?? 0) > hintsShown && (
              <button className="btn small" onClick={hint} title="Each hint costs 15% of this question's points">
                Hint ({hintsShown}/{q.hints!.length})
              </button>
            )}
          </>
        )}
      </div>
      {q.hints?.slice(0, hintsShown).map((h, i) => (
        <div key={i} className="hint">
          <Markdown md={'💡 ' + h} className="md inline" />
        </div>
      ))}
    </div>
  )
}

function LabCheckBox({ ticket, disabled }: { ticket: Ticket; disabled: boolean }) {
  const p = useProgress()
  const st = ticketState(p, ticket.id)
  const lc = ticket.labCheck!
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    const r = await runCheck(lc.id)
    setBusy(false)
    update((d) => {
      const t = ticketState(d, ticket.id)
      if (!t.lab?.pass) t.lab = { pass: r.pass, at: Date.now(), details: r.details }
      d.tickets[ticket.id] = t
    })
  }
  return (
    <div className="labbox">
      <div className="row">
        <b>🧪 Lab check: {lc.title}</b>
        <span className="muted small">{lc.points} pts · graded on your real Splunk</span>
      </div>
      {lc.instructions && <Markdown md={lc.instructions} />}
      <div className="row" style={{ marginTop: 8 }}>
        {st.lab?.pass ? (
          <span className="ok">✓ Passed</span>
        ) : (
          <button className="btn primary small" disabled={busy || disabled} onClick={run}>
            {busy ? 'Checking your Splunk…' : 'Verify on my Splunk'}
          </button>
        )}
      </div>
      {st.lab && (
        <ul className="checks">
          {st.lab.details.map((d, i) => (
            <li key={i} className={d.ok ? 'ok' : ''}>
              {d.msg}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function finish(ticket: Ticket, input: { classification?: string; severity?: string; escalate?: boolean; notes: string }) {
  update((d) => {
    const t = ticketState(d, ticket.id)
    const now = Date.now()
    if (t.pausedAt) {
      t.pausedMs += now - t.pausedAt
      t.pausedAt = undefined
    }
    const el = elapsedMs({ ...t, resolved: undefined }, now)
    const slaMet = el <= ticket.slaMinutes * 60e3
    const { score, max, breakdown } = scoreTicket(ticket, t, input, slaMet)
    t.resolved = { at: now, ...input, score, max, elapsedMs: el, slaMet, breakdown }
    d.tickets[ticket.id] = t
    d.xp += score
  })
}

function CompleteTask({ ticket }: { ticket: Ticket }) {
  const p = useProgress()
  const missing = resolveReady(ticket, ticketState(p, ticket.id))
  return (
    <div className="resolve row">
      <div style={{ flex: 1 }}>{missing.length ? <span className="muted">Complete everything above to close this task.</span> : 'All done.'}</div>
      <button className="btn primary" disabled={missing.length > 0} onClick={() => finish(ticket, { notes: '' })}>
        Close task
      </button>
    </div>
  )
}

function ResolveForm({ ticket }: { ticket: Ticket }) {
  const p = useProgress()
  const st = ticketState(p, ticket.id)
  const r = ticket.resolve!
  const isNote = r.kind === 'note'
  const [cls, setCls] = useState<string>()
  const [sev, setSev] = useState<string>()
  const [esc, setEsc] = useState<boolean>()
  const [notes, setNotes] = useState('')
  const missing = resolveReady(ticket, st)
  const minLen = isNote ? r.minLength ?? 200 : 60
  const formOk = isNote ? notes.trim().length >= 40 : !!cls && !!sev && esc !== undefined && notes.trim().length >= minLen

  return (
    <div className="resolve stack">
      <h3 style={{ margin: 0 }}>{isNote ? 'Handover note' : 'Resolve'}</h3>
      {missing.length > 0 && (
        <div className="small warn">
          Before you can resolve:
          <ul style={{ margin: '4px 0 0' }}>
            {missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {!isNote && (
        <>
          <div className="row">
            <span style={{ width: 110 }}>Classification</span>
            <div className="seg">
              {['TP', 'BTP', 'FP'].map((c) => (
                <button key={c} className={cls === c ? 'on' : ''} onClick={() => setCls(c)} title={classificationLabel(c)}>
                  {c}
                </button>
              ))}
            </div>
            <span className="muted small">{classificationLabel(cls)}</span>
          </div>
          <div className="row">
            <span style={{ width: 110 }}>Severity</span>
            <div className="seg">
              {['Low', 'Medium', 'High', 'Critical'].map((s) => (
                <button key={s} className={sev === s ? 'on' : ''} onClick={() => setSev(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <span style={{ width: 110 }}>Escalate to IR</span>
            <div className="seg">
              <button className={esc === true ? 'on' : ''} onClick={() => setEsc(true)}>
                Yes, escalate
              </button>
              <button className={esc === false ? 'on' : ''} onClick={() => setEsc(false)}>
                No, close at L1
              </button>
            </div>
          </div>
        </>
      )}
      <div>
        <div className="small muted" style={{ marginBottom: 4 }}>
          {isNote
            ? 'Write the handover. Cite hosts, IOCs (defanged), exposures and tuning.'
            : 'Analyst notes: what happened, the evidence (hosts, users, IPs, times), and your recommendation.'}
        </div>
        <textarea rows={isNote ? 12 : 6} style={{ width: '100%' }} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="small muted">
          {notes.trim().length}/{minLen} characters minimum
        </div>
      </div>
      <div className="row">
        <span style={{ flex: 1 }} className="small muted">
          Max {ticketMax(ticket)} pts + 10% if within SLA. Your notes are graded on whether they cite the key evidence.
        </span>
        <button className="btn primary" disabled={missing.length > 0 || !formOk || notes.trim().length < minLen} onClick={() => finish(ticket, { classification: cls, severity: sev, escalate: esc, notes })}>
          {isNote ? 'Submit handover' : 'Resolve ticket'}
        </button>
      </div>
    </div>
  )
}

function Outcome({ ticket }: { ticket: Ticket }) {
  const p = useProgress()
  const st = ticketState(p, ticket.id)
  const res = st.resolved!
  const r = ticket.resolve
  const pct = res.max ? Math.round((res.score / res.max) * 100) : 100
  const mentions = r ? mentionResults(res.notes, r.notesMustMention) : []
  return (
    <div className="resolve stack">
      <div className="row">
        <div className="score">
          {res.score} <span className="muted small">/ {res.max} pts</span>
        </div>
        <span className={`pill ${pct >= 85 ? 'done' : ''}`}>{pct >= 95 ? '★★★' : pct >= 80 ? '★★☆' : '★☆☆'}</span>
        <span className="muted small">
          {res.slaMet ? '✓ SLA met' : '✗ SLA breached'} · {fmtDur(res.elapsedMs)}
        </span>
      </div>
      <table className="breakdown small">
        <tbody>
          {res.breakdown.map((b) => (
            <tr key={b.label}>
              <td>{b.label}</td>
              <td className="mono">{b.max ? `${b.got}/${b.max}` : `+${b.got}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r && r.kind !== 'note' && (
        <div className="small">
          You said: <b>{res.classification}</b> · {res.severity} · {res.escalate ? 'escalated' : 'closed at L1'}
          {' | '}Expected: <b>{r.classification}</b> · {Array.isArray(r.severity) ? r.severity.join('/') : r.severity} ·{' '}
          {r.escalate === null ? 'either (justify it)' : r.escalate ? 'escalate' : 'close at L1'}
        </div>
      )}
      {mentions.length > 0 && (
        <div className="small">
          Evidence your notes cited:{' '}
          {mentions.map((m) => (
            <span key={m.term} className={m.ok ? 'ok' : 'bad'} style={{ marginRight: 10 }}>
              {m.ok ? '✓' : '✗'} {m.term}
            </span>
          ))}
        </div>
      )}
      {r && (
        <div className="card">
          <div className="small muted" style={{ marginBottom: 4 }}>
            Senior analyst review
          </div>
          <Markdown md={r.explanation} />
        </div>
      )}
    </div>
  )
}
