#!/usr/bin/env node
/**
 * End-to-end check: answers every Week 1 question with real SPL against the lab
 * Splunk and compares with tools/.answer-key.json. Proves each answer is
 * discoverable the way a learner would find it (field extractions, timestamps,
 * host rewrite, lookups).
 *
 * Run inside the grader container (it can reach https://splunk:8089):
 *   docker compose cp tools/verify-lab.mjs nightshift:/app/verify-lab.mjs
 *   docker compose cp tools/.answer-key.json nightshift:/app/answer-key.json
 *   docker compose exec nightshift node verify-lab.mjs
 */
import https from 'node:https'
import fs from 'node:fs'

const URL_ = process.env.SPLUNK_URL || 'https://splunk:8089'
const auth = 'Basic ' + Buffer.from(`${process.env.SPLUNK_USER || 'admin'}:${process.env.SPLUNK_PASSWORD || 'NightShift2026!'}`).toString('base64')
const key = JSON.parse(fs.readFileSync(process.argv[2] || 'answer-key.json', 'utf8'))
const agent = new https.Agent({ rejectUnauthorized: false })

function search(spl) {
  const body = new URLSearchParams({ search: spl.trim().startsWith('|') ? spl : `search ${spl}`, earliest_time: '0', latest_time: 'now', output_mode: 'json' }).toString()
  return new Promise((res, rej) => {
    const r = https.request(`${URL_}/services/search/jobs/export`, { method: 'POST', agent, headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded' } }, (resp) => {
      let d = ''
      resp.on('data', (c) => (d += c))
      resp.on('end', () => res(d.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((o) => o.result).map((o) => o.result)))
    })
    r.on('error', rej)
    r.end(body)
  })
}
const first = async (spl, f) => {
  const rows = await search(spl)
  return rows[0]?.[f]
}

