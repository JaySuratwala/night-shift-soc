# Windows Security Events: Quick Reference

## Logon
| ID | Event | Notes |
|---|---|---|
| 4624 | Successful logon | Check `LogonType`, `IpAddress`, `AuthenticationPackageName` |
| 4625 | Failed logon | Check `SubStatus` |
| 4634 | Logoff | Pair with 4624 via `TargetLogonId` |
| 4647 | User-initiated logoff | |
| 4648 | Logon with explicit credentials | runas, some lateral movement tools |
| 4672 | Special privileges assigned | Admin-equivalent logon |
| 4778 / 4779 | RDP session reconnected / disconnected | |

## Kerberos / NTLM (domain controllers)
| ID | Event |
|---|---|
| 4768 | Kerberos TGT requested |
| 4769 | Kerberos service ticket requested (many RC4 `0x17` requests → Kerberoasting) |
| 4771 | Kerberos pre-authentication failed |
| 4776 | NTLM credential validation |

## Account & group management
| ID | Event |
|---|---|
| 4720 | User account created |
| 4722 | User account enabled |
| 4723 | User changed own password |
| 4724 | Password reset by someone else |
| 4725 | User account disabled |
| 4726 | User account deleted |
| 4738 | User account changed |
| 4740 | Account locked out |
| 4728 / 4729 | Member added / removed: **global** group (Domain Admins) |
| 4732 / 4733 | Member added / removed: **local / domain-local** group (Administrators) |
| 4756 / 4757 | Member added / removed: **universal** group (Enterprise Admins) |

In these events **SubjectUserName = who did it**, **TargetUserName = the account or group acted upon**, **MemberName = who was added**.

## System & audit
| ID | Event |
|---|---|
| 1102 | Security audit log cleared (**red flag**) |
| 4688 | Process created (if auditing enabled) |
| 4697 | Service installed (Security log) |
| 7045 | Service installed (**System** log; `Channel=System`) |
| 4698 | Scheduled task created |
| 4719 | Audit policy changed |

## Logon types
| Type | Meaning |
|---|---|
| 2 | Interactive (console) |
| 3 | Network (shares, RPC; **failed NLA RDP**) |
| 4 | Batch (scheduled task) |
| 5 | Service |
| 7 | Unlock |
| 8 | NetworkCleartext |
| 9 | NewCredentials (runas /netonly) |
| 10 | RemoteInteractive (**RDP**) |
| 11 | CachedInteractive |

## 4625 Status / SubStatus
| Code | Meaning |
|---|---|
| 0xC000006D | Generic "bad username or password" (Status). Read SubStatus |
| 0xC000006A | Wrong password, **user exists** |
| 0xC0000064 | **User does not exist** |
| 0xC0000234 | Account locked out |
| 0xC0000072 | Account disabled |
| 0xC000006F | Outside allowed logon hours |
| 0xC0000070 | Workstation restriction |
| 0xC0000071 | Password expired |
| 0xC0000193 | Account expired |
| 0xC0000224 | Must change password at next logon |
