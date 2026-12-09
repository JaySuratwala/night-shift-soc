import { useEffect, useRef, useState } from 'react'
import type Phaser from 'phaser'
import { bus, inputLock, type ConsoleTab } from './bus'
import { NPCS, type NpcId } from './content'
import { startGame } from './phaser/Office'
import { activeWeek, currentDayIndex, dayLock, examLock, quizPassed, update, useProgress, type Progress } from './store'
import { TitleScreen } from './ui/TitleScreen'
import { Console, openTicketCount } from './ui/Console'

const TIPS = [
  'Always check the time picker. "No results" is usually "wrong time range".',
  'Failed logons are noise. The success after them is the story.',
  'BTP ≠ FP. If the rule was right and the context makes it OK, it is Benign True Positive.',
  'Defang IOCs in notes: hxxp://evil[.]example',
  'Stack it: count by a field and read the rare end.',
  'Parent-child pairs tell the story. Word should not spawn PowerShell.',
  'Write UTC timestamps. Always say which time zone.',
  'Escalating with good notes is never wrong. Sitting on a P1 is.',
  'Hashes are trivial to change. Behaviour (TTPs) is not.',
  'Use ProcessGuid, not PID, to walk a process tree.',
]

function nextObjectives(p: Progress): { text: string; done: boolean }[] {
  const w = activeWeek(p)
  const i = currentDayIndex(p, w)
  if (i >= w.days.length) {
    const lock = examLock(p, w)
    const passed = (p.exams[w.exam.id] ?? []).some((a) => a.passed)
    if (passed) return [{ text: `Promoted to ${w.promotesTo}! Week ${w.number + 1} is coming soon. See the Career board.`, done: true }]
    return [{ text: lock.locked ? `Solo shift: ${lock.reason}` : 'Take the Solo Shift exam (Console → Assessments)', done: false }]
  }
  const d = w.days[i]
  const lock = dayLock(p, w, i)
  if (lock.locked) return [{ text: `${lock.reason}${lock.until ? ` Opens ${new Date(lock.until).toLocaleString()}` : ''}`, done: false }]
  const resolved = d.tickets.filter((t) => p.tickets[t.id]?.resolved).length
  return [
    { text: `Talk to ${NPCS[d.intro.npc].name.split(' ')[0]}`, done: !!p.talked[d.id] },
    { text: `Read the Day ${d.day} lesson (SOP Binder)`, done: !!p.lessons[d.id] },
    { text: `Resolve tickets (${resolved}/${d.tickets.length})`, done: resolved === d.tickets.length },
    { text: `Pass the Day ${d.day} quiz`, done: quizPassed(p, d.id) },
  ]
}

function pendingIntro(p: Progress): NpcId | null {
  const w = activeWeek(p)
  const i = currentDayIndex(p, w)
  if (i >= w.days.length || dayLock(p, w, i).locked) return null
  const d = w.days[i]
  return p.talked[d.id] ? null : d.intro.npc
}

export function App() {
  const p = useProgress()
  if (!p.profile) return <TitleScreen />
  return <Office />
}

