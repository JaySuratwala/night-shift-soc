# Day 1 - Clock In

> **Today (about 2 hours):** 35 min reading · 15 min lab setup · 60 min tickets · 10 min quiz

Welcome to the night shift at **Halcyon Freight**: 400 people, 30 trucks' worth of logistics software, one domain called `HALCYON`, and a Security Operations Center (SOC) of six. You are the newest trainee. By the end of this week you will work the alert queue on your own.

This binder is your SOP (standard operating procedure). Real SOCs run on documents like this. Read the lesson, then work the tickets in your queue.

---

## 1. What a SOC actually does

A SOC watches the company's systems for signs of attack and responds when it finds one. In practice that means four loops, running all day:

| Loop | What it means at Halcyon |
|---|---|
| **Monitor** | Logs from servers, workstations, the firewall, DNS and the web proxy flow into **Splunk**, our SIEM. Detection rules run against them. |
| **Triage** | When a rule fires it creates an **alert**. An analyst decides: real or not? How bad? |
| **Investigate** | For real alerts, find scope: which hosts, which accounts, what happened first, what happened next. |
| **Respond** | Contain (isolate a host, disable an account, block an IP), hand over to Incident Response, write it up. |

A **SIEM** (Security Information and Event Management) collects logs from many sources into one searchable place and runs detection searches on them. Splunk, Microsoft Sentinel, Elastic and Wazuh are common ones. The skills transfer: once you can investigate in one, the others are a syntax change.

### The tiers

| Role | Typical work |
|---|---|
| **L1 / Tier 1 analyst** | Triage the alert queue, gather facts, close false positives, escalate the real ones with good notes. *This week's target.* |
| **L2 / Tier 2 analyst** | Deep investigation, scoping, containment decisions, tuning noisy rules. |
| **L3 / Incident Response & Threat Hunting** | Major incidents, forensics, proactive hunts, detection engineering. |
| **SOC Manager** | Staffing, metrics, SLAs, reporting to leadership. |

Over the next six weeks you'll climb the same ladder: Trainee → Analyst I → Analyst II → Incident Responder.

---

## 2. The alert lifecycle

Every alert in your queue moves through the same states:

```
New ──► Assigned ──► Investigating ──► Resolved
                          │
                          └──► Escalated (to L2 / IR)
```

When you resolve an alert you must give it a **classification**. Learn these four precisely; interviews ask about them:

| Classification | Meaning | Example |
|---|---|---|
| **True Positive (TP)** | The rule fired, and the activity is malicious. | Brute force from the internet that ended in a successful login. |
| **Benign True Positive (BTP)** | The rule fired correctly on real activity, but the activity is authorized or harmless. | IT creates an admin account under an approved change ticket. |
| **False Positive (FP)** | The rule fired on something that doesn't match what it is meant to detect (bad logic, bad data). | A "PowerShell download" rule matching the word `download` in a file name. |
| **False Negative (FN)** | Malicious activity happened and **no** alert fired. You only find these by hunting. | The attacker's beacon that nobody wrote a rule for. |

> **Why BTP matters:** If you call authorized activity a "false positive", the detection engineer may "fix" a rule that was working. BTP says "the rule is fine; the context makes it OK".

### SLAs

Each alert has a **priority** and an **SLA** (service level agreement): the time you have to triage it.

| Priority | Meaning | Halcyon triage SLA |
|---|---|---|
| **P1** | Active compromise likely, business impact | 30 min |
| **P2** | Likely malicious, contained impact | 45 min |
| **P3** | Suspicious, needs a look | 60 min |
| **P4** | Informational / hygiene | 120 min |

In this game the SLA clock starts when you **assign** a ticket to yourself, and you can see it running. Beat it for bonus XP. Breaching it isn't game over; it goes on your record the way it would in a real shift report.

---

## 3. CIA: what we protect

Every incident damages at least one of these:

- **Confidentiality**: data seen by people who shouldn't (exfiltration, leaked credentials).
- **Integrity**: data or systems changed without authorization (tampered payments, malware installed).
- **Availability**: systems unavailable (ransomware, DDoS, locked-out accounts).

