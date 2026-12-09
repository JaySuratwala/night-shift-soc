#!/usr/bin/env node
/**
 * Exercises every grader lab check with a reference solution, plus a few
 * wrong solutions that must FAIL. Creates saved searches through the Splunk
 * REST API, asks the grader to check them, then deletes them again.
 * Run inside the grader container (see verify-lab.mjs).
 */
import https from 'node:https'
import http from 'node:http'

const S = process.env.SPLUNK_URL || 'https://splunk:8089'
const auth = 'Basic ' + Buffer.from(`admin:${process.env.SPLUNK_PASSWORD || 'NightShift2026!'}`).toString('base64')
const agent = new https.Agent({ rejectUnauthorized: false })

const rest = (method, path, form) =>
  new Promise((res, rej) => {
    const body = form ? new URLSearchParams(form).toString() : undefined
    const r = https.request(`${S}${path}`, { method, agent, headers: { Authorization: auth, ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) } }, (x) => {
      let d = ''
      x.on('data', (c) => (d += c))
      x.on('end', () => res({ status: x.statusCode, body: d }))
    })
    r.on('error', rej)
    r.end(body)
  })
const check = (id) =>
  new Promise((res) => {
    const r = http.request(`http://localhost:7600/api/check/${id}`, { method: 'POST' }, (x) => {
      let d = ''
      x.on('data', (c) => (d += c))
      x.on('end', () => res(JSON.parse(d)))
    })
    r.end()
  })

const SS = '/servicesNS/admin/search/saved/searches'
async function save(name, search, extra = {}) {
  await rest('DELETE', `${SS}/${encodeURIComponent(name)}`)
  const r = await rest('POST', SS, { name, search, 'dispatch.earliest_time': '0', ...extra })
  if (r.status >= 300) throw new Error(`create ${name}: ${r.status} ${r.body.slice(0, 200)}`)
}
const del = (name) => rest('DELETE', `${SS}/${encodeURIComponent(name)}`)

const cases = [
  // [check id, saved search name, SPL, extra, expected pass]
  ['d2-external-failures', 'NSS - External Logon Failures', 'index=wineventlog EventCode=4625 NOT IpAddress=10.* | stats count by IpAddress | sort - count', {}, true],
  ['d2-external-failures', 'NSS - External Logon Failures', 'index=wineventlog EventCode=4625 | stats count by IpAddress | sort - count', {}, false],
  ['d3-encoded-powershell', 'NSS - Encoded PowerShell', 'index=sysmon EventID=1 Image="*\\\\powershell.exe" (CommandLine="* -enc *" OR CommandLine="*-EncodedCommand*") | table _time host User ParentImage CommandLine', {}, true],
  ['d3-encoded-powershell', 'NSS - Encoded PowerShell', 'index=sysmon EventID=1 Image="*\\\\powershell.exe" | table _time host User ParentImage CommandLine', {}, false],
  ['d4-failed-by-source', 'NSS - Failed Logons by Source', 'index=wineventlog EventCode=4625 | stats count by IpAddress | sort - count', {}, true],
  ['d5-beacon-hunt', 'NSS - Beacon Hunt', 'index=network sourcetype=nss:firewall action=allow NOT dst=10.* | sort 0 _time | streamstats current=f last(_time) as prev by src dst | eval gap=_time-prev | stats count avg(gap) as avg_gap stdev(gap) as jitter avg(bytes_out) as avg_out by src dst dpt | where count > 100 AND jitter < 10 | sort - count', {}, true],
  [
    'd6-office-shell-alert',
    'NSS - Office Spawning Shell',
    'index=sysmon EventID=1 ParentImage IN ("*\\\\WINWORD.EXE","*\\\\EXCEL.EXE","*\\\\POWERPNT.EXE","*\\\\OUTLOOK.EXE") Image IN ("*\\\\cmd.exe","*\\\\powershell.exe","*\\\\wscript.exe","*\\\\cscript.exe","*\\\\mshta.exe") | table _time host User ParentImage Image CommandLine',
    { is_scheduled: '1', cron_schedule: '*/15 * * * *', 'dispatch.earliest_time': '-15m', alert_type: 'number of events', alert_comparator: 'greater than', alert_threshold: '0', 'alert.track': '1' },
    true,
  ],
  [
    'd6-office-shell-alert',
    'NSS - Office Spawning Shell',
    'index=sysmon EventID=1 ParentImage IN ("*\\\\WINWORD.EXE","*\\\\EXCEL.EXE") Image IN ("*\\\\cmd.exe","*\\\\powershell.exe") | table _time host ParentImage Image',
    {},
    false,
  ],
]

let bad = 0
for (const [id, name, spl, extra, expect] of cases) {
  await save(name, spl, extra)
  const r = await check(id)
  const ok = r.pass === expect
  if (!ok) bad++
  console.log(`${ok ? 'OK  ' : 'BAD '} ${id} expect=${expect ? 'pass' : 'fail'} got=${r.pass ? 'pass' : 'fail'}`)
  for (const d of r.details) console.log(`        ${d.ok ? '✓' : '✗'} ${d.msg}`)
}
// missing saved search must fail cleanly
for (const n of new Set(cases.map((c) => c[1]))) await del(n)
const miss = await check('d4-failed-by-source')
console.log(`${miss.pass ? 'BAD ' : 'OK  '} missing saved search -> ${miss.details[0].msg}`)
if (miss.pass) bad++
console.log(bad ? `\n${bad} unexpected result(s)` : '\nall lab checks behave as expected')
process.exit(bad ? 1 : 0)
