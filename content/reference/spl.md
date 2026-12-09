# SPL Cheat Sheet

## Search basics
```spl
index=wineventlog EventCode=4625                       field=value
index=sysmon (EventID=1 OR EventID=3)                  boolean (AND is implicit)
index=sysmon Image="*\\powershell.exe"                 wildcards; escape backslashes
index=network NOT dst=10.*                             exclusion
index=wineventlog EventCode IN (4624, 4625)            list
index=proxy "MSIE 6.0"                                 raw text search
earliest="03/05/2026:09:00:00" latest="03/05/2026:10:00:00"   inline time range
```

## Aggregation
```spl
| stats count by host
| stats count dc(TargetUserName) as users by IpAddress
| stats sum(bytes_out) as out avg(bytes_out) as avg_out by src
| stats min(_time) as first max(_time) as last by IpAddress
| stats values(CommandLine) as cmds by host
| top limit=10 DestinationIp
| rare limit=10 Image
| timechart span=1h count by EventCode
```

## Shaping
```spl
| eval mb=round(bytes_out/1048576,1)
| eval ext=if(cidrmatch("10.0.0.0/8",IpAddress),"internal","external")
| eval hour=strftime(_time,"%H")
| eval t=strftime(first,"%Y-%m-%d %H:%M:%S")
| eval proc=lower(mvindex(split(Image,"\\"),-1))
| where count > 10 AND users > 5
| where like(CommandLine,"%-enc%")
| rename IpAddress as src
| table _time host User CommandLine
| sort - count       | sort 0 _time      (0 = no 10k limit)
| dedup host
| head 20
```

## Extraction
```spl
| rex "\"(?<ua>[^\"]*)\"$"
| rex field=url "https?://(?<domain>[^/:]+)"
| rex field=query "(?<parent>[^.]+\.[^.]+)$"
| spath                               (JSON)
```

## Time between events
```spl
| sort 0 _time
| streamstats current=f last(_time) as prev by src dst
| eval gap=_time-prev
| stats avg(gap) stdev(gap) count by src dst
```

## Enrichment
```spl
| inputlookup nss_assets
| lookup nss_assets ip as src OUTPUT host as src_host role owner crit
| lookup nss_identities user as TargetUserName OUTPUT name title admin
```

## Combining
```spl
index=sysmon [ search index=network sourcetype=nss:dns query="*cdn-sync*" | dedup src_ip | rename src_ip as SourceIp | fields SourceIp ]
| table _time host Image DestinationIp
```

## Operators & functions
| | |
|---|---|
| `len(x)` | string length |
| `lower(x)` / `upper(x)` | case |
| `substr(x,start,len)` | substring |
| `split(x,"sep")` / `mvindex(mv,i)` | split, pick |
| `coalesce(a,b)` | first non-null |
| `cidrmatch("10.0.0.0/8",ip)` | IP in range |
| `strftime(_time,fmt)` / `strptime(s,fmt)` | time ↔ text |
| `tonumber(x)` / `tostring(x)` | conversion |
| `isnull(x)` / `isnotnull(x)` | nulls |