function Office() {
  const p = useProgress()
  const gameRef = useRef<Phaser.Game | null>(null)
  const [consoleTab, setConsoleTab] = useState<ConsoleTab | null>(null)
  const [prompt, setPrompt] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ npc: NpcId; lines: string[]; i: number; dayId?: string } | null>(null)
  const [toast, setToast] = useState<string | null>(
    'Welcome to Halcyon Freight. Walk with WASD / arrows, press E to interact, Tab for your console. Someone wants to talk to you (look for the !).'
  )

  // boot Phaser once
  useEffect(() => {
    if (gameRef.current) return
    gameRef.current = startGame('phaser-root', { sprite: p.profile!.sprite, name: p.profile!.name })
    return () => {
      gameRef.current?.destroy(true)
      gameRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // NPC "!" markers
  const pending = pendingIntro(p)
  useEffect(() => {
    const g = gameRef.current
    if (!g) return
    const send = () => g.events.emit('npc-markers', pending ? [pending] : [])
    send()
    g.events.on('office-ready', send)
    return () => {
      g.events.off('office-ready', send)
    }
  }, [pending])

  // lock movement while overlays are open
  useEffect(() => {
    inputLock.locked = !!consoleTab || !!dialog
  }, [consoleTab, dialog])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 9000)
    return () => clearTimeout(t)
  }, [toast])

  // events from Phaser
  useEffect(
    () =>
      bus.on((e) => {
        if (e.type === 'prompt') setPrompt(e.text)
        if (e.type === 'open-console') setConsoleTab(e.tab ?? 'queue')
        if (e.type === 'coffee') setToast('☕ ' + TIPS[Math.floor(Math.random() * TIPS.length)])
        if (e.type === 'talk') {
          const state = (window as any).__nssState as Progress
          const pend = pendingIntro(state)
          const w = activeWeek(state)
          const d = w.days[currentDayIndex(state, w)]
          if (pend === e.npc && d) setDialog({ npc: e.npc, lines: d.intro.lines, i: 0, dayId: d.id })
          else setDialog({ npc: e.npc, lines: [idleLine(e.npc, state)], i: 0 })
        }
      }),
    []
  )
  ;(window as any).__nssState = p

  // Tab opens console, Enter/Space advances dialog
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.matches?.('input,textarea,select')
      if (e.key === 'Tab' && !typing && !consoleTab) {
        e.preventDefault()
        setConsoleTab('queue')
      }
      if (dialog && (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E')) {
        e.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const advance = () => {
    if (!dialog) return
    if (dialog.i + 1 < dialog.lines.length) setDialog({ ...dialog, i: dialog.i + 1 })
    else {
      if (dialog.dayId)
        update((d) => {
          d.talked[dialog.dayId!] = Date.now()
        })
      setDialog(null)
    }
  }

  const objectives = nextObjectives(p)
  const open = openTicketCount(p)
  const lvl = Math.floor(p.xp / 250) + 1
  const lvlPct = ((p.xp % 250) / 250) * 100

  return (
    <>
      <div className="hud">
        <div className="brand">
          Night Shift <span>SOC</span>
        </div>
        <span className="stat">
          <b>{p.profile!.name}</b> · {p.rank}
        </span>
        <span className="stat">
          Lv <b>{lvl}</b> <span className="xpbar"><div style={{ width: `${lvlPct}%` }} /></span> <b>{p.xp}</b> XP
        </span>
        <div className="spacer" />
        <span className="stat">
          Queue: <b className={open ? 'warn' : ''}>{open}</b> open
        </span>
        <button className="btn small" onClick={() => setConsoleTab('queue')}>
          Console <kbd>Tab</kbd>
        </button>
        <button className="btn small" onClick={() => setConsoleTab('binder')}>
          SOP Binder
        </button>
      </div>

      {!consoleTab && (
        <div className="objective">
          <h4>{activeWeek(p).title}</h4>
          <ul>
            {objectives.map((o) => (
              <li key={o.text} className={o.done ? 'done' : ''}>
                {o.text}
              </li>
            ))}
          </ul>
        </div>
      )}

      {prompt && !consoleTab && !dialog && <div className="prompt">{prompt}</div>}
      <div className="help-hint">
        <kbd>WASD</kbd> move · <kbd>E</kbd> interact · <kbd>Tab</kbd> console · any desk computer opens the console
      </div>
      {toast && !consoleTab && (
        <div className="toast" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}

      {dialog && (
        <div className="dialog" onClick={advance}>
          <div className="who">
            {NPCS[dialog.npc].name} <span>· {NPCS[dialog.npc].role}</span>
          </div>
          <p>{dialog.lines[dialog.i]}</p>
          <div className="row small muted">
            <span style={{ flex: 1 }}>
              {dialog.i + 1}/{dialog.lines.length}
            </span>
            <span>
              <kbd>E</kbd> / <kbd>Enter</kbd> / click to continue
            </span>
          </div>
        </div>
      )}

      {consoleTab && <Console tab={consoleTab} setTab={setConsoleTab} onClose={() => setConsoleTab(null)} />}
    </>
  )
}

function idleLine(npc: NpcId, p: Progress): string {
  const open = openTicketCount(p)
  const lines: Record<NpcId, string[]> = {
    dana: [
      open ? `You've got ${open} open in the queue. Queue first, chat later.` : 'Queue is clear. Good. Read ahead in the binder if you have time.',
      'Metrics I care about: time to triage, quality of notes, and how often L2 bounces your escalations.',
    ],
    raf: [
      'Stuck? Widen the time range, then narrow by one field at a time.',
      'If you can\'t explain it in one sentence, you haven\'t finished investigating.',
      'Read the fields sidebar before you write a single search. Know your data.',
    ],
    mei: [
      'When you escalate: timeline in UTC, evidence, scope, recommended actions. In that order.',
      'Containment beats perfection. Isolate first, investigate second.',
    ],
    theo: [
      'IOCs expire. Behaviours don\'t. Build detections on behaviour.',
      'Every IP in this lab is from a documentation range: 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24. Safe to practise with.',
    ],
  }
  const l = lines[npc]
  return l[Math.floor(Math.random() * l.length)]
}
