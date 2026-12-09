import { useEffect, useState } from 'react'
import { REFERENCE, ROADMAP, WEEKS, type Day, type Ticket } from '../content'
import type { ConsoleTab } from '../bus'
import { fetchHealth, getSplunkWeb, type Health } from '../lab'
import {
  activeWeek,
  dayComplete,
  dayLock,
  examLock,
  exportProgress,
  importProgress,
  quizPassed,
  bestQuiz,
  resetProgress,
  ticketState,
  update,
  useProgress,
  type Progress,
} from '../store'
import { Markdown } from './Markdown'
import { TicketView, fmtDur } from './TicketView'
import { ExamRunner, QuizRunner } from './Assess'
import { Certificate } from './Certificate'

export function openTicketCount(p: Progress) {
  const w = activeWeek(p)
  let n = 0
  w.days.forEach((d, i) => {
    if (dayLock(p, w, i).locked || !p.lessons[d.id]) return
    n += d.tickets.filter((t) => !p.tickets[t.id]?.resolved).length
  })
  return n
}

export function Console({ tab, setTab, onClose }: { tab: ConsoleTab; setTab: (t: ConsoleTab) => void; onClose: () => void }) {
  const p = useProgress()
  const [ticket, setTicket] = useState<{ t: Ticket; d: Day } | null>(null)
  const [binderPage, setBinderPage] = useState<string | null>(null)
  const open = openTicketCount(p)

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement)?.matches?.('input,textarea')) onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const nav: [ConsoleTab, string, React.ReactNode?][] = [
    ['queue', 'Alert Queue', open ? <span className="badge">{open}</span> : null],
    ['binder', 'SOP Binder'],
    ['lab', 'Lab / Splunk'],
    ['assess', 'Assessments'],
    ['career', 'Career'],
    ['settings', 'Settings'],
  ]

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="console">
        <nav>
          <div className="who">
            <div style={{ fontWeight: 700 }}>{p.profile?.name}</div>
            <div className="muted small">{p.rank}</div>
            <div className="muted small mono">{p.xp} XP</div>
          </div>
          {nav.map(([id, label, extra]) => (
            <button
              key={id}
              className={tab === id ? 'on' : ''}
              onClick={() => {
                setTab(id)
                setTicket(null)
              }}
            >
              <span>{label}</span>
              {extra}
            </button>
          ))}
          <div className="grow" />
          <div className="muted small" style={{ padding: '0 8px' }}>
            <kbd>Esc</kbd> close · <kbd>Tab</kbd> open
          </div>
        </nav>
        <main>
          <button className="btn small close" onClick={onClose}>
            ✕
          </button>
          {tab === 'queue' &&
            (ticket ? (
              <TicketView ticket={ticket.t} day={ticket.d} onBack={() => setTicket(null)} />
            ) : (
              <Queue onOpen={(t, d) => setTicket({ t, d })} goBinder={(id) => {
                setBinderPage(id)
                setTab('binder')
              }} />
            ))}
          {tab === 'binder' && <Binder page={binderPage} setPage={setBinderPage} />}
          {tab === 'lab' && <LabPanel />}
          {tab === 'assess' && <Assessments />}
          {tab === 'career' && <Career />}
          {tab === 'settings' && <Settings />}
        </main>
      </div>
    </div>
  )
}

