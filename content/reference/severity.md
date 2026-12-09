# Severity & Escalation

## Severity matrix
| Confidence ↓ / Impact → | **Low** (one non-critical asset, no data) | **Medium** (user account / workstation, limited data) | **High** (server, admin account, sensitive data, multiple hosts) |
|---|---|---|---|
| **Confirmed / in progress** | Medium | High | **Critical** |
| **Likely** | Low | Medium | High |
| **Possible / failed attempt** | Low | Low | Medium |

## Priority & SLA
| Priority | When | Triage SLA |
|---|---|---|
| P1 | Active compromise likely, business impact | 30 min |
| P2 | Likely malicious, contained impact | 45 min |
| P3 | Suspicious, needs a look | 60 min |
| P4 | Informational / hygiene / tasks | 120 min |

## Classification
| | |
|---|---|
| **TP** | Rule fired, activity is malicious |
| **BTP** | Rule fired correctly, activity is authorized/harmless |
| **FP** | Rule fired on activity it shouldn't match (logic/data problem) |

## Escalate to IR when
- Confirmed malicious activity with impact
- Attacker authenticated successfully
- Malware execution, persistence, C2
- Possible data loss
- Privileged accounts, DCs or critical servers involved
- You're unsure and it could be serious

## Escalation note template
```
SUMMARY:   one sentence: what, where, how bad
TIMELINE:  UTC, oldest first
EVIDENCE:  events/searches; hosts, users, IPs, hashes (defanged)
SCOPE:     affected + checked-and-clean
ATT&CK:    technique IDs
ACTIONS:   done / recommended
```

## Contacts (fictional)
| Role | Who |
|---|---|
| SOC Manager | Dana Whitlock (d.whitlock) |
| Senior Analyst | Raf Okonkwo |
| Incident Response Lead | Mei Tanaka |
| Threat Intelligence | Theo Brandt |
| IT Support Lead | Joy Okafor (j.okafor) |
| Systems Administrator | Rui Silva (r.silva) |
