# Sysmon Event IDs: Quick Reference

| ID | Event | Key fields |
|---|---|---|
| 1 | Process creation | Image, CommandLine, ParentImage, ParentCommandLine, User, Hashes, ProcessGuid, ParentProcessGuid, IntegrityLevel |
| 2 | File creation time changed (timestomping) | TargetFilename |
| 3 | Network connection | Image, SourceIp, DestinationIp, DestinationPort, DestinationHostname |
| 5 | Process terminated | Image |
| 6 | Driver loaded | ImageLoaded, Signed |
| 7 | Image (DLL) loaded | ImageLoaded, Signed, Signature |
| 8 | CreateRemoteThread | SourceImage, TargetImage (**injection**) |
| 10 | ProcessAccess | SourceImage, TargetImage, GrantedAccess (lsass.exe → **credential dumping**) |
| 11 | File created | Image, TargetFilename |
| 12 | Registry key/value created or deleted | TargetObject |
| 13 | Registry value set | TargetObject, Details |
| 15 | FileCreateStreamHash (ADS / Mark-of-the-Web) | TargetFilename, Contents |
| 17/18 | Named pipe created / connected | PipeName (Cobalt Strike defaults!) |
| 19-21 | WMI event filter / consumer / binding (**persistence**) | |
| 22 | DNS query | QueryName, QueryResults, Image |
| 23 | File deleted (archived) | TargetFilename |
| 25 | Process tampering (hollowing) | Image |
| 26 | File delete logged | TargetFilename |

## Suspicious patterns
- Office / browser / PDF reader → cmd, powershell, wscript, cscript, mshta, rundll32, regsvr32
- Web server process (w3wp, httpd, java) → cmd, powershell, whoami, net
- `services.exe` → binary in a user-writable path
- Executables in `AppData`, `Temp`, `ProgramData`, `PerfLogs`, `Users\Public`
- System binary names in the wrong folder (`svchost.exe` outside System32)
- PowerShell with `-enc`, `-w hidden`, `-nop`, `IEX`, `DownloadString`, `FromBase64String`
- certutil `-urlcache -f` / `-decode`; bitsadmin `/transfer`; mshta `http`
- `vssadmin delete shadows`, `wbadmin delete catalog`, `bcdedit /set ... recoveryenabled no` (**ransomware**)

## Useful searches
```spl
index=sysmon EventID=1 ParentImage IN ("*\\WINWORD.EXE","*\\EXCEL.EXE","*\\POWERPNT.EXE","*\\OUTLOOK.EXE")
| table _time host User ParentImage Image CommandLine

index=sysmon EventID=13 TargetObject="*\\CurrentVersion\\Run*"
| table _time host Image TargetObject Details

index=sysmon EventID=1 (Image="*\\AppData\\*" OR Image="*\\Temp\\*" OR Image="*\\PerfLogs\\*")
| stats count values(host) by Image
```
