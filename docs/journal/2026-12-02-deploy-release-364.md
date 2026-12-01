# Deploy of release #364 to production

| Field | Value |
|---|---|
| Date | 2 December 2026 (00:11 to 00:20 IST; 1 December 18:41 to 18:50 UTC) |
| Author | Jayasoorya Suryadas, with Claude Code |
| Pull request | #364 (release develop to main: #356, #357, #358, #361, #362, #363) |
| Type and scope | docs(repo) |
| Files touched | This file only. No reserved file. |

## What was done

Followed `docs/infra/DEPLOY_RUNBOOK.md`, route B (folder swap).

1. Checks before: `/healthz` ok, the instance InService and healthy, `nasa-prod-cpu-high` and `nasa-prod-no-instances` OK, no upload or pay run in the log, the Everee check of 18:30 UTC had run.
2. RDS snapshot `nasa-pre-release-2026-12-02`, waited until `available`.
3. Migration `Backend/migrations/2026-11-27-admin-payroll-access.sql` run on production in one transaction: `admin.can_use_payroll` added (boolean, not null, default false), off for every admin. Rollback: `2026-11-27-admin-payroll-access.rollback.sql`.
4. Packed `origin/main` at `e948ba10` with `package-backend.sh`: `backend-e948ba10.tgz` and `backend-latest.tgz`. The previous build in the bucket is `backend-dea46c8.tgz`.
5. Route B swap. The leftover `Backend.prev` from the 28 Nov deploy was renamed `Backend.prev-20261128` first (the swap's guard stops on it), as the earlier deploys did. The old code is now in `Backend.prev`.

## Checks after

- `/healthz` ok, locally and on `api.nasaroutes.com`; the service is active; "Scheduled jobs are on" logged once; no ERROR since the restart.
- Unauthenticated admin and driver calls answer 401, as before.
- Vercel built the frontend from `main` (status success).
- The Everee check at 19:00 UTC ran normally on the new code (one payment checked, same result as before the deploy), still no ERROR.

## Money impact

#363 changes daily delivery counts for days rebuilt from now on (parcels sharing a sequence number count separately). Days already in the database change only when their daily file is uploaded again; paid days never change.

## Follow-ups

- Re-upload the affected unpaid daily files so their counts are rebuilt.
- `/opt/nasa` holds `Backend.prev`, `Backend.prev-20261125`, `-20261127`, `-20261128` and three `release-*` folders. Delete the old ones after a few clean days.
- Payroll for chosen admins stays off until the super admin switches it on for an admin.
