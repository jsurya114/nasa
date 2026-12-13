# Deploy of release #372 to production

| Field | Value |
|---|---|
| Date | 13 December 2026 (23:09 to 23:16 IST; 17:39 to 17:46 UTC) |
| Author | Jayasoorya Suryadas, with Claude Code |
| Pull request | #372 (release develop to main: #369, #370) |
| Type and scope | docs(repo) |
| Files touched | This file only. No reserved file. |

## What was done

Followed `docs/infra/DEPLOY_RUNBOOK.md`, route B (folder swap). No migration and no new setting in this release.

1. Checks before: `/healthz` ok, the instance InService and healthy, `nasa-prod-cpu-high` and `nasa-prod-no-instances` OK, no upload or pay run in the log.
2. Packed `origin/main` at `b6681984` with `package-backend.sh`: `backend-b6681984.tgz` and `backend-latest.tgz`. The previous build in the bucket is `backend-8aaf400a.tgz`.
3. Route B swap, restart at 17:41:22 UTC, between two Everee checks. The leftover `Backend.prev` from the 11 Dec deploy was renamed `Backend.prev-20261211` first. The old code is now in `Backend.prev`.

## Checks after

- `/healthz` ok, locally and on `api.nasaroutes.com`; the service is active; "Scheduled jobs are on" logged once; no ERROR since the restart.
- The $0 change of #370 is in the running folder.
- Vercel built the frontend from `main` (status success).
- The Everee check at 17:45 UTC ran normally on the new code, still no ERROR.

Not checked: pressing "Force mark as paid" for a $0 driver, or opening Daily drivers as an ordinary admin, on the live site.

## Money impact

None.

## Follow-ups

- `/opt/nasa` holds several `Backend.prev*` and `release-*` folders from earlier deploys. Delete the old ones after a few clean days.
