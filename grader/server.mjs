#!/usr/bin/env node
/**
 * Night Shift SOC grader.
 *
 * - Serves the built game (GAME_DIR, default ./public)
 * - GET  /api/health        Splunk reachability + per-index ingestion progress
 * - POST /api/check/:id     Checks real work the learner did in Splunk
 *                           (saved reports / alerts) via the Splunk REST API.
 *
 * No dependencies: Node >= 18.
 */
import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHECKS } from './checks.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 7600)
const HOST = process.env.HOST || '0.0.0.0'
const SPLUNK_URL = (process.env.SPLUNK_URL || 'https://localhost:8089').replace(/\/$/, '')
const SPLUNK_USER = process.env.SPLUNK_USER || 'admin'
const SPLUNK_PASSWORD = process.env.SPLUNK_PASSWORD || 'NightShift2026!'
const SPLUNK_WEB_URL = process.env.SPLUNK_WEB_URL || 'http://localhost:8000'
const GAME_DIR = path.resolve(process.env.GAME_DIR || path.join(HERE, 'public'))
const EXPECTED = JSON.parse(fs.readFileSync(path.join(HERE, 'expected.json'), 'utf8'))

// The lab Splunk uses a self-signed certificate on a local-only port.
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true })
const auth = 'Basic ' + Buffer.from(`${SPLUNK_USER}:${SPLUNK_PASSWORD}`).toString('base64')

