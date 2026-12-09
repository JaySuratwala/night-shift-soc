// Client for the local grader service (grader/server.mjs).

/** Same origin when the game is served by the grader (docker), else the default local grader port. */
export const GRADER_URL: string =
  import.meta.env.VITE_GRADER_URL ?? (location.port === '7600' ? '' : 'http://localhost:7600')

let splunkWeb: string = import.meta.env.VITE_SPLUNK_WEB ?? 'http://localhost:8000'
/** Splunk Web URL; updated from the grader's /api/health (it knows the mapped port). */
export const getSplunkWeb = () => splunkWeb

export interface Health {
  grader: string
  splunkWeb?: string
  splunk: { reachable: boolean; version?: string; license?: string; error?: string }
  indexes: Record<string, { expected: number; actual: number }>
  ready: boolean
}

export interface CheckResult {
  pass: boolean
  details: { ok: boolean; msg: string }[]
}

export async function fetchHealth(): Promise<Health> {
  try {
    const r = await fetch(`${GRADER_URL}/api/health`)
    const h: Health = await r.json()
    if (h.splunkWeb && !import.meta.env.VITE_SPLUNK_WEB) splunkWeb = h.splunkWeb
    return h
  } catch {
    return {
      grader: 'down',
      splunk: { reachable: false, error: 'Grader not reachable. Start the lab with "docker compose up -d" (or "npm run grader" for development).' },
      indexes: {},
      ready: false,
    }
  }
}

export async function runCheck(id: string): Promise<CheckResult> {
  try {
    const r = await fetch(`${GRADER_URL}/api/check/${id}`, { method: 'POST' })
    return await r.json()
  } catch {
    return { pass: false, details: [{ ok: false, msg: 'Grader not reachable. Is the lab running? (docker compose up -d)' }] }
  }
}
