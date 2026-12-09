# Day 4 - Speak SPL

> **Today:** 35 min reading · 75 min tickets (lots of searching) · 10 min quiz

Clicking around the fields sidebar gets you started. **Writing searches** is what makes you fast. Today is a working session: the commands L1/L2 analysts use every shift, and tickets that can only be solved by searching.

Keep the **SPL Cheat Sheet** in the binder open.

---

## 1. Anatomy of a good search

```spl
index=wineventlog sourcetype=nss:wineventlog EventCode=4625     ← 1. filter early
| eval src_type=if(cidrmatch("10.0.0.0/8", IpAddress), "internal", "external")   ← 2. shape
| stats count dc(TargetUserName) as users by IpAddress src_type   ← 3. aggregate
| where count > 20                                                ← 4. filter results
| sort - count                                                    ← 5. present
```

**Filter as early as possible.** Index, sourcetype and field=value before the first pipe are fast; everything after a pipe works on events already pulled from disk.

---

## 2. The core commands

### stats: the workhorse

```spl
| stats count                                   total
| stats count by host                           per host
| stats count by host, EventCode                per combination
| stats dc(TargetUserName) as users by IpAddress    distinct count
| stats sum(bytes_out) as out by src            totals
| stats min(_time) as first max(_time) as last by IpAddress   first/last seen
| stats values(CommandLine) by host             list unique values
```

### eval: calculate new fields

```spl
| eval mb_out = round(bytes_out/1024/1024, 1)
| eval is_external = if(cidrmatch("10.0.0.0/8", dst), "no", "yes")
| eval hour = strftime(_time, "%H")
| eval proc = lower(mvindex(split(Image, "\\"), -1))      ← C:\...\cmd.exe -> cmd.exe
```

### where: filter with expressions

```spl
| where count > 100
| where users > 10 AND count < users * 2
| where like(CommandLine, "%-enc%")
```

### table / fields / rename / sort / head / dedup

```spl
| table _time host User CommandLine
| rename IpAddress as src
| sort - count            (descending)   | sort _time  (ascending)
| head 20
| dedup host              (one event per host)
```

### Time: bin and timechart

```spl
index=wineventlog EventCode=4625
| timechart span=1h count            ← count per hour, ready to chart

| bin _time span=5m
| stats count by _time, IpAddress
```

Convert epoch to readable time:

```spl
| eval first_seen=strftime(first, "%Y-%m-%d %H:%M:%S")
```

### top / rare

```spl
| top limit=10 DestinationIp
| rare limit=10 Image             ← rarely-seen processes are interesting
```

---

## 3. rex: extracting fields yourself

Not every log arrives pre-parsed. Halcyon's **proxy log** is raw Squid text on purpose:

```
1772704929.517    312 10.20.1.53 TCP_MISS/200 254 POST http://198.51.100.61/gate.php p.novak HIER_DIRECT/198.51.100.61 text/html "Mozilla/4.0 (compatible; MSIE 6.0; Windows NT 5.1)"
```

Fields in order: epoch time, elapsed ms, **client IP**, result/**status**, **bytes**, **method**, **URL**, **user**, hierarchy/**dest IP**, content type, "**user agent**".

`rex` pulls fields out with a regular expression and **named groups** `(?<name>...)`:

```spl
index=proxy
| rex "^\S+\s+\d+\s(?<client>\S+)\s(?<result>[^/]+)/(?<status>\d+)\s(?<bytes>\d+)\s(?<method>\S+)\s(?<url>\S+)\s(?<user>\S+)\s\S+\s\S+\s\"(?<ua>[^\"]*)\""
| stats count by ua
```

Regex survival kit:

| Pattern | Matches |
|---|---|
| `\S+` | one or more non-space characters |
| `\s` | a single space/tab |
| `\d+` | digits |
| `[^/]+` | anything up to a `/` |
| `\"([^\"]*)\"` | text inside double quotes |
| `(?<name>...)` | capture into field `name` |

You don't have to parse everything. Extract only what you need:

```spl
index=proxy | rex "\"(?<ua>[^\"]*)\"$" | stats count by ua | sort count
```

`rex field=url "https?://(?<domain>[^/:]+)"` extracts from an existing field instead of `_raw`.

---

## 4. Lookups: enrich with context

```spl
index=network sourcetype=nss:firewall
| stats sum(bytes_out) as out by src
| lookup nss_assets ip as src OUTPUT host as src_host role owner
| sort - out
```

`lookup <table> <field in table> as <your field> OUTPUT <fields to add>`. Context turns "10.10.4.10 sent 100 GB" into "the backup appliance sent 100 GB" (expected), or into "a payroll workstation sent 100 GB" (incident).

---

## 5. Stacking: finding the odd one out

**Stacking** (frequency analysis) is the most underrated hunting technique. Count everything by a property and look at the **rare** end:

```spl
index=proxy | rex "\"(?<ua>[^\"]*)\"$" | stats count dc(user) as users by ua | sort count
```

Normal software is used by many people. Malware is used by one host, with an odd user agent, at regular intervals.

---

## 6. Save it

Searches you'll reuse belong in **Reports**. Searches that should run on their own and notify someone are **Alerts** (Day 6). Name them consistently: `NSS - <what it finds>`.

---

## Today's tickets

- **NSS-1301** Failed logons by source: build the shift's standard report (lab check)
- **NSS-1302** Suspicious user agent in proxy logs (TP?)
- **NSS-1303** Who sends the most data out?

**Key terms:** stats/eval/where/rex/timechart/bin/lookup, named capture groups, stacking.
