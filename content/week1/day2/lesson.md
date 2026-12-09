# Day 2 - Who Logged In?

> **Today:** 40 min reading · 70 min tickets · 10 min quiz

Most intrusions involve a **valid account** at some point: guessed, sprayed, phished or stolen. The Windows Security log is where accounts leave footprints. Today you learn to read it fluently.

---

## 1. Where logon events are written

A logon event is written **on the machine that was logged on to**, not the machine the user sat at.

- User at FIN-WS02 opens a share on **FS01** → the 4624 is on **FS01**, with `IpAddress` = FIN-WS02's IP.
- Someone RDPs into **JMP-01** → events on **JMP-01**.
- Domain authentication (Kerberos/NTLM validation) → events on the **domain controller** (DC01/DC02).

Halcyon forwards Security logs from **domain controllers and servers**. Workstation activity comes from Sysmon (Day 3). Knowing what you *don't* collect is part of the job.

---

## 2. The events you must know by heart

### Logon / logoff

| ID | Meaning | Key fields |
|---|---|---|
| **4624** | Successful logon | `TargetUserName`, `LogonType`, `IpAddress`, `WorkstationName`, `AuthenticationPackageName` |
| **4625** | Failed logon | same, plus `Status` / `SubStatus` (why it failed) |
| **4634** / **4647** | Logoff / user-initiated logoff | `TargetLogonId` links back to the 4624 |
| **4648** | Logon with explicit credentials (`runas`, some lateral movement) | `TargetUserName`, `TargetServerName` |
| **4672** | Special privileges assigned (an admin-level logon) | `SubjectUserName`, `PrivilegeList` |

### Kerberos and NTLM (on DCs)

| ID | Meaning |
|---|---|
| **4768** | Kerberos TGT requested (user authenticating to the domain) |
| **4769** | Kerberos service ticket requested (accessing a service) |
| **4771** | Kerberos pre-authentication failed (wrong password, Kerberos) |
| **4776** | NTLM credential validation |

### Account management (persistence lives here)

