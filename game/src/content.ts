// Loads all curriculum content from ../content at build time.

export type AnswerMode = 'text' | 'number' | 'path' | 'time' | 'ip' | 'url' | 'exact'

export interface Question {
  id: string
  q: string
  /** answer key (free text, hashed) or option index (multiple choice) */
  answer: string | number
  mode?: AnswerMode
  options?: string[]
  placeholder?: string
  points?: number
  hints?: string[]
  section?: string
  explain?: string
}

export interface LabCheck {
  id: string
  title: string
  instructions?: string
  points: number
}

export interface Resolve {
  kind?: 'note'
  classification?: 'TP' | 'BTP' | 'FP'
  severity?: string | string[]
  /** null = either answer accepted if justified */
  escalate?: boolean | null
  notesMustMention: string[]
  minLength?: number
  explanation: string
}

export interface Ticket {
  id: string
  title: string
  kind: 'alert' | 'task' | 'handover'
  priority: 'P1' | 'P2' | 'P3' | 'P4'
  slaMinutes: number
  from: string
  alert?: { rule: string; severity: string; time: string; host: string; summary: string; fields?: Record<string, string> }
  brief: string
  questions?: Question[]
  labCheck?: LabCheck
  resolve?: Resolve
}

export interface Quiz {
  minutes: number
  passPct: number
  questions: { q: string; options: string[]; answer: number; explain?: string }[]
}

export interface Day {
  id: string
  day: number
  title: string
  subtitle: string
  intro: { npc: NpcId; lines: string[] }
  tickets: Ticket[]
  quiz: Quiz
  lessonMd: string
}

export interface Exam {
  id: string
  title: string
  minutes: number
  passPct: number
  promotesTo: string
  rules: string[]
  briefing: string
  questions: Question[]
}

export interface Week {
  id: string
  number: number
  title: string
  rank: string
  promotesTo: string
  summary: string
  days: Day[]
  exam: Exam
}

export interface RefPage {
  id: string
  title: string
  md: string
}

export type NpcId = 'dana' | 'raf' | 'mei' | 'theo'

const jsonFiles = import.meta.glob('../../content/week*/**/*.json', { eager: true, import: 'default' }) as Record<string, any>
const mdFiles = import.meta.glob('../../content/**/*.md', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>
const refIndex = (import.meta.glob('../../content/reference/index.json', { eager: true, import: 'default' }) as Record<string, any>)[
  '../../content/reference/index.json'
] as { id: string; title: string; file: string }[]

function loadWeek(weekDir: string): Week {
  const base = `../../content/${weekDir}`
  const meta = jsonFiles[`${base}/week.json`]
  const days: Day[] = meta.days.map((d: string) => {
    const day = jsonFiles[`${base}/${d}/day.json`]
    return { ...day, lessonMd: mdFiles[`${base}/${d}/${day.lesson}`] ?? '*Lesson missing*' }
  })
  return { ...meta, days, exam: jsonFiles[`${base}/${meta.exam}`] }
}

export const WEEKS: Week[] = Object.keys(jsonFiles)
  .filter((k) => k.endsWith('/week.json'))
  .map((k) => k.split('/')[3])
  .sort()
  .map(loadWeek)

export const REFERENCE: RefPage[] = refIndex.map((r) => ({ id: r.id, title: r.title, md: mdFiles[`../../content/reference/${r.file}`] ?? '' }))

export const ALL_TICKETS: { ticket: Ticket; day: Day; week: Week }[] = WEEKS.flatMap((w) =>
  w.days.flatMap((d) => d.tickets.map((t) => ({ ticket: t, day: d, week: w })))
)

export const NPCS: Record<NpcId, { name: string; role: string; sprite: string; x: number; y: number }> = {
  dana: { name: 'Dana Whitlock', role: 'SOC Manager', sprite: 'lucy', x: 870, y: 400 },
  raf: { name: 'Raf Okonkwo', role: 'Senior Analyst', sprite: 'adam', x: 1010, y: 668 },
  mei: { name: 'Mei Tanaka', role: 'Incident Response Lead', sprite: 'nancy', x: 360, y: 610 },
  theo: { name: 'Theo Brandt', role: 'Threat Intelligence', sprite: 'ash', x: 760, y: 200 },
}

/** Roadmap for the full six-week program (weeks 2-6 ship in later releases). */
export const ROADMAP = [
  { week: 1, rank: 'SOC Trainee', title: 'Clock In', topics: 'SOC fundamentals, Windows & Sysmon logs, SPL, network logs, ATT&CK, alerting', status: 'available' },
  { week: 2, rank: 'SOC Analyst I', title: 'The Queue', topics: 'Email & phishing analysis, malware triage basics, Wazuh/Elastic as second SIEM, EDR concepts, false-positive tuning', status: 'planned' },
  { week: 3, rank: 'SOC Analyst I', title: 'Identity Under Fire', topics: 'Active Directory attacks (Kerberoasting, AS-REP, DCSync, pass-the-hash), Azure AD / Entra sign-in logs, MFA fatigue', status: 'planned' },
  { week: 4, rank: 'SOC Analyst II', title: 'Deep Dive', topics: 'Incident response process (NIST 800-61), memory & disk triage, PCAP with Wireshark/Zeek, Linux logs, web server attacks', status: 'planned' },
  { week: 5, rank: 'SOC Analyst II', title: 'Hunt & Detect', topics: 'Threat hunting methodology, Sigma rules, detection engineering, threat intel (MISP, STIX), cloud logs (AWS CloudTrail)', status: 'planned' },
  { week: 6, rank: 'Incident Responder', title: 'On Call', topics: 'Ransomware tabletop, full-scope capstone incident across all data, executive reporting, interview prep', status: 'planned' },
]
