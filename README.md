# Night Shift SOC

**A free, open-source SOC analyst training game. Clock in at a fictional company, work real alerts in a real Splunk, and get promoted from Trainee to Incident Responder in six weeks of about 2 hours a day.**

You walk around a pixel-art security operations center, take tickets from the alert queue, investigate them in **Splunk Enterprise running on your own machine**, and resolve them with a classification, a severity, an escalation decision and written notes. A grader checks your facts against the data, and checks the real reports and alerts you build in Splunk.

```
  Trainee ──► SOC Analyst I ──► SOC Analyst II ──► Incident Responder
   Week 1      Weeks 2-3          Weeks 4-5           Week 6
```

## What you get

| | |
|---|---|
| 🏢 **A workplace, not a course** | Halcyon Freight's SOC: a manager, a mentor, an IR lead and a threat-intel analyst who hand you work and review it. |
| 🔎 **A real SIEM** | Splunk Enterprise in Docker, preloaded with a week of realistic Windows Security, Sysmon, firewall, DNS and proxy telemetry. Thousands of benign events hide the attacks, like real life. |
| 🎫 **Tickets with SLAs** | P1-P4 alerts with an SLA clock. Facts are graded; classification (TP / BTP / FP), severity, escalation and notes are graded. |
| 🧪 **Lab checks on your actual Splunk** | Save a report or build an alert in Splunk, and the grader inspects it through the REST API: is it scheduled, does it catch the attack, is it too noisy? |
| ⏱ **Timed assessments** | A timed quiz every day, and a 90-minute practical **Solo Shift** exam at the end of each week that decides your promotion. |
| 📒 **SOP binder** | Original lessons plus reference pages: Windows event IDs, Sysmon, SPL cheat sheet, severity matrix, change calendar. |
| 📅 **Paced mode** | One day of content per calendar day, so the habit sticks. Or go self-paced. |

## Quick start

**You need:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose), about 8 GB of free RAM and 10 GB of disk. Works on Windows, macOS and Linux. On Apple Silicon, enable *Use Rosetta for x86/amd64 emulation* in Docker Desktop (the Splunk image is amd64 only).

```bash
git clone https://github.com/<you>/night-shift-soc.git
cd night-shift-soc
docker compose up -d
```

The first start downloads Splunk (about 1.5 GB) and takes 3-6 minutes. Then open:

| What | URL | Login |
|---|---|---|
| **The game** | http://localhost:7600 | (none) |
| **Splunk** | http://localhost:8000 | `admin` / `NightShift2026!` |

In the game, open **Console → Lab / Splunk** and wait for all four indexes to turn green. Then talk to Dana.

> **Already running something on port 8000** (a local Splunk, for example)? Create a `.env` file next to `docker-compose.yml` containing `SPLUNK_WEB_PORT=18000`, then `docker compose up -d`. The game picks up the new port automatically.

Daily use: `docker compose stop` when you're done, `docker compose start` next session. Your saved searches persist. `docker compose down -v` wipes the lab.