function splunk(method, p, form, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const u = new URL(SPLUNK_URL + p)
    const body = form ? new URLSearchParams(form).toString() : undefined
    const req = (u.protocol === 'https:' ? https : http).request(
      u,
      {
        method,
        agent: u.protocol === 'https:' ? agent : undefined,
        headers: {
          Authorization: auth,
          ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) } : {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        let data = ''
        res.setEncoding('utf8')
        res.on('data', (c) => (data += c))
        res.on('end', () => resolve({ status: res.statusCode, body: data }))
      }
    )
    req.on('timeout', () => req.destroy(new Error('Splunk request timed out')))
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

/** Run a search to completion and return result rows. */
async function search(spl, { earliest = '0', latest = 'now', max = 1000 } = {}) {
  const q = /^\s*\|/.test(spl) ? spl : `search ${spl}`
  const r = await splunk('POST', '/services/search/jobs/export', {
    search: q,
    earliest_time: earliest,
    latest_time: latest,
    output_mode: 'json',
    count: String(max),
  })
  if (r.status === 401) throw new Error('Splunk rejected the lab credentials (check SPLUNK_PASSWORD).')
  if (r.status >= 400) throw new Error(`Splunk search failed (HTTP ${r.status}): ${extractMsg(r.body)}`)
  const rows = []
  const errors = []
  for (const line of r.body.split('\n')) {
    if (!line.trim()) continue
    let o
    try {
      o = JSON.parse(line)
    } catch {
      continue
    }
    if (o.result && o.preview === false) rows.push(o.result)
    else if (o.result && o.preview === undefined) rows.push(o.result)
    if (o.messages) for (const m of o.messages) if (m.type === 'FATAL' || m.type === 'ERROR') errors.push(m.text)
  }
  if (!rows.length && errors.length) throw new Error(`Search error: ${errors.join('; ')}`)
  return rows
}

function extractMsg(body) {
  try {
    const j = JSON.parse(body)
    return j.messages?.map((m) => m.text).join('; ') || body.slice(0, 200)
  } catch {
    const m = /<msg[^>]*>([^<]+)<\/msg>/.exec(body)
    return m ? m[1] : body.slice(0, 200)
  }
}

async function findSavedSearch(name) {
  const r = await splunk('GET', '/servicesNS/-/-/saved/searches?output_mode=json&count=0&f=search&f=is_scheduled&f=cron_schedule&f=alert_type&f=alert.track&f=actions&f=dispatch.earliest_time')
  if (r.status >= 400) throw new Error(`Could not list saved searches (HTTP ${r.status})`)
  const list = JSON.parse(r.body).entry || []
  const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ')
  return list.find((e) => norm(e.name) === norm(name))
}

async function health() {
  const out = { grader: 'ok', splunkWeb: SPLUNK_WEB_URL, splunk: { reachable: false }, indexes: {}, ready: false }
  try {
    const r = await splunk('GET', '/services/server/info?output_mode=json', undefined, 8000)
    if (r.status === 401) {
      out.splunk.error = 'Splunk is up but rejected the lab password.'
      return out
    }
    if (r.status >= 400) {
      out.splunk.error = `Splunk answered HTTP ${r.status}`
      return out
    }
    const info = JSON.parse(r.body).entry?.[0]?.content || {}
    out.splunk = { reachable: true, version: info.version, license: info.activeLicenseGroup }
    const rows = await search('| tstats count where index=wineventlog OR index=sysmon OR index=network OR index=proxy by index')
    const got = Object.fromEntries(rows.map((r) => [r.index, Number(r.count)]))
    let ready = true
    for (const [idx, expected] of Object.entries(EXPECTED.indexes)) {
      const actual = got[idx] || 0
      out.indexes[idx] = { expected, actual }
      if (actual < expected) ready = false
    }
    out.ready = ready
  } catch (e) {
    out.splunk.error = e.code === 'ECONNREFUSED' ? 'Cannot reach Splunk yet - is the lab running? (docker compose up -d)' : e.message
  }
  return out
}

const rowText = (row) =>
  Object.entries(row)
    .filter(([k]) => !k.startsWith('_') || k === '_raw')
    .map(([, v]) => (Array.isArray(v) ? v.join(' ') : String(v)))
    .join(' | ')
    .toLowerCase()

async function runCheck(id) {
  const spec = CHECKS[id]
  if (!spec) return { pass: false, details: [{ ok: false, msg: `Unknown check "${id}"` }] }
  const details = []
  const ok = (msg) => details.push({ ok: true, msg })
  const bad = (msg) => details.push({ ok: false, msg })

  if (spec.type === 'lab-ready') {
    const h = await health()
    if (!h.splunk.reachable) bad(h.splunk.error || 'Splunk not reachable')
    else ok(`Connected to Splunk ${h.splunk.version}`)
    for (const [idx, v] of Object.entries(h.indexes)) {
      if (v.actual >= v.expected) ok(`index=${idx}: ${v.actual} events`)
      else bad(`index=${idx}: ${v.actual}/${v.expected} events ingested (wait a minute and re-check)`)
    }
    return { pass: details.length > 1 && details.every((d) => d.ok), details }
  }

  // saved search based checks
  const ss = await findSavedSearch(spec.name)
  if (!ss) {
    bad(`No saved report/alert named "${spec.name}" found. Save it from Search & Reporting (Save As > Report or Alert) with exactly this name.`)
    return { pass: false, details }
  }
  ok(`Found saved search "${ss.name}" (app: ${ss.acl?.app})`)
  const c = ss.content || {}
  if (spec.mustBeScheduled) {
    if (String(c.is_scheduled) === '1' || c.is_scheduled === true) ok(`It is scheduled (cron: ${c.cron_schedule})`)
    else bad('It is not scheduled. Save it as an Alert with a schedule (e.g. Run on Cron Schedule */15 * * * *).')
  }
  if (spec.mustTrack) {
    if (String(c['alert.track']) === '1' || c['alert.track'] === true || /\S/.test(c.actions || '')) ok('It has an alert action (Add to Triggered Alerts or another action).')
    else bad('Add an alert action, e.g. "Add to Triggered Alerts", so the SOC actually sees it fire.')
  }
  const spl = c.search || ''
  if (spec.searchMustMatch) {
    for (const [re, hint] of spec.searchMustMatch) {
      if (new RegExp(re, 'i').test(spl)) ok(hint.ok)
      else bad(hint.bad)
    }
  }
  let rows = []
  try {
    rows = await search(spl, { earliest: '0', latest: 'now' })
  } catch (e) {
    bad(e.message)
    return { pass: false, details }
  }
  if (rows.length === 0) {
    bad('Your search returned 0 results over All time. Run it in Search & Reporting and compare with the ticket.')
    return { pass: false, details }
  }
  ok(`Search returned ${rows.length} row(s) over All time`)
  if (spec.maxRows && rows.length > spec.maxRows) bad(`Too noisy: ${rows.length} rows. A good analyst search here returns at most ${spec.maxRows}. Tighten the filter or aggregate with stats.`)
  if (spec.firstRowContainsAny) {
    const t = rowText(rows[0])
    if (spec.firstRowContainsAny.some((s) => t.includes(s.toLowerCase()))) ok('Top row is the expected entity')
    else bad(`The top row isn't what we expected (got: ${rowText(rows[0]).slice(0, 160)}). Did you sort descending?`)
  }
  if (spec.anyRowContainsAll) {
    const all = rows.map(rowText).join('\n')
    for (const s of spec.anyRowContainsAll) {
      if (all.includes(s.toLowerCase())) ok(`Results include ${s}`)
      else bad(`Results don't include the expected ${spec.redact ? 'entity' : s}.`)
    }
  }
  if (spec.noRowContains) {
    const all = rows.map(rowText).join('\n')
    for (const s of spec.noRowContains) {
      if (all.includes(s.toLowerCase())) bad(`Results include ${s}, which is a known benign source here. Exclude it.`)
      else ok(`Known benign noise (${s}) excluded`)
    }
  }
  if (spec.requireFields) {
    const keys = Object.keys(rows[0]).map((k) => k.toLowerCase())
    for (const f of spec.requireFields) {
      const alts = f.split('|')
      if (alts.some((a) => keys.includes(a.toLowerCase()))) ok(`Has a ${alts[0]} column`)
      else bad(`Missing a ${alts.join(' / ')} column in the output.`)
    }
  }
  return { pass: details.every((d) => d.ok), details }
}

// ---------------------------------------------------------------- http server
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.tmx': 'application/xml', '.md': 'text/markdown; charset=utf-8' }

function send(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' })
  res.end(body)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' })
      return res.end()
    }
    if (url.pathname === '/api/health') return send(res, 200, await health())
    const m = /^\/api\/check\/([\w-]+)$/.exec(url.pathname)
    if (m && req.method === 'POST') return send(res, 200, await runCheck(m[1]))
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' })

    // static game files
    let p = path.normalize(path.join(GAME_DIR, decodeURIComponent(url.pathname)))
    if (!p.startsWith(GAME_DIR)) return send(res, 403, { error: 'forbidden' })
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(GAME_DIR, 'index.html')
    if (!fs.existsSync(p)) {
      res.writeHead(200, { 'Content-Type': 'text/plain' })
      return res.end('Grader is running. The game is not built here - run "npm run dev" in /game, or use docker compose.')
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' })
    fs.createReadStream(p).pipe(res)
  } catch (e) {
    send(res, 500, { pass: false, error: e.message, details: [{ ok: false, msg: e.message }] })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`[night-shift] grader on http://localhost:${PORT}  ->  Splunk ${SPLUNK_URL}`)
})
