# Day 5 - Follow the Wire

> **Today:** 40 min reading · 70 min tickets · 10 min quiz

Malware has to **talk** to its operator: to receive commands, to send stolen data. That conversation crosses the network, where it leaves traces in firewall, DNS and proxy logs, even when the endpoint is blind. Today you learn to read those traces.

---

## 1. Networking you must have cold

### Addresses
- **Private (RFC1918):** `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`. Not routable on the internet.
- **Halcyon:** servers `10.10.0.0/16`, workstations `10.20.0.0/16`.
- **CIDR:** `/24` = 256 addresses (last octet varies), `/16` = 65,536.
- **NAT:** internal hosts share a public IP on the way out. That's why web traffic in our firewall log shows the **proxy (10.10.0.5)** as the source, not the workstation. The proxy log tells you which workstation it was.

### Ports worth knowing by heart

| Port | Service | Port | Service |
|---|---|---|---|
| 22 | SSH | 389/636 | LDAP / LDAPS |
| 25 | SMTP | 443 | HTTPS |
| 53 | DNS | 445 | SMB (file shares, PsExec) |
| 80 | HTTP | 1433 | MS SQL |
| 88 | Kerberos | 3306 | MySQL |
| 135 | MS RPC | 3389 | RDP |
| 139 | NetBIOS | 5985/5986 | WinRM (PowerShell remoting) |

### TCP vs UDP
TCP has a handshake (SYN, SYN-ACK, ACK) and is reliable: web, SMB, RDP. UDP is fire-and-forget: DNS (mostly), NTP, syslog. A firewall `deny` on TCP means the handshake never completed.

---

## 2. The three network logs at Halcyon

### Firewall (`index=network sourcetype=nss:firewall`)
```
2026-03-06T07:00:03.512Z fw01 action=allow proto=tcp src=10.20.2.62 spt=53122 dst=203.0.113.140 dpt=443 bytes_out=356 bytes_in=221 rule=OUT-WEB-DIRECT
```
Who talked to whom, on what port, allowed or denied, how much data. `rule` tells you which policy matched. `OUT-WEB-DIRECT` means traffic that went out **without** using the proxy. That's worth noticing in itself.

### DNS (`index=network sourcetype=nss:dns`)
Every name lookup made through the internal DNS server: `src_ip`, `query`, `qtype` (A, AAAA, TXT, MX, CNAME...), `rcode` (NOERROR, NXDOMAIN), `answer`.

### Proxy (`index=proxy`)
Web requests with **user**, full **URL** and **user agent** (Day 4).

**Pivot between them.** A DNS answer gives you an IP; the firewall shows who connected to that IP and how much data moved; the proxy shows the URL and user; Sysmon EID 3 shows which **process** made the connection.

---

## 3. Beaconing (command and control)

Implants "check in" with their C2 server on a timer, say every 60 seconds, often with **jitter** (±5%) to look less mechanical. Characteristics:

- **Regular intervals**: people don't browse every 60.0 seconds for 9 hours.
- **Small, similar sizes**: the check-in request and the "no new task" response are nearly identical every time.
- **Long duration**: persists all day, overnight.
- **One destination**, often a young or odd-looking domain.

Hunting search: connections per src/dst pair and the **regularity** of the gaps:

```spl
index=network sourcetype=nss:firewall action=allow NOT dst=10.*
| sort 0 _time
| streamstats current=f last(_time) as prev by src dst
| eval gap=_time-prev
| stats count avg(gap) as avg_gap stdev(gap) as jitter avg(bytes_out) as avg_out by src dst dpt
| where count > 100 AND jitter < 10
| sort - count
```

`stdev` near zero means machine-like timing. Big `count` with small `avg_out` means check-ins, not downloads.

Then: **which process?** Sysmon EID 3 on that host to that IP names the binary.

---

## 4. DNS abuse

### DNS tunnelling / exfiltration (T1071.004, T1048)
Data is encoded into **subdomains**: `4a6f686e...c2.0.d.badzone.example`. Each query smuggles a chunk out; the attacker's authoritative DNS server collects them. Signs:

- **Long query names** with random-looking labels (hex/base32/base64)
- **Many unique subdomains** of one parent domain from one host
- Unusual **query types**: `TXT` (and NULL, CNAME) carry more data back
- High volume in a short burst, often outside business hours

```spl
index=network sourcetype=nss:dns
| eval len=len(query)
| rex field=query "(?<parent>[^.]+\.[^.]+)$"
| stats count dc(query) as uniq avg(len) as avg_len values(qtype) as qtypes by src_ip parent
| where uniq > 50
| sort - uniq
```

### Other DNS signals
- **NXDOMAIN storms** from one host: malware trying generated domains (DGA).
- Lookups for domains registered days ago (needs threat intel / WHOIS).
- Workstations querying external DNS servers directly (bypassing yours).

---

## 5. Scanning

**Port scanning** shows up in the firewall as one source hitting **many ports** and/or **many hosts**, most of them denied:

```spl
index=network sourcetype=nss:firewall
| stats dc(dst) as hosts dc(dpt) as ports count by src
| where hosts > 10 OR ports > 10
| sort - ports
```

Then **always check context.** Vulnerability scanners (Nessus, Qualys, Rapid7) do exactly this, on a schedule, from a known host. The asset lookup knows which host is the scanner.

---

## 6. Defanging

When you write IOCs in tickets, chat or email, **defang** them so nobody clicks them by accident and mail filters don't choke:

- `198.51.100.61` → `198.51.100[.]61`
- `http://cdn-sync.example/a` → `hxxp://cdn-sync[.]example/a`

The game accepts defanged answers.

---

## Today's tickets

- **NSS-1401** Regular outbound connections from OPS (lab check: save your beacon hunt)
- **NSS-1402** Weird DNS from HR at 8 pm on a Friday
- **NSS-1403** Internal port scan on a Saturday night

**Key terms:** RFC1918, CIDR, NAT, well-known ports, beaconing + jitter, DNS tunnelling, TXT records, NXDOMAIN, scanning, defanging.
