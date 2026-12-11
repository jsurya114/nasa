# Daily drivers page is for the super admin only

| Field | Value |
|---|---|
| Date | 11 December 2026 |
| Author | Jayasoorya Suryadas, with Claude Code |
| Pull request | into develop |
| Branch | `feat/daily-drivers-superadmin` |
| Type and scope | feat(admins) |
| Files touched | `adminRoutes.js`, `dailyMatchController.js` (comment), `App.jsx`, `Nav.jsx`, `DailyByNameResult.jsx`, tests. No reserved file. |

## What and why

The owner asked that only the super admin use the Daily drivers page.

- The menu shows Daily drivers to the super admin only, and other admins who open its address are sent to the dashboard.
- The four Daily drivers API routes accept the super admin only.
- After a daily upload, other admins see no Match link; the notes tell them to ask the super admin. They can still upload files.

## Database, config, dependencies

None.

## Money impact

None. Matching and pay logic are unchanged; only who may save a match changed.

## Tested

- Backend `npm test`: 394 pass, 0 fail, 111 skipped.
- Local API: no token 401; city admin and driver 403 on the Daily drivers routes; super admin 200, bad input 400.
- Frontend: all 688 tests; on a busy machine some timed out in a full run and passed when run again. Build passed.

Not tested: clicking through in a browser.

## Follow-ups

- When a city admin's daily upload has a name that is not matched, the super admin now has to match it.