function Queue({ onOpen, goBinder }: { onOpen: (t: Ticket, d: Day) => void; goBinder: (id: string) => void }) {
  const p = useProgress()
  const w = activeWeek(p)
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Alert Queue</h2>
      <p className="muted">
        {w.title}. Read each day's lesson in the SOP binder to unlock its tickets.
      </p>
      {w.days.map((d, i) => {
        const lock = dayLock(p, w, i)
        const read = !!p.lessons[d.id]
        return (
          <div className="qday" key={d.id}>
            <h3>
              Day {d.day}: {d.title}
              {dayComplete(p, d) && <span className="pill done">complete</span>}
              {lock.locked && <span className="pill lock">🔒 {lock.reason}{lock.until ? ` (${new Date(lock.until).toLocaleString()})` : ''}</span>}
            </h3>
            {!lock.locked && !read && (
              <div className="card row">
                <span style={{ flex: 1 }}>Read the Day {d.day} lesson to unlock these tickets.</span>
                <button className="btn primary small" onClick={() => goBinder(d.id)}>
                  Open lesson
                </button>
              </div>
            )}
            {!lock.locked &&
              read &&
              d.tickets.map((t) => {
                const st = ticketState(p, t.id)
                const status = st.resolved ? 'Resolved' : st.assignedAt ? 'Investigating' : 'New'
                return (
                  <div className="qitem" key={t.id} onClick={() => onOpen(t, d)}>
                    <span className="id">{t.id}</span>
                    <span className={`pill ${t.priority}`}>{t.priority}</span>
                    <span>{t.title}</span>
                    <span className={`small ${st.resolved ? 'ok' : st.assignedAt ? 'warn' : 'muted'}`}>{status}</span>
                    <span className="small muted mono">
                      {st.resolved ? `${st.resolved.score}/${st.resolved.max} pts` : `SLA ${t.slaMinutes}m`}
                    </span>
                  </div>
                )
              })}
            {!lock.locked && read && (
              <div className="small muted" style={{ marginTop: 4 }}>
                Day {d.day} quiz: {quizPassed(p, d.id) ? <span className="ok">passed ({bestQuiz(p, d.id)}%)</span> : 'not passed yet (Assessments tab)'}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Binder({ page, setPage }: { page: string | null; setPage: (id: string) => void }) {
  const p = useProgress()
  const w = activeWeek(p)
  const firstOpen = w.days.find((d, i) => !dayLock(p, w, i).locked && !p.lessons[d.id])?.id ?? 'lab-setup'
  const current = page ?? firstOpen
  const day = w.days.find((d) => d.id === current)
  const ref = REFERENCE.find((r) => r.id === current)
  useEffect(() => {
    document.querySelector('.console main')?.scrollTo(0, 0)
  }, [current])
  return (
    <div className="binder">
      <aside>
        <h5>{w.title}: lessons</h5>
        {w.days.map((d, i) => {
          const lock = dayLock(p, w, i)
          return (
            <button key={d.id} className={current === d.id ? 'on' : ''} disabled={lock.locked} onClick={() => setPage(d.id)} title={lock.locked ? lock.reason : ''}>
              {p.lessons[d.id] ? '✓' : lock.locked ? '🔒' : '•'} Day {d.day}: {d.title}
            </button>
          )
        })}
        <h5>Reference</h5>
        {REFERENCE.map((r) => (
          <button key={r.id} className={current === r.id ? 'on' : ''} onClick={() => setPage(r.id)}>
            {r.title}
          </button>
        ))}
      </aside>
      <div>
        {day && (
          <>
            <Markdown md={day.lessonMd} />
            <div className="card row" style={{ marginTop: 24, maxWidth: 900 }}>
              {p.lessons[day.id] ? (
                <span className="ok">✓ Lesson complete. Your Day {day.day} tickets are in the queue.</span>
              ) : (
                <>
                  <span style={{ flex: 1 }}>Finished reading? Mark it done to unlock today's tickets and quiz.</span>
                  <button
                    className="btn primary"
                    onClick={() =>
                      update((d) => {
                        d.lessons[day.id] = Date.now()
                        d.xp += 10
                      })
                    }
                  >
                    Mark lesson complete (+10 XP)
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {ref && <Markdown md={ref.md} />}
      </div>
    </div>
  )
}

function LabPanel() {
  const [h, setH] = useState<Health | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = async () => {
    setBusy(true)
    setH(await fetchHealth())
    setBusy(false)
  }
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 15000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <h2 style={{ marginTop: 0 }}>Lab status</h2>
      <div className="card stack">
        <div className="row">
          <b>Grader</b>
          {h ? h.grader === 'ok' ? <span className="ok">● online</span> : <span className="bad">● offline</span> : '…'}
          <span style={{ flex: 1 }} />
          <button className="btn small" disabled={busy} onClick={refresh}>
            {busy ? 'Checking…' : 'Refresh'}
          </button>
        </div>
        <div className="row">
          <b>Splunk</b>
          {h?.splunk.reachable ? (
            <span className="ok">
              ● {h.splunk.version} {h.splunk.license ? `(${h.splunk.license})` : ''}
            </span>
          ) : (
            <span className="bad">● {h?.splunk.error ?? 'unknown'}</span>
          )}
          <a href={getSplunkWeb()} target="_blank" rel="noreferrer" style={{ marginLeft: 'auto' }}>
            Open Splunk ({getSplunkWeb()}) ↗
          </a>
        </div>
        {h && Object.keys(h.indexes).length > 0 && (
          <div>
            {Object.entries(h.indexes).map(([idx, v]) => (
              <div className="idx" key={idx}>
                <span>index={idx}</span>
                <div className="bar">
                  <div style={{ width: `${Math.min(100, (v.actual / v.expected) * 100)}%`, background: v.actual >= v.expected ? 'var(--ok)' : 'var(--warn)' }} />
                </div>
                <span className={v.actual >= v.expected ? 'ok' : 'warn'}>
                  {v.actual}/{v.expected}
                </span>
              </div>
            ))}
          </div>
        )}
        {h?.ready && <div className="ok">✓ All data ingested. You're ready to investigate.</div>}
      </div>
      <div className="card small">
        Login: <code>admin</code> / <code>NightShift2026!</code> · Always set the time picker to <b>All time</b>: lab data is from 2-8 March 2026 (UTC).
        <br />
        Not running? In the project folder: <code>docker compose up -d</code>. Full guide: SOP Binder → Lab Setup.
      </div>
    </div>
  )
}

function Assessments() {
  const p = useProgress()
  const w = activeWeek(p)
  const [running, setRunning] = useState<{ kind: 'quiz'; day: Day } | { kind: 'exam' } | null>(null)
  if (running?.kind === 'quiz') return <QuizRunner day={running.day} onDone={() => setRunning(null)} />
  if (running?.kind === 'exam') return <ExamRunner week={w} onDone={() => setRunning(null)} />
  const exam = w.exam
  const elock = examLock(p, w)
  const attempts = p.exams[exam.id] ?? []
  const inProgress = attempts.find((a) => !a.submittedAt)
  const best = Math.max(0, ...attempts.map((a) => a.pct ?? 0))
  return (
    <div className="stack" style={{ maxWidth: 900 }}>
      <h2 style={{ marginTop: 0 }}>Assessments</h2>
      <p className="muted">Daily quizzes are timed knowledge checks (70% to pass, unlimited retakes). The solo shift is the timed practical exam that earns your promotion.</p>
      {w.days.map((d, i) => {
        const lock = dayLock(p, w, i)
        const ready = !lock.locked && !!p.lessons[d.id]
        const tries = p.quizzes[d.id]?.length ?? 0
        return (
          <div className="card row" key={d.id}>
            <div style={{ flex: 1 }}>
              <b>
                Day {d.day} quiz: {d.title}
              </b>
              <div className="small muted">
                {d.quiz.questions.length} questions · {d.quiz.minutes} min · pass {d.quiz.passPct}%{tries ? ` · ${tries} attempt(s), best ${bestQuiz(p, d.id)}%` : ''}
              </div>
            </div>
            {quizPassed(p, d.id) && <span className="pill done">passed</span>}
            <button className="btn small" disabled={!ready} title={ready ? '' : 'Read the lesson first'} onClick={() => setRunning({ kind: 'quiz', day: d })}>
              {quizPassed(p, d.id) ? 'Retake' : 'Start quiz'}
            </button>
          </div>
        )
      })}
      <div className="card stack" style={{ borderColor: 'var(--accent-2)' }}>
        <div className="row">
          <div style={{ flex: 1 }}>
            <b>🕘 {exam.title}</b>
            <div className="small muted">
              {exam.questions.length} questions · {exam.minutes} min · pass {exam.passPct}% · promotes to <b>{exam.promotesTo}</b>
              {attempts.length > 0 && ` · best ${best}%`}
            </div>
          </div>
          {attempts.some((a) => a.passed) && <span className="pill done">passed</span>}
          <button className="btn primary" disabled={elock.locked && !inProgress} onClick={() => setRunning({ kind: 'exam' })}>
            {inProgress ? 'Resume (timer running)' : attempts.some((a) => a.passed) ? 'Review' : 'Begin solo shift'}
          </button>
        </div>
        {elock.locked && !inProgress && (
          <div className="small warn">
            🔒 {elock.reason}
            {elock.until && ` Opens ${new Date(elock.until).toLocaleString()}.`}
          </div>
        )}
      </div>
    </div>
  )
}

function Career() {
  const p = useProgress()
  const passed = (wid: string) => (p.exams[wid] ?? []).some((a) => a.passed)
  const [cert, setCert] = useState(false)
  const w1 = WEEKS[0]
  if (cert) return <Certificate week={w1} onBack={() => setCert(false)} />
  return (
    <div className="stack" style={{ maxWidth: 900 }}>
      <h2 style={{ marginTop: 0 }}>Career path</h2>
      <p className="muted">
        Six weeks, about 2 hours a day. Each week ends with a timed practical assessment on real data. Pass it to be promoted.
      </p>
      <div className="path">
        {ROADMAP.map((r) => {
          const wk = WEEKS.find((w) => w.number === r.week)
          const done = wk && passed(wk.exam.id)
          const cur = wk && !done && activeWeek(p).id === wk.id
          return (
            <div key={r.week} className={`wk ${cur ? 'cur' : ''}`}>
              <div className="n">W{r.week}</div>
              <div>
                <b>
                  {r.title}
                </b>{' '}
                <span className="muted small">· {r.rank}</span>
                <div className="small muted">{r.topics}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {done ? <span className="pill done">✓ promoted</span> : cur ? <span className="pill P3">in progress</span> : r.status === 'planned' ? <span className="pill lock">coming soon</span> : <span className="pill lock">locked</span>}
              </div>
            </div>
          )
        })}
      </div>
      {passed(w1.exam.id) && (
        <button className="btn primary" onClick={() => setCert(true)}>
          View Week 1 certificate
        </button>
      )}
      <div className="card small">
        <b>Ticket history</b>
        <table className="breakdown" style={{ marginTop: 6 }}>
          <tbody>
            {Object.entries(p.tickets)
              .filter(([, t]) => t.resolved)
              .map(([id, t]) => (
                <tr key={id}>
                  <td className="mono">{id}</td>
                  <td>
                    {t.resolved!.score}/{t.resolved!.max}
                  </td>
                  <td className={t.resolved!.slaMet ? 'ok' : 'bad'}>{t.resolved!.slaMet ? 'SLA ✓' : 'SLA ✗'}</td>
                  <td className="muted">{fmtDur(t.resolved!.elapsedMs)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Settings() {
  const p = useProgress()
  const [msg, setMsg] = useState('')
  const download = () => {
    const blob = new Blob([exportProgress()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `night-shift-soc-save-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
  }
  return (
    <div className="stack" style={{ maxWidth: 700 }}>
      <h2 style={{ marginTop: 0 }}>Settings</h2>
      <div className="card stack">
        <div className="row">
          <b style={{ width: 120 }}>Pace</b>
          <div className="seg">
            {(['paced', 'self'] as const).map((m) => (
              <button
                key={m}
                className={p.profile?.pace === m ? 'on' : ''}
                onClick={() =>
                  update((d) => {
                    d.profile!.pace = m
                  })
                }
              >
                {m === 'paced' ? 'Paced (1 day / day)' : 'Self-paced'}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="card stack">
        <b>Save file</b>
        <div className="small muted">Progress lives in this browser's storage. Export it to back it up or move to another machine.</div>
        <div className="row">
          <button className="btn" onClick={download}>
            Export progress
          </button>
          <label className="btn">
            Import progress
            <input
              type="file"
              hidden
              accept="application/json"
              onChange={async (e) => {
                try {
                  importProgress(await e.target.files![0].text())
                  setMsg('Imported.')
                } catch (err: any) {
                  setMsg(err.message)
                }
              }}
            />
          </label>
          <span className="small">{msg}</span>
        </div>
      </div>
      <div className="card stack">
        <b className="bad">Danger zone</b>
        <button
          className="btn danger"
          onClick={() => {
            if (confirm('Erase all progress and start over?')) resetProgress()
          }}
        >
          Reset all progress
        </button>
      </div>
    </div>
  )
}
