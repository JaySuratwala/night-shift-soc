# Day 3 - Eyes on the Endpoint

> **Today:** 40 min reading · 70 min tickets · 10 min quiz

Logon events tell you *who got in*. Endpoint telemetry tells you *what they did*. At Halcyon that telemetry comes from **Sysmon** (System Monitor), a free Microsoft Sysinternals tool that writes detailed process, network, file and registry activity to the Windows event log. Splunk collects it into `index=sysmon`.

EDR products (CrowdStrike, Defender for Endpoint, SentinelOne) record the same kinds of events. Learn Sysmon and you can read any of them.

---

## 1. The Sysmon events you'll use daily

| EventID | What | Most useful fields |
|---|---|---|
| **1** | Process created | `Image`, `CommandLine`, `ParentImage`, `ParentCommandLine`, `User`, `Hashes`, `ProcessGuid`, `ParentProcessGuid` |
| **3** | Network connection | `Image`, `SourceIp`, `DestinationIp`, `DestinationPort`, `DestinationHostname` |
| **5** | Process terminated | `Image` |
| **7** | Image (DLL) loaded | `ImageLoaded`, `Signed` |
| **8** | CreateRemoteThread (injection) | `SourceImage`, `TargetImage` |
| **10** | Process accessed another process | `TargetImage` = lsass.exe is a **credential dumping** red flag |
| **11** | File created | `TargetFilename`, `Image` |
| **12/13/14** | Registry key create/delete, value set, rename | `TargetObject`, `Details` |
| **22** | DNS query | `QueryName`, `QueryResults`, `Image` |
| **23/26** | File deleted | `TargetFilename` |

Event 1 is the backbone. If you only learn one, learn this one.

---

## 2. Think in process trees

Every process has a parent. Attacks show up as **parent-child pairs that don't make sense**:

```
explorer.exe
 └─ OUTLOOK.EXE
     └─ WINWORD.EXE  "Invoice.docm"       ← user opened an attachment
         └─ cmd.exe /c powershell -enc ...   ← Word should NEVER do this
             └─ powershell.exe -nop -w hidden -enc ...
```

Suspicious parent → child pairs to memorize:

| Parent | Suspicious child | Why |
|---|---|---|
| `WINWORD.EXE`, `EXCEL.EXE`, `POWERPNT.EXE`, `OUTLOOK.EXE` | `cmd.exe`, `powershell.exe`, `wscript.exe`, `mshta.exe`, `rundll32.exe` | Macro or exploit in a document |
| `w3wp.exe`, `httpd.exe`, `tomcat*.exe`, `sqlservr.exe` | `cmd.exe`, `powershell.exe`, `whoami.exe` | **Web shell** or exploited server |
| `services.exe` | an unknown `.exe` in `C:\Windows\` or `C:\Users\...` | New service, possibly **PsExec** or malware |
| `wmiprvse.exe` | `powershell.exe`, `cmd.exe` | Remote execution via WMI |
| `explorer.exe` | `cmd.exe` running an `.exe` from `\AppData\` or `\Temp\` | User ran a downloaded file |

Use the GUIDs to walk the tree: a child's `ParentProcessGuid` equals the parent's `ProcessGuid`. PIDs get reused; GUIDs don't.

```spl
index=sysmon host=FIN-WS07 EventID=1
| table _time ParentImage Image CommandLine ProcessGuid ParentProcessGuid
| sort _time
```

---

## 3. Living off the land (LOLBins)

Attackers prefer tools that are **already on Windows**: signed by Microsoft, allowed by default, unremarkable in a process list. The [LOLBAS project](https://lolbas-project.github.io/) catalogues them. The ones you'll see most:

| Binary | Abused to |
|---|---|
| `powershell.exe` | Everything: download, execute in memory, recon |
| `certutil.exe` | Download files (`-urlcache -split -f`), decode base64 |
| `bitsadmin.exe` | Download files |
| `mshta.exe` | Run HTA/JavaScript from a URL |
| `rundll32.exe` | Execute DLL exports |
| `regsvr32.exe` | Execute scriptlets from a URL ("Squiblydoo") |
| `wmic.exe` | Remote execution, recon |
| `schtasks.exe` | Persistence via scheduled task |

**Context decides.** IT admins also use certutil and PowerShell. Who ran it, on which host, fetching what from where?

---

## 4. Encoded PowerShell

`powershell -EncodedCommand <base64>` (abbreviated `-enc`, `-e`, `-ec`) runs a base64-encoded script. Admin tools sometimes use it to dodge quoting problems. Malware uses it to hide intent from people reading command lines. Either way, **you must decode it**.

The encoding is **UTF-16LE** text, then base64. In **CyberChef** (https://gchq.github.io/CyberChef/):

1. Paste the base64 string.
2. Recipe: **From Base64**, then **Decode text (UTF-16LE (1200))**, or **Remove null bytes** for a quick read.

Common flags that travel with malicious use:

| Flag | Means |
|---|---|
| `-nop` | No profile |
| `-w hidden` | Hidden window |
| `-ep bypass` / `-exec bypass` | Ignore execution policy |
| `IEX` / `Invoke-Expression` | Run a string as code, often downloaded |
| `DownloadString` / `Net.WebClient` / `Invoke-WebRequest` / `iwr` | Fetch from the internet |

Hunting search:

```spl
index=sysmon EventID=1 Image="*\\powershell.exe"
  (CommandLine="* -enc *" OR CommandLine="* -e *" OR CommandLine="*-EncodedCommand*")