const T = {
  'd1.win_events': () => first('index=wineventlog | stats count', 'count'),
  'd1.sysmon_hosts': () => first('index=sysmon | stats dc(host) as n', 'n'),
  'd1.network_other_sourcetype': () => first('index=network sourcetype!=nss:firewall | stats count by sourcetype', 'sourcetype'),
  's1.source_host': async () => {
    const ip = await first('index=wineventlog EventCode=4625 TargetUserName=svc_print | stats count by IpAddress | sort - count', 'IpAddress')
    return first(`| inputlookup nss_assets | search ip="${ip}"`, 'host')
  },
  's1.source_ip': () => first('index=wineventlog EventCode=4625 TargetUserName=svc_print | stats count by IpAddress | sort - count', 'IpAddress'),
  's1.substatus': () => first('index=wineventlog EventCode=4625 TargetUserName=svc_print | stats count by SubStatus', 'SubStatus'),
  's1.reset_by': () => first('index=wineventlog TargetUserName=svc_print EventCode=4724 | table SubjectUserName', 'SubjectUserName'),
  's1.reset_eventcode': () => first('index=wineventlog TargetUserName=svc_print | sort 0 _time | head 1 | table EventCode', 'EventCode'),
  's1.lockouts_day0': () => first('index=wineventlog EventCode=4740 TargetUserName=svc_print earliest="03/02/2026:00:00:00" latest="03/03/2026:00:00:00" | stats count', 'count'),
  's2.attacker_ip': () => first('index=wineventlog EventCode=4625 host=JMP-01 earliest="03/03/2026:00:00:00" latest="03/04/2026:00:00:00" | stats count by IpAddress | sort - count', 'IpAddress'),
  's2.failed_count': () => first('index=wineventlog EventCode=4625 IpAddress=203.0.113.77 | stats count', 'count'),
  's2.compromised_user': () => first('index=wineventlog EventCode=4624 IpAddress=203.0.113.77 | stats count by TargetUserName', 'TargetUserName'),
  's2.success_logon_type': () => first('index=wineventlog EventCode=4624 IpAddress=203.0.113.77 LogonType=10 | table LogonType', 'LogonType'),
  's2.success_time': () => first('index=wineventlog EventCode=4624 IpAddress=203.0.113.77 LogonType=10 | eval t=strftime(_time,"%H:%M:%S") | table t', 't'),
  's2.first_recon_cmd': () => first('index=sysmon host=JMP-01 EventID=1 User="*a.ferreira" | sort 0 _time | head 1 | table CommandLine', 'CommandLine'),
  's3.attacker_ip': () => first('index=wineventlog EventCode=4625 | stats dc(TargetUserName) as users by IpAddress | sort - users', 'IpAddress'),
  's3.distinct_users': () => first('index=wineventlog EventCode=4625 IpAddress=198.51.100.23 | stats dc(TargetUserName) as n', 'n'),
  's3.nonexistent_users': () => first('index=wineventlog EventCode=4625 IpAddress=198.51.100.23 SubStatus=0xC0000064 | stats dc(TargetUserName) as n', 'n'),
  's3.auth_package': () => first('index=wineventlog EventCode=4625 IpAddress=198.51.100.23 | stats count by AuthenticationPackageName', 'AuthenticationPackageName'),
  's4.eventcode_create': () => first('index=wineventlog TargetUserName=helpdesk_tmp | sort 0 _time | head 1 | table EventCode', 'EventCode'),
  's4.created_by': () => first('index=wineventlog EventCode=4720 TargetUserName=helpdesk_tmp | table SubjectUserName', 'SubjectUserName'),
  's4.group': () => first('index=wineventlog EventCode=4732 MemberName="*helpdesk_tmp*" | table TargetUserName', 'TargetUserName'),
  's5.office_app': async () => (await first('index=sysmon host=FIN-WS07 EventID=1 Image="*\\\\cmd.exe" ParentImage="*Office16*" | table ParentImage', 'ParentImage'))?.split('\\').pop(),
  's5.document': async () => (await first('index=sysmon host=FIN-WS07 EventID=11 TargetFilename="*.docm" | table TargetFilename', 'TargetFilename'))?.split('\\').pop(),
  's5.parent_of_powershell': async () => (await first('index=sysmon host=FIN-WS07 EventID=1 Image="*\\\\powershell.exe" CommandLine="*-enc*" | table ParentImage', 'ParentImage'))?.split('\\').pop(),
  's5.download_url': async () => {
    const cl = await first('index=sysmon host=FIN-WS07 EventID=1 Image="*\\\\powershell.exe" CommandLine="*-enc*" | table CommandLine', 'CommandLine')
    const b64 = cl.split(' ').pop()
    return /'(http[^']+)'/.exec(Buffer.from(b64, 'base64').toString('utf16le'))?.[1]
  },
  's5.dropped_file': () => first('index=sysmon host=FIN-WS07 EventID=11 Image="*\\\\powershell.exe" | table TargetFilename', 'TargetFilename'),
  's5.persistence_value': async () => (await first('index=sysmon host=FIN-WS07 EventID=13 TargetObject="*\\\\Run\\\\*" | table TargetObject', 'TargetObject'))?.split('\\').pop(),
  's5.sha256': async () => (await first('index=sysmon host=FIN-WS07 EventID=1 Image="*updater.exe" | table Hashes', 'Hashes'))?.replace('SHA256=', ''),
  's5.c2_ip': () => first('index=sysmon host=FIN-WS07 EventID=3 Image="*updater.exe" | stats count by DestinationIp', 'DestinationIp'),
  's6.user': async () => (await first('index=sysmon EventID=1 Image="*\\\\certutil.exe" | table User', 'User'))?.split('\\').pop(),
  's6.domain': async () => /https?:\/\/([^/]+)/.exec(await first('index=sysmon EventID=1 Image="*\\\\certutil.exe" | table CommandLine', 'CommandLine'))?.[1],
  's6.dest_ip': () => first('index=network sourcetype=nss:dns query=sw.halcyon.local | stats count by answer', 'answer'),
  's7.host': async () => {
    const ip = await first('index=network sourcetype=nss:firewall dst=203.0.113.140 earliest="03/06/2026:00:00:00" latest="03/07/2026:00:00:00" | stats count by src | sort - count', 'src')
    return first(`| inputlookup nss_assets | search ip="${ip}"`, 'host')
  },
  's7.interval': async () => Math.round(Number(await first('index=network sourcetype=nss:firewall src=10.20.2.62 dst=203.0.113.140 | sort 0 _time | streamstats current=f last(_time) as prev | eval gap=_time-prev | stats avg(gap) as g', 'g'))),
  's7.connections': () => first('index=network sourcetype=nss:firewall src=10.20.2.62 dst=203.0.113.140 | stats count', 'count'),
  's7.domain': () => first('index=network sourcetype=nss:dns answer=203.0.113.140 src_ip=10.20.2.62 | stats count by query', 'query'),
  's7.process': async () => (await first('index=sysmon host=OPS-WS12 EventID=3 DestinationIp=203.0.113.140 | stats count by Image', 'Image'))?.split('\\').pop(),
  's8.host': async () => {
    const ip = await first('index=network sourcetype=nss:dns | rex field=query "(?<parent>[^.]+\\.[^.]+)$" | stats dc(query) as u by src_ip parent | sort - u', 'src_ip')
    return first(`| inputlookup nss_assets | search ip="${ip}"`, 'host')
  },
  's8.qtype': () => first('index=network sourcetype=nss:dns src_ip=10.20.3.33 query="*cloudmetrics*" | stats count by qtype', 'qtype'),
  's8.domain': () => first('index=network sourcetype=nss:dns src_ip=10.20.3.33 | rex field=query "(?<parent>[^.]+\\.[^.]+)$" | stats dc(query) as u by parent | sort - u', 'parent'),
  's8.queries': () => first('index=network sourcetype=nss:dns src_ip=10.20.3.33 query="*.cloudmetrics.example" | stats count', 'count'),
  's9.scanner_ip': () => first('index=network sourcetype=nss:firewall src=10.* | stats dc(dpt) as p dc(dst) as h by src | sort - p', 'src'),
  's9.distinct_ports': () => first('index=network sourcetype=nss:firewall src=10.10.5.50 | stats dc(dpt) as p', 'p'),
  's9.host': () => first('| inputlookup nss_assets | search ip=10.10.5.50', 'host'),
  's9.owner': () => first('| inputlookup nss_assets | search ip=10.10.5.50', 'owner'),
  's10.client_ip': () => first('index=proxy "MSIE 6.0" | rex "^\\S+\\s+\\d+\\s(?<client>\\S+)" | stats count by client', 'client'),
  's10.user': () => first('index=proxy "MSIE 6.0" | rex "^\\S+\\s+\\d+\\s(?<client>\\S+)\\s\\S+\\s\\d+\\s\\S+\\s(?<url>\\S+)\\s(?<user>\\S+)" | stats count by user', 'user'),
  's10.uri_path': () => first('index=proxy "MSIE 6.0" | rex "\\s(?<method>[A-Z]+)\\shttps?://[^/]+(?<path>/\\S*)" | stats count by path', 'path'),
  's10.requests': () => first('index=proxy "MSIE 6.0" | stats count', 'count'),
  'd4.peak_hour': () => first('index=wineventlog EventCode=4625 earliest="03/03/2026:00:00:00" latest="03/04/2026:00:00:00" | eval h=strftime(_time,"%H") | stats count by h | sort - count', 'h'),
  'd4.top_failed_src': () => first('index=wineventlog EventCode=4625 | stats count by IpAddress | sort - count', 'IpAddress'),
  'd4.top_talker_ip': () => first('index=network sourcetype=nss:firewall | stats sum(bytes_out) as o by src | sort - o', 'src'),
  'd4.top_talker_host': () => first('index=network sourcetype=nss:firewall | stats sum(bytes_out) as o by src | sort - o | head 1 | lookup nss_assets ip as src OUTPUT host', 'host'),
  'exam.phish_domain': async () => /https?:\/\/([^/]+)/.exec((await first('index=proxy earliest="03/08/2026:00:00:00" " POST " k.osei | table _raw', '_raw')) || '')?.[1],
  'exam.attacker_ip': () => first('index=wineventlog EventCode=4624 TargetUserName=k.osei NOT IpAddress=10.* | stats count by IpAddress', 'IpAddress'),
  'exam.logon_type': () => first('index=wineventlog EventCode=4624 IpAddress=203.0.113.200 LogonType=10 | table LogonType', 'LogonType'),
  'exam.lateral_host': () => first('index=wineventlog EventCode=4624 TargetUserName=k.osei IpAddress=10.10.1.20 | stats count by host', 'host'),
  'exam.service_name': () => first('index=wineventlog EventCode=7045 host=FS01 | table ServiceName', 'ServiceName'),
  'exam.archive': () => first('index=sysmon host=FS01 EventID=11 TargetFilename="*.7z" | table TargetFilename', 'TargetFilename'),
  'exam.archive_password': async () => / -p(\S+)/.exec(await first('index=sysmon host=FS01 EventID=1 Image="*7z.exe" | table CommandLine', 'CommandLine'))?.[1],
  'exam.exfil_tool': async () => (await first('index=sysmon host=FS01 EventID=3 NOT DestinationIp=10.* | stats count by Image', 'Image'))?.split('\\').pop(),
  'exam.exfil_ip': () => first('index=sysmon host=FS01 EventID=3 NOT DestinationIp=10.* | stats count by DestinationIp', 'DestinationIp'),
  'exam.exfil_bytes': () => first('index=network sourcetype=nss:firewall dst=198.51.100.200 | stats sum(bytes_out) as b', 'b'),
  'exam.new_account': () => first('index=wineventlog EventCode=4720 earliest="03/08/2026:00:00:00" | table TargetUserName', 'TargetUserName'),
  'exam.new_group': () => first('index=wineventlog EventCode=4728 MemberName="*svc_backup2*" | table TargetUserName', 'TargetUserName'),
}

let pass = 0
let fail = 0
for (const [k, fn] of Object.entries(T)) {
  let got
  try {
    got = await fn()
  } catch (e) {
    got = `ERROR ${e.message}`
  }
  const want = key[k]
  const ok = String(got).toLowerCase() === String(want).toLowerCase() || (k === 'd4.peak_hour' && Number(got) === Number(want))
  ok ? pass++ : fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${k.padEnd(26)} got=${got}${ok ? '' : `  want=${want}`}`)
}
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