**Splunk license:** the container runs Splunk Enterprise on its built-in **60-day trial** (alerting stays enabled), which covers the program. Starting the lab means accepting [Splunk's license terms](https://www.splunk.com/en_us/legal/splunk-general-terms.html). After 60 days, `docker compose down -v && docker compose up -d` starts a fresh trial.

## Week 1: Trainee (available now)

| Day | Title | You learn | Tickets |
|---|---|---|---|
| 1 | Clock In | SOC roles, alert lifecycle, TP/BTP/FP/FN, SLAs, Splunk basics | Lab bring-up · svc_print lockouts |
| 2 | Who Logged In? | 4624/4625/4672/4720/4732…, logon types, status codes, brute force vs. spray | RDP brute force (P1) · password spray · new admin account |
| 3 | Eyes on the Endpoint | Sysmon, process trees, LOLBins, encoded PowerShell, Run keys | Malicious macro (P1) · certutil download |
| 4 | Speak SPL | stats/eval/where/timechart/rex/lookup, stacking | Failed-logon report · IE6 user agent · top talker |
| 5 | Follow the Wire | Ports, NAT, firewall/DNS/proxy, beaconing, DNS tunnelling, scanning | C2 beacon (P1) · DNS exfil · internal scan |
| 6 | Write It Down, Wire It Up | MITRE ATT&CK, Pyramid of Pain, severity, escalation notes, Splunk alerts | ATT&CK mapping · build a real detection · shift handover |
| 7 | **Solo Shift** | 90-minute timed practical exam: phishing → valid account → PsExec → staging → exfil → persistence | Pass 70% → **SOC Analyst I** |

The full six-week plan is in [CURRICULUM.md](CURRICULUM.md).

## How it works

```
 ┌──────────────── your machine (127.0.0.1 only) ────────────────┐
 │                                                               │
 │  Browser ── http://localhost:7600 ──► nightshift container    │
 │    game (React + Phaser)               ├─ serves the game      │
 │                                        └─ grader ──REST──┐     │
 │                                                          ▼     │
 │  Browser ── http://localhost:8000 ──► splunk container (10.6)  │
 │    you investigate here                 nightshift app:        │
 │                                         indexes, lookups,      │
 │                                         5 log sources (gz)     │
 └───────────────────────────────────────────────────────────────┘
```

- **`tools/generate-datasets.mjs`** deterministically generates the week of telemetry (≈28k events) with every scenario planted in it, plus the answer key. Same seed, same bytes.
- **`tools/build-answers.mjs`** hashes the answer key into the game (`sha256`, normalized). Answers never ship in plaintext.
- **`grader/`** is a zero-dependency Node service. `/api/health` reports ingestion progress; `/api/check/:id` finds your saved search by name, re-runs it over All time and inspects schedule, alert actions, top result, noise level and columns.
- **`tools/verify-lab.mjs`** answers all 66 data questions with real SPL against the live lab; **`tools/verify-checks.mjs`** runs reference and wrong solutions through every lab check. Run both with `npm run verify`.

## Project layout

```
content/            ← all curriculum: edit lessons/tickets here, no code needed
  week1/dayN/       lesson.md + day.json (tickets, questions, quiz)
  week1/exam.json   the Solo Shift
  reference/        SOP binder pages
  lib/answers.mjs   answer normalization shared by game and tools
game/               React + Phaser client (Vite)
grader/             lab health + Splunk REST checks; serves the built game
lab/
  datasets/         generated log files (gzipped) Splunk monitors
  splunk-app/       indexes, inputs, props/transforms, lookups
tools/              generator, answer hashing, verification
docker-compose.yml  the lab
```

## Development

```bash
npm run gen            # regenerate datasets + answer hashes (after editing the generator)
npm run answers        # re-hash answers (after editing content questions)
docker compose up -d --build   # rebuild the game image
npm run dev            # Vite dev server on :5173 (uses the grader on :7600)
npm run verify         # end-to-end checks against the running lab
```

Adding a ticket: plant the scenario in `generate-datasets.mjs` (call `ans('key', value)` for each fact), reference those keys from `content/.../day.json` questions, run `npm run gen`, add a query for each key to `verify-lab.mjs`, and run `npm run verify`.

## Honesty and safety notes

- **Honour system.** It's open source, so the answers can be derived from the generator. Reading the code instead of doing the search only cheats you.
- **Safe data.** Halcyon Freight, its people and its incidents are fictional. All malicious infrastructure uses reserved documentation IPs (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) and `*.example` domains. No malware, no live exploits.
- **Local only.** Every port binds to `127.0.0.1`. Splunk's management port isn't published at all.
- **Not a certification.** The in-game certificate is a self-assessed training record. Pair this with hands-on platforms (Blue Team Labs Online, LetsDefend, TryHackMe SOC paths, HTB Sherlocks) and a recognised cert if you need one on your CV.

## Credits & license

MIT. See [LICENSE](LICENSE) and [CREDITS.md](CREDITS.md). The office map and character code are adapted from [SkyOffice](https://github.com/kevinshen56714/SkyOffice) (MIT); pixel art by [LimeZu](https://limezu.itch.io/).