| table _time host User ParentImage CommandLine
```

---

## 5. Persistence: how malware survives a reboot

Once in, attackers make sure they stay. The simplest and most common method is a **Run key**:

```
HKCU\Software\Microsoft\Windows\CurrentVersion\Run      (per user)
HKLM\Software\Microsoft\Windows\CurrentVersion\Run      (all users)
```

Anything listed there starts at logon. Sysmon Event **13** (registry value set) catches writes:

```spl
index=sysmon EventID=13 TargetObject="*\\CurrentVersion\\Run\\*"
| table _time host Image TargetObject Details
```

Other common methods: scheduled tasks (`schtasks /create`), new services (System 7045 / Sysmon 1 with parent `services.exe`), Startup folder files, WMI subscriptions. In `HKU\S-1-5-21-...\` paths, that SID is the user's `HKCU`.

Malware also likes **look-alike names** in **user-writable folders**: `updater.exe`, `OneDriveUpdate`, `svchost.exe` in `AppData\Roaming`. Real `svchost.exe` only lives in `C:\Windows\System32\`.

---

## 6. Hashes and what to do with them

Sysmon records `Hashes=SHA256=...`. A hash identifies a file exactly. With a hash you can:

- Search VirusTotal / your threat intel for known-bad verdicts. (Lab hashes are fictional; in real life, **never upload** company files to VirusTotal. Search by hash.)
- Search your whole estate for the same file: `index=sysmon Hashes="*<hash>*" | stats count by host`.
- Block it in EDR.

---

## 7. Scoping an endpoint alert

For any malicious process, answer the five questions an IR lead will ask:

1. **Entry:** how did it start? (parent chain back to the user action)
2. **Execution:** what ran? (command lines, decoded)
3. **Persistence:** did it set itself to survive? (EID 13, 11, services, tasks)
4. **C2 / network:** where does it talk? (EID 3, DNS 22, firewall, proxy)
5. **Spread:** is the same hash/domain/IP on other hosts?

---

## Today's tickets

- **NSS-1201** Office application spawned a shell (P1), with a saved-report lab check
- **NSS-1202** certutil download detected (P3)

**Key terms:** Sysmon 1/3/11/13/22, ProcessGuid, parent-child anomaly, LOLBin, -EncodedCommand, UTF-16LE, Run key persistence, SHA256.
