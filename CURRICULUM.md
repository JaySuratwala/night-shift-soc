# Curriculum: Trainee to Incident Responder in 6 weeks

**Format:** 6 weeks × 7 days × ~2 hours. Days 1-6 each have a lesson (30-40 min), 2-4 tickets worked in a real SIEM (60-75 min) and a timed quiz (8-10 min). Day 7 of each week is a timed practical exam that gates promotion.

**Target outcome:** someone who can work an L1/L2 queue independently. They can triage and scope Windows, endpoint, network, email, identity and cloud alerts, write escalation notes an IR lead can act on, build and tune detections, and run a structured incident response, at an intermediate level.

Status: ✅ shipped · 🛠 planned (contributions welcome)

---

## ✅ Week 1: Trainee · "Clock In"
SIEM: Splunk · Data: Windows Security, Sysmon, firewall, DNS, Squid proxy

| Day | Topic | Key skills | Tickets |
|---|---|---|---|
| 1 | Clock In | SOC tiers, alert lifecycle, TP/BTP/FP/FN, CIA, SLAs, Splunk UI | Lab bring-up · svc_print stale credential (BTP) |
| 2 | Who Logged In? | 4624/4625/4672/4720/4724/4728/4732/4740, logon types, NLA, SubStatus, brute force vs. spray | RDP brute force → compromise · password spray · approved admin account (BTP) |
| 3 | Eyes on the Endpoint | Sysmon 1/3/11/13/22, process trees, GUIDs, LOLBins, `-enc` decoding (CyberChef), Run-key persistence, hashes | Maldoc → PowerShell → implant · certutil from internal repo (BTP) |
| 4 | Speak SPL | stats/eval/where/timechart/bin/rex/lookup, stacking | Failed-logon report · IE6-UA bot via rex · backup top talker (BTP) |
| 5 | Follow the Wire | Ports, NAT/proxy, beaconing (interval + jitter), DNS tunnelling, scanning, defanging | C2 beacon · DNS TXT exfil · authorized vuln scan (BTP) |
| 6 | Write It Down, Wire It Up | ATT&CK, Kill Chain, Pyramid of Pain, severity matrix, escalation notes, scheduled alerts, handover | ATT&CK mapping · real Splunk alert (graded) · shift handover |
| 7 | **Solo Shift (90 min)** | Full chain: credential phishing → valid account RDP → PsExec → 7-Zip staging → rclone exfil → new Domain Admin | → **SOC Analyst I** |

## 🛠 Week 2: SOC Analyst I · "The Queue"
SIEM: Splunk + **Wazuh** (second SIEM, so the skills transfer) · Data: + email gateway, M365 message trace, EDR alerts

| Day | Topic |
|---|---|
| 1 | Email anatomy: headers, SPF/DKIM/DMARC, Received chains, look-alike domains |
| 2 | Phishing triage at scale: URL/attachment analysis (sandbox reports, URLscan-style), purge & block workflow |
| 3 | Malware triage basics: static indicators, strings, PE metadata, sandbox report reading, YARA intro |
| 4 | EDR concepts: alert types, process isolation, response actions; reading EDR telemetry |
| 5 | Wazuh: rules, decoders, agent data. Re-investigate a Week 1 incident in a different SIEM |
| 6 | False-positive tuning and alert fatigue: suppression, allow-lists, risk-based alerting |
| 7 | Exam: phishing campaign hitting 30 mailboxes, 3 clicks, 1 execution, with a time limit |

## 🛠 Week 3: SOC Analyst I · "Identity Under Fire"
Data: + Kerberos detail, Entra ID (Azure AD) sign-in/audit logs, MFA logs

| Day | Topic |
|---|---|
| 1 | Active Directory for analysts: objects, groups, GPOs, tiering, privileged groups |
| 2 | Kerberoasting & AS-REP roasting (4769 RC4, 4768 without pre-auth) |
| 3 | Pass-the-hash / pass-the-ticket, overpass-the-hash, NTLM relay indicators |
| 4 | DCSync, DCShadow, golden/silver tickets: what you can and can't see |
| 5 | Cloud identity: impossible travel, MFA fatigue, OAuth consent phishing, conditional access |
| 6 | Lateral movement detection: WMI, WinRM, PsExec, RDP chains; graphing who-logged-in-where |
| 7 | Exam: hybrid identity compromise from Entra sign-in to on-prem domain admin |

## 🛠 Week 4: SOC Analyst II · "Deep Dive"
Data: + PCAP/Zeek, Linux auth/auditd, web server logs, memory snapshots

| Day | Topic |
|---|---|
| 1 | Incident response lifecycle (NIST SP 800-61): preparation → lessons learned, roles, comms |
| 2 | Network forensics: Wireshark and Zeek (conn/http/dns/ssl logs), JA3/JA4 |
| 3 | Linux for analysts: auth.log, auditd, cron/systemd persistence, SSH brute force, reverse shells |
| 4 | Web attacks: SQLi, path traversal, web shells in access logs; WAF events |
| 5 | Host triage: memory (Volatility basics), Windows artefacts (Prefetch, Amcache, ShimCache, $MFT timeline) |
| 6 | Containment & eradication decisions; evidence handling and chain of custody |
| 7 | Exam: public web server compromise → Linux persistence → pivot to Windows |

## 🛠 Week 5: SOC Analyst II · "Hunt & Detect"
Data: + AWS CloudTrail, threat intel feeds

| Day | Topic |
|---|---|
| 1 | Threat hunting methodology: hypotheses, ATT&CK-driven hunts, PEAK/TaHiTI |
| 2 | Detection engineering: Sigma rules, testing, coverage mapping (ATT&CK Navigator) |
| 3 | Threat intelligence: IOC lifecycle, STIX/TAXII, MISP, intel-driven detection |
| 4 | Cloud security monitoring: AWS CloudTrail, IAM abuse, S3 exposure, GuardDuty-style findings |
| 5 | Purple teaming: Atomic Red Team style tests against your own detections |
| 6 | Metrics: MTTD/MTTR, coverage, alert quality; writing a detection-gap report |
| 7 | Exam: hunt with no alerts. Find the false negatives an attacker left over 30 days |

## 🛠 Week 6: Incident Responder · "On Call"

| Day | Topic |
|---|---|
| 1 | Ransomware anatomy: initial access brokers, pre-encryption signals, shadow copy deletion |
| 2 | Tabletop: run a ransomware incident with business decisions and comms |
| 3 | Executive reporting: impact statements, timelines, root cause, recommendations |
| 4 | Capstone day 1: multi-stage incident across every data source |
| 5 | Capstone day 2: scoping, containment plan, final report |
| 6 | Career: CV bullet points from your ticket history, interview drills (TP/BTP questions, "walk me through an investigation"), cert roadmap (BTL1, CySA+, SC-200, GCIH) |
| 7 | Final exam: 3-hour on-call shift → **Incident Responder** |
