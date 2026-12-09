# Lab Setup

The game runs in your browser. Investigations happen in a **real Splunk Enterprise** running on your machine in Docker.

## Requirements
- **Docker Desktop** (Windows/macOS) or Docker Engine + Compose (Linux)
- **8 GB RAM** free for Docker (Splunk needs about 4 GB), 10 GB disk
- Apple Silicon Macs: enable *Use Rosetta for x86/amd64 emulation* in Docker Desktop settings (the Splunk image is amd64 only)

## Start
```bash
git clone <this repo>
cd night-shift-soc
docker compose up -d
```
First start downloads Splunk (~1.5 GB) and takes 3-6 minutes to initialise. Then:

| What | URL | Login |
|---|---|---|
| **The game** | http://localhost:7600 | (none) |
| **Splunk** | http://localhost:8000 | `admin` / `NightShift2026!` |

Both are bound to `127.0.0.1` only; nothing is exposed to your network.

## Check it's working
In the game: **Console → Lab** shows Splunk status and per-index ingestion. All four indexes should turn green within a few minutes of Splunk starting.

## Everyday use
```bash
docker compose stop      # end of session (keeps your saved searches)
docker compose start     # next session
docker compose logs -f splunk   # if something looks wrong
```

## Reset everything
```bash
docker compose down -v   # deletes Splunk data and your saved searches
docker compose up -d
```

## License note
The Splunk container runs **Splunk Enterprise with its 60-day trial license**, which is enough for this 6-week program and keeps alerting enabled. You're accepting Splunk's license terms when you start it (see `docker-compose.yml`). After 60 days, reset the lab (above) to start a fresh trial.

## Troubleshooting
| Symptom | Fix |
|---|---|
| Lab panel: "Cannot reach Splunk" | Splunk is still starting: `docker compose logs -f splunk` until you see *Ansible playbook complete*. |
| Index counts stuck below expected | `docker compose restart splunk`. Monitor inputs re-check on start. |
| Search finds nothing | Time picker → **All time**. The data is from March 2026. |
| Port 8000 in use | Change `127.0.0.1:8000:8000` to e.g. `127.0.0.1:8001:8000` in docker-compose.yml. |
