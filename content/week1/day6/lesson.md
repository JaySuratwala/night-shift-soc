# Day 6 - Write It Down, Wire It Up

> **Today:** 40 min reading · 70 min tickets · 10 min quiz

An investigation nobody can read didn't happen. Today covers the **frameworks** the whole industry uses to describe attacks, how to **write** an escalation that an IR lead can act on in 60 seconds, and how to turn your hunting searches into **alerts** so the next attack gets caught automatically.

---

## 1. MITRE ATT&CK

[ATT&CK](https://attack.mitre.org/) is a public knowledge base of real attacker behaviour, organised as:

- **Tactics**: the attacker's *goal* at a step (the "why"): Initial Access, Execution, Persistence, Privilege Escalation, Defense Evasion, Credential Access, Discovery, Lateral Movement, Collection, Command and Control, Exfiltration, Impact.
- **Techniques / sub-techniques**: *how* they achieve it, with IDs like `T1059.001`.

Techniques you met this week:

| What you saw | Technique | ID |
|---|---|---|
| RDP password guessing (NSS-1101) | Brute Force: Password Guessing | **T1110.001** |
| One password, many accounts (NSS-1102) | Brute Force: Password Spraying | **T1110.003** |
| Malicious .docm in email (NSS-1201) | Phishing: Spearphishing Attachment | **T1566.001** |
| Hidden encoded PowerShell | Command and Scripting Interpreter: PowerShell | **T1059.001** |
| Run key `OneDriveUpdate` | Boot or Logon Autostart: Registry Run Keys | **T1547.001** |
| HTTPS/HTTP beacon (NSS-1401, NSS-1302) | Application Layer Protocol: Web Protocols | **T1071.001** |
| DNS TXT tunnelling (NSS-1402) | Application Layer Protocol: DNS | **T1071.004** |
| Valid stolen account used to log in | Valid Accounts | **T1078** |
| New account + admin group | Create Account / Account Manipulation | **T1136 / T1098** |
| PsExec to another server | Remote Services: SMB/Admin Shares + System Services: Service Execution | **T1021.002 / T1569.002** |
| Zipping data before theft | Archive Collected Data: Archive via Utility | **T1560.001** |
| Upload to cloud storage | Exfiltration Over Web Service: to Cloud Storage | **T1567.002** |

Why it matters: putting ATT&CK IDs in your notes lets IR, intel and detection engineering speak the same language, and lets the SOC measure **coverage** (which techniques do we have detections for?).

## 2. Cyber Kill Chain and the Pyramid of Pain

**Lockheed Martin Cyber Kill Chain**, a simpler, linear model:
Reconnaissance → Weaponization → Delivery → Exploitation → Installation → Command & Control → Actions on Objectives.
Useful for explaining to non-technical people *how far* an attacker got. NSS-1201 reached **C2**; the exam scenario reaches **Actions on Objectives**.

**Pyramid of Pain** (David Bianco), how much it hurts the attacker when you block each indicator type:

```
          ▲  TTPs                 ← tough!  (behaviour: "Office spawns PowerShell")
         ▲▲  Tools                ← challenging
        ▲▲▲  Network/Host Artifacts  ← annoying
       ▲▲▲▲  Domain Names         ← simple
      ▲▲▲▲▲  IP Addresses         ← easy
     ▲▲▲▲▲▲  Hash Values          ← trivial (recompile = new hash)
```

**Lesson:** block the IOCs (hashes, IPs, domains) for quick wins, but write **behavioural** detections (TTPs) for durable ones. The alert you build today detects behaviour, not an IP.

**IOC vs IOA:** an *Indicator of Compromise* is evidence something happened (a hash, an IP). An *Indicator of Attack* is behaviour in progress (Word spawning PowerShell).

---

## 3. Severity: how bad is it?

Halcyon's severity matrix (also in the binder):

| | **Low impact** (one non-critical asset, no data) | **Medium impact** (user account/workstation, limited data) | **High impact** (server, admin account, sensitive data, multiple hosts) |
|---|---|---|---|
| **Confirmed / in progress** | Medium | High | **Critical** |
| **Likely** | Low | Medium | High |
| **Possible / attempt failed** | Low | Low | Medium |

Severity is about **impact × confidence**. Priority (P1-P4) is about **urgency to act**. They usually move together but aren't the same thing.

## 4. When to escalate

Escalate to L2/IR when **any** of these is true:
- Confirmed malicious activity on a host or account (TP with impact)
- Successful authentication by an attacker
- Malware execution, persistence or C2
- Data may have left the company
- Privileged accounts, domain controllers or critical servers are involved
- You're unsure and it could be serious. **Escalating with good notes is never wrong; sitting on a P1 is.**

Don't escalate: confirmed BTP/FP with a documented reason, attempts that clearly failed with no follow-on activity (block, note, close), duplicates of an open incident (link them instead).

---

## 5. The escalation note

IR leads read dozens of these. Make yours scannable. Use this structure:

```
SUMMARY:   One sentence. What happened, to what, how bad.
TIMELINE:  UTC timestamps, oldest first, one line each.
EVIDENCE:  Searches/events that prove it (hosts, users, IPs, hashes, defanged).
SCOPE:     What's affected, what you checked and found clean.
ATT&CK:    Technique IDs.
ACTIONS:   What you did / what you recommend (contain, block, reset, hunt).
```

Example (NSS-1201, compressed):

> **SUMMARY:** FIN-WS07 (m.chen) compromised via macro document; implant with Run-key persistence beaconing to C2. **High.**
> **TIMELINE (UTC 2026-03-05):** 09:41:10 Outlook saves Invoice_March_4471.docm · 09:41:52 WINWORD → cmd → powershell -enc (downloads hxxp://198.51.100[.]88/a.ps1) · 09:42:05 drops updater.exe in AppData\Roaming\Microsoft · 09:42:09 Run value OneDriveUpdate · 09:42-10:30 beacons to 203.0.113[.]140:443 (cdn-sync[.]example) every ~2 min.
> **EVIDENCE:** Sysmon EID 1/3/11/13 on FIN-WS07; SHA256 4C4C5EEB…227B.
> **SCOPE:** Hash not seen on other hosts (searched index=sysmon). Domain also contacted by OPS-WS12 (see NSS-1401).
> **ATT&CK:** T1566.001, T1059.001, T1547.001, T1071.001.
> **ACTIONS:** Recommend isolate FIN-WS07, reset m.chen, block IP/domain, purge email from all mailboxes.

Things that get notes bounced back: no timestamps, no time zone, "suspicious activity observed" with no specifics, live (un-defanged) URLs, and guesses stated as facts. Write *"likely"* when it is likely.

---

## 6. From search to alert

A **Splunk alert** is a saved search on a **schedule** with a **trigger condition** and **actions**.

1. Write and test the search over All time. It should return **only** what you want to be woken up for.
2. **Save As → Alert**.
3. **Alert type:** *Scheduled*, e.g. **Run on Cron Schedule** `*/15 * * * *`, time range *last 15 minutes*. (For the lab, any schedule works; the grader re-runs your search over All time.)
4. **Trigger:** *Number of results > 0*. **Trigger:** *For each result* if each hit is its own case.
5. **Action:** *Add to Triggered Alerts* (minimum, so it's visible in Activity → Triggered Alerts). In production you'd also send to the ticketing system / SOAR.

Good detection habits:
- **Detect behaviour** (parent-child, flags), not single IOCs.
- **Test for false positives** against a week of normal data before enabling.
- **Document**: what it detects, ATT&CK ID, how to triage. Your future teammates will thank you.
- **Throttle** noisy alerts (suppress repeats for the same host for N minutes).

---

## 7. Shift handover

At the end of every shift, hand over: open incidents and their state, anything waiting on someone, rules that were noisy, and what to watch. One of today's tickets asks you to write one.

---

## Today's tickets

- **NSS-1501** Map the week to MITRE ATT&CK
- **NSS-1502** Build the "Office spawning shell" detection (lab check: real alert)
- **NSS-1503** Write the shift handover

After the quiz, you're cleared for the **Solo Shift**: the Week 1 timed exam.
