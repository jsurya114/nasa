# Force mark as paid for a $0 Desi driver

| Field | Value |
|---|---|
| Date | 2026-12-13 |
| Author | Jayasoorya Suryadas, with Claude Code (Claude Sonnet 5.5) |
| Issue / PR | none / see the pull request |
| Branch | `fix/force-paid-zero-desi` |
| Type / scope | `fix(payroll)` |
| Files touched | Backend: `services/payroll/payRuns/paymentRecords.js`, `tests/forcePayment.test.js`. Frontend: `ForcePaymentPanel.jsx`, `RecordPaymentDialog.jsx` and their tests. Journal entry. |
| Reserved files touched | None |

**What and why.** The client reported that a driver whose payment is zero has no way to be marked paid. With QuickBooks payments on, a Desi driver with a $0
statement had no option at all: QuickBooks records no $0 payment, payment by hand is refused for Desi drivers, and the forced mark was hidden and refused for
them. The run could then never show as fully paid.

- A super admin can now force mark a Desi driver as paid when the statement is exactly $0, with QuickBooks payments on. A Desi driver with money to be paid is
  still refused, as before. Local drivers already had the option.
- For a $0 driver the panel says there is nothing to pay, and drops the "paid outside NASA" and double payment wording.

This corrects one line of `2026-11-16-force-mark-driver-paid.md`, which says every Desi driver is refused while QuickBooks payments are on.

**Database.** None. **Config and dependencies.** None.

**Money impact.** None. Only a $0 statement becomes markable; no amount changes and nothing is sent to Everee or QuickBooks.

**Tested.** On a local database copy: `forcePayment` 12 passed, including a new $0 Desi case with QuickBooks payments on. Frontend `payRuns` and `PayRuns`
tests: 93 passed.

**Not tested.** In a browser, or against live data. The live QuickBooks setting was not read.
