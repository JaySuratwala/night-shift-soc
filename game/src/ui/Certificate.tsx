import type { Week } from '../content'
import { useProgress } from '../store'

export function Certificate({ week, onBack }: { week: Week; onBack: () => void }) {
  const p = useProgress()
  const att = (p.exams[week.exam.id] ?? []).filter((a) => a.passed).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0]
  const tickets = week.days.flatMap((d) => d.tickets)
  const resolved = tickets.filter((t) => p.tickets[t.id]?.resolved)
  const sla = resolved.filter((t) => p.tickets[t.id]!.resolved!.slaMet).length
  if (!att) return null
  return (
    <div className="stack">
      <div className="row">
        <button className="btn small" onClick={onBack}>
          ← Career
        </button>
        <button className="btn small" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>
      <div className="cert">
        <div style={{ letterSpacing: 3, fontSize: 13 }}>NIGHT SHIFT SOC · OPEN TRAINING PROGRAM</div>
        <h1>Certificate of Promotion</h1>
        <div>This certifies that</div>
        <div className="name">{p.profile?.name}</div>
        <div>
          completed <b>{week.title}</b> and passed the timed practical assessment
          <br />
          <i>{week.exam.title}</i> with a score of <b>{att.pct}%</b>,
        </div>
        <div style={{ marginTop: 10 }}>
          and is promoted to <b>{week.exam.promotesTo}</b>.
        </div>
        <div style={{ marginTop: 22, fontSize: 14, color: '#475569' }}>
          {resolved.length} tickets worked in Splunk · {sla} within SLA · {p.xp} XP
          <br />
          Skills: Windows Security events · Sysmon · SPL · firewall/DNS/proxy analysis · MITRE ATT&CK · alert triage & escalation
          <br />
          {new Date(att.submittedAt!).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
        </div>
        <div style={{ marginTop: 16, fontSize: 11, color: '#64748b' }}>
          A self-assessed training record from an open-source game. Not an accredited certification.
        </div>
      </div>
    </div>
  )
}
