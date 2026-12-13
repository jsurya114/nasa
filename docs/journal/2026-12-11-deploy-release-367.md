# Deploy of release #367 to production

| Field | Value |
|---|---|
| Date | 11 December 2026 (15:42 to 16:00 IST; 10:12 to 10:30 UTC) |
| Author | Jayasoorya Suryadas, with Claude Code |
| Pull request | #367 (release develop to main: #365, #366) |
| Type and scope | docs(repo) |
| Files touched | This file only. No reserved file. |

## What was done

Followed `docs/infra/DEPLOY_RUNBOOK.md`, route B (folder swap). No migration and no new setting in this release.

1. Checks before: `/healthz` ok, the instance InService and healthy, `nasa-prod-cpu-high` and `nasa-prod-no-instances` OK, no upload or pay run in the log.
2. Packed `origin/main` at `8aaf400a` with `package-backend.sh`: `backend-8aaf400a.tgz` and `backend-latest.tgz`. The previous build in the bucket is `backend-e948ba10.tgz`.
3. Route B swap, restart at 10:15:23 UTC, just after the 10:15 Everee check. The leftover `Backend.prev` from the 2 Dec deploy was renamed `Backend.prev-20261202` first. The old code is now in `Backend.prev`.

## Checks after

- `/healthz` ok, locally and on `api.nasaroutes.com`; the service is active; "Scheduled jobs are on" logged once; no ERROR since the restart.
- The new reset service and route are in the running folder.
- Vercel built the frontend from `main` (status success).
- The Everee check at 10:30 UTC ran normally on the new code, still no ERROR.

Not checked: clicking Reset setup on the live site.

## Money impact

None.

## Follow-ups

- #367 was squash-merged, so the next release pull request will again list files that have already been released.
- `/opt/nasa` holds several `Backend.prev*` and `release-*` folders from earlier deploys. Delete the old ones after a few clean days.
