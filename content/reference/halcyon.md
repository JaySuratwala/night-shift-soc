# Halcyon Freight: Network & People

*Halcyon Freight Ltd. is fictional. Any resemblance to a real company is coincidental.*

- **AD domain:** `HALCYON` / `halcyon.local`
- **Servers:** `10.10.0.0/16`
- **Workstations:** `10.20.0.0/16`: Finance `10.20.1.x`, Operations `10.20.2.x`, HR `10.20.3.x`, IT `10.20.4.x`
- **Egress:** web goes through **PROXY01 (10.10.0.5)**. Some apps go direct (`rule=OUT-WEB-DIRECT`).
- **Internet-facing:** **JMP-01 RDP (3389)** for vendor access ⚠

## Key servers
| Host | IP | Role |
|---|---|---|
| DC01 / DC02 | 10.10.1.10 / .11 | Domain controllers, DNS |
| JMP-01 | 10.10.1.20 | RDP jump server (vendor access) |
| FS01 | 10.10.1.30 | File server: department shares (`D:\Shares\<Dept>`) |
| PRN-SRV01 | 10.10.2.30 | Print server |
| SW-REPO01 | 10.10.3.15 | Internal software repository: `sw.halcyon.local` |
| BKP-01 | 10.10.4.10 | Backup appliance |
| VULN-SCAN01 | 10.10.5.50 | Vulnerability scanner |
| PROXY01 | 10.10.0.5 | Web proxy |

Full list: `| inputlookup nss_assets`

## People you'll meet
`| inputlookup nss_identities` has everyone. Admins: `r.silva`, `j.okafor`, `l.moreau`.
Service accounts: `svc_print`, `svc_backup`, `svc_sql`.