| ID | Meaning |
|---|---|
| **4720** | User account created |
| **4722** | User account enabled |
| **4724** | Password reset attempted (by an admin, on someone else's account) |
| **4738** | User account changed |
| **4740** | Account locked out |
| **4728** | Member added to a **global** security group (e.g. *Domain Admins*) |
| **4732** | Member added to a **local / domain-local** group (e.g. *Administrators*) |
| **4756** | Member added to a **universal** group |

In account-management events, **`SubjectUserName` is who did it** and **`TargetUserName` is who/what it was done to**. Mixing these up is the classic trainee mistake.

### Others worth knowing

| ID | Meaning |
|---|---|
| **7045** (System log) | A new **service** was installed. PsExec and lots of malware do this. |
| **1102** | The Security log was **cleared**. Almost never legitimate. |
| **4688** | Process creation (if enabled; we use Sysmon 1 instead) |

---

## 3. Logon types

`LogonType` tells you **how** someone logged on. It turns "a logon happened" into a story.

| Type | Name | Typical cause |
|---|---|---|
| **2** | Interactive | Keyboard at the console |
| **3** | Network | File share, RPC, SMB, **and failed RDP attempts when NLA is on** |
| **4** | Batch | Scheduled task |
| **5** | Service | A service starting under an account |
| **7** | Unlock | Unlocking the screen |
| **8** | NetworkCleartext | IIS basic auth, some PowerShell remoting. Password crossed the network in clear text. |
| **9** | NewCredentials | `runas /netonly` |
| **10** | RemoteInteractive | **RDP** session established |
| **11** | CachedInteractive | Laptop logon with cached creds (offline) |

> **RDP detail interviewers love:** With Network Level Authentication (NLA), credentials are checked *before* the RDP session starts. So failed RDP guesses show up as **4625 LogonType 3**, and a successful RDP session shows **4624 LogonType 3** followed by **4624 LogonType 10**.

---

## 4. Why did it fail? Status codes

4625 carries `Status` and `SubStatus`. The SubStatus is usually the useful one:

| Code | Meaning | What it suggests |
|---|---|---|
| `0xC000006A` | Wrong password (user exists) | Typo, stale credential, or guessing against a **real** account |
| `0xC0000064` | User does not exist | Attacker guessing usernames, or a typo |
| `0xC0000234` | Account locked out | Lockout policy triggered |
| `0xC0000072` | Account disabled | Someone trying a disabled / leaver account |
| `0xC000006F` | Logon outside allowed hours | |
| `0xC0000071` | Password expired | Usually benign |
| `0xC0000193` | Account expired | Contractor / leaver account |

Mix of `0xC0000064` and `0xC000006A` from one source? They're guessing usernames **and** passwords, and now they know which usernames are real.

---

## 5. Three attack patterns in the logon data

### Brute force (T1110.001)
**Many passwords, one (or few) accounts.** High count of 4625 for the same `TargetUserName` from the same `IpAddress` in a short window.

```spl
index=wineventlog EventCode=4625
| stats count dc(TargetUserName) as users by IpAddress
| sort - count
```

Look for: high `count`, low `users`. Then the critical follow-up: **did a 4624 from that IP follow?** A brute force that ends in success is a P1.

### Password spraying (T1110.003)
**One or two common passwords (e.g. `Spring2026!`), many accounts.** Designed to stay under lockout thresholds: about one attempt per user.

Look for: one source, **high `dc(TargetUserName)`**, about 1 failure per user, spread over minutes.

### Credential stuffing
Leaked username/password pairs from other breaches. Looks like spraying but with **different** passwords and a higher success rate. You can't see passwords in logs, so you usually infer it from the external source and the success ratio.

---

## 6. Is the source internal or external?

Halcyon's internal ranges are `10.10.0.0/16` (servers) and `10.20.0.0/16` (workstations). RFC1918 private ranges are `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`.

```spl
index=wineventlog EventCode=4625 NOT IpAddress=10.*
| stats count by IpAddress
| sort - count
```

`cidrmatch()` does the same more precisely:

```spl
| where NOT cidrmatch("10.0.0.0/8", IpAddress)
```

> In the lab, attacker IPs come from the **documentation ranges** `192.0.2.0/24`, `198.51.100.0/24` and `203.0.113.0/24`. They're reserved and never routed on the real internet, which makes them safe to use in training data.

A logon from the internet straight to a Windows server means the server is **exposed**. JMP-01 accepts RDP from the internet so a vendor can work remotely. That's a finding in itself, worth recommending a fix (VPN, MFA, IP allow-listing).

---

## 7. Context: is this activity approved?

Account creation, group changes and password resets are normal IT work. The question is always: **was it expected?** Check:

1. **Who** did it (`SubjectUserName`): an admin, or a random user?
2. **When**: business hours, or 3 am on a Sunday?
3. **Change calendar**: is there an approved change ticket? (See *Change Calendar* in the binder.)
4. **Which group**: *Domain Admins* is a much bigger deal than *Print Operators*.

---

## 8. Building your first saved report

When a search proves useful, **save it** so you (and the next shift) can rerun it. Today's lab check grades one:

1. Write a search that lists **failed logons from non-internal IPs**, counted by source, biggest first.
2. **Save As → Report**, name: `NSS - External Logon Failures`.
3. Click *Verify on my Splunk* in the ticket.

The grader re-runs your saved search over All time and checks the output.

---

## Today's tickets

- **NSS-1101** RDP brute force against JMP-01 (P1)
- **NSS-1102** Possible password spray (P2)
- **NSS-1103** New account added to Administrators (P3)

**Key terms:** 4624/4625/4672/4720/4724/4728/4732/4740, LogonType 3 vs 10, NLA, SubStatus 0xC000006A vs 0xC0000064, brute force vs spray.
