# Reset button for a driver whose Everee setup is held

| Field | Value |
|---|---|
| Date | 11 December 2026 |
| Author | Jayasoorya, with Claude Code |
| Issue / PR | none |
| Branch | `feat/everee-reset-setup` |
| Type / scope | `feat(payroll)` |
| Files touched | `Backend/services/payments/everee/resetOnboarding.js` (new), `Backend/controllers/payroll/evereeWorkerController.js`, `Backend/routes/payrollRoutes.js`, `Backend/tests/evereeResetOnboarding.test.js` (new), `Frontend/src/components/Admin/ResetSetupButton.jsx` (new), `Frontend/src/components/Admin/PaymentSetupOverview.jsx` and its test |
| Reserved files touched | None |

**What and why.** When a driver's Everee setup is held as "Needs review" (for example because their phone number matches a worker that already exists), the hold stayed even after the cause was fixed, and only a database change could remove it. The super admin now has a **Reset setup** button for that driver on Payroll > Driver payment setup. It removes the held setup record, so the driver can start payment setup again and every check runs again.

- New route `POST /admin/payroll/everee/workers/reset` with `{ cityId, driverId }`, super admin only.
- Refused for a driver who is linked to an Everee worker, for one an admin unlinked, when nothing is held, and for 10 minutes after Everee was asked to create a worker without a clear result.
- The button is not shown for holds that already have their own way out (changed contact details, unlinked worker, link not verified).
- Nothing is sent to Everee. Each reset is written to `everee_onboarding_events` with the admin's ID and the earlier reason.

**Database.** No schema change. A reset deletes one row of `everee_onboarding` (state `needs_review`) and adds one event row.

**Config and dependencies.** None.

**Money impact.** None. Links, payments and pay amounts are not touched.

**Tested.** Backend suite 393 passed, 0 failed (database tests skipped there). On a local test database: the new reset tests and the existing onboarding, readiness, admin linking and contact review tests, 35 passed. On localhost over HTTP: no token 401, driver and city admin 403, bad input 400, nothing held 409. Frontend: 76 of 83 test files passed in the full run; the other 7 hit the 5 second time limit on a busy machine and passed (108 tests) with a longer limit. Frontend build passed. **Not tested:** the page was not clicked through in a browser; nothing was run against Everee or production.

**Risks and follow-ups.** After a reset, a driver whose phone or email still matches another worker is held again, so fix the details first. A driver who was unlinked by an admin still has to be linked again with "Look up in Everee".