When you write an incident note, naming which one was hit makes the business impact obvious.

---

## 4. Halcyon's log sources (your data)

All of this lives in Splunk. Learn the **index** for each source. You will type these hundreds of times.

| Index | Sourcetype | What it contains | Where it comes from |
|---|---|---|---|
| `wineventlog` | `nss:wineventlog` | Windows **Security** (and System) event logs: logons, account changes, services | Domain controllers DC01/DC02 and servers (FS01, JMP-01, PRN-SRV01 ...) |
| `sysmon` | `nss:sysmon` | **Sysmon** endpoint telemetry: process starts, network connections, file and registry changes | All workstations and key servers |
| `network` | `nss:firewall` | Edge and internal **firewall** decisions with bytes in/out | fw01 |
| `network` | `nss:dns` | **DNS** queries seen by the internal DNS server | DC01 |
| `proxy` | `nss:proxy` | **Web proxy** access log (Squid format), raw text | PROXY01 |

You also get two **lookups** (tables Splunk can join against):

- `nss_assets`: every host, its IP, role, owner and criticality.
- `nss_identities`: every account, the person's name, department, title, and whether they're an admin.

```spl
| inputlookup nss_assets
```

> All lab timestamps are **UTC** and the data covers **2 to 8 March 2026**. Always set the Splunk time picker to **All time** (or that week). Forgetting the time range is the number-one reason a search "finds nothing".

---

## 5. Splunk in 15 minutes

Open Splunk at **http://localhost:8000** (user `admin`, password `NightShift2026!`). Go to **Search & Reporting**.

### Your first search

```spl
index=wineventlog
```

Set the time picker to **All time** and press Enter. Look at:

1. **The event count** above the timeline.
2. **The fields sidebar** on the left. Splunk has parsed the JSON into fields like `EventCode`, `TargetUserName`, `IpAddress`. Click a field to see its top values. This is the fastest way to get to know a dataset.
3. **host, source, sourcetype**: every event has these. `host` here is the Windows computer the event came from.

### The search pipeline

Splunk searches are a pipeline: each `|` passes results to the next command.

```spl
index=wineventlog EventCode=4625
| stats count by TargetUserName
| sort - count
```

Read it left to right: *take Windows events with code 4625 (failed logon), count them per username, sort biggest first.*

Five commands you need today:

| Command | Does | Example |
|---|---|---|
| `stats` | Aggregate (count, dc, sum, values) | `\| stats count by host` |
| `sort` | Order results (`-` = descending) | `\| sort - count` |
| `table` | Show only chosen fields | `\| table _time host EventCode` |
| `dc()` | Distinct count | `\| stats dc(host)` |
| `head` | First N results | `\| head 10` |

### Field values are case-sensitive; field names too

`EventCode=4625` works; `eventcode=4625` does not match the field. Values in a basic search are case-insensitive for text (`host=fin-ws07` matches `FIN-WS07`), but get into the habit of matching the data exactly.

---

## 6. How to work a ticket here

1. **Assign** the ticket (starts the SLA clock).
2. Read the alert and the brief. **Form a hypothesis**: what could explain this?
3. Investigate in Splunk. Answer the investigation questions (they're the facts an L2 would want).
4. Do the **lab check** if there is one. The grader inspects your real Splunk.
5. **Resolve**: classification, severity, escalate or not, and a short note: *what happened, the evidence, what you recommend*.

The grader checks your facts against the real data. A note that says "looked fine" with no evidence would fail a real review, and it fails here too.

---

## 7. Today's tickets

- **NSS-1001 Get your console working.** Bring the lab up and prove the data is there.
- **NSS-1002 Repeated failed logons: svc_print.** Your first real triage. Think about what *else* happened right before the failures started.

When both are resolved, take the Day 1 quiz.

**Key terms to remember:** SIEM, index, sourcetype, alert, triage, TP/BTP/FP/FN, SLA, CIA.
