# Live data: a test driver for Google Play's reviewers

| Field | Value |
|---|---|
| Date | 2026-11-30 |
| Author | Jayasoorya, with Claude Code (Claude Sonnet 5.5) |
| Issue / PR | none / pull request into `develop` (see the PR) |
| Branch | `docs/play-review-test-driver` (from `develop`) |
| Type / scope | `docs(drivers)` |
| Files touched | This entry only. |
| Reserved files touched | None. |

**What and why.** Google Play needs a working sign-in for its reviewers ("Sign in details" in Play Console). At the owner's request a test driver was added to the **production** database, in its own test city so reviewers see no real routes, drivers or pay.

**Data change (production, 30 Nov 2026 about 02:10 IST, one transaction, after a read-only check that none of the names existed):**

- `city` id 55: job `Play Review (test)`, city code `PLAYREV`, `WEEKLY`, enabled.
- `routes` ids 193 and 194: `101` and `102` in that city, all prices 0.
- `drivers` id 1002: name `Play Reviewer`, driver code 990001, enabled, time zone `America/Chicago`, agreement marked signed (signature name `Play Reviewer`, joining date 2026-11-30), **no driver type**. The email is a `+alias` of the company inbox. The password was generated on the owner's laptop and only its bcrypt hash (10 rounds, as the app uses) was sent; it lives in Play Console's sign-in fields and the owner's private notes, nowhere in the repository.

No backup was taken: three new rows, nothing existing changed.

**Rollback** (only if no journeys or pay were ever recorded for this driver):

```sql
BEGIN;
DELETE FROM drivers WHERE id = 1002 AND driver_code = 990001;
DELETE FROM routes WHERE id IN (193, 194) AND job = 'Play Review (test)';
DELETE FROM city WHERE id = 55 AND city_code = 'PLAYREV';
COMMIT;
```

**Tested.** Signed in through the live API: success, agreement signed. Everee status `classification-required` with `blockedBy` none, QuickBooks `not-required`, so no setup screen locks the reviewer. The test session was logged out.

**Config and dependencies.** None. **Money impact.** None: the city has no deliveries; it will show in city lists and dashboards with zero figures.

**Risks and follow-ups.** Admins will see "Play Review (test)" in city lists and dropdowns. Keep the driver's password unchanged while the app is in review, and do not record work for this driver.
