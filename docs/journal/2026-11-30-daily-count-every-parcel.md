# Daily upload: count every parcel, even when two share a sequence number

| Field | Value |
|---|---|
| Date | 2026-11-30 |
| Author | Jayasoorya, with Claude Code (Claude Sonnet 5.5) |
| Issue / PR | none / pull request into `develop` (see the PR) |
| Branch | `fix/daily-count-every-parcel` (from `develop`) |
| Type / scope | `fix(excel)` |
| Files touched | `Backend/services/admin/dailyByName/planDailyDrivers.js`, `Backend/services/admin/dailyByName/dailyByNameStore.js`, `Backend/services/driver/journeyQueries.js` (one line in the journey edit), `Backend/tests/planDailyDrivers.test.js`, `Backend/tests/dailyByNameStore.test.js`, this entry. |
| Reserved files touched | None (`excelFileQueries` and `fileUploadsController` are unchanged). |

**What and why.** The client found a daily driver with 122 delivered parcels in the carrier file but 120 in the app. The carrier had given two pairs of different parcels (different tracking numbers, different addresses) the same sequence number. The app keeps one delivery per route, sequence and day (`seq_route_code`, unique per day), so each pair was merged into one delivery and one parcel was lost from the count, the first/double-stop split and the pay.

**The fix (daily upload with drivers found by name, the mode that is on in production).** Each parcel is now a delivery. The first parcel on a sequence number keeps the usual code (`182-DFW 041 B-1`); another parcel on the same number gets `#2`, `#3` in file order (`182-DFW 041 B-1#2`), so the unique code per day still holds and the staging rows match their own delivery. The same tracking number listed twice is still one parcel; a row without a tracking number on a number that already has one is taken as that parcel. Editing the journey afterwards keeps the `#n` ending (it used to rebuild every code from the sequence number). A re-upload creates nothing twice. The old method (switch off, days from hand-entered ranges) is unchanged.

**Database.** No schema change. **Config and dependencies.** None.

**Money impact.** Only days whose file has different parcels on one sequence number change: each extra delivered parcel is counted as a first stop or a double stop by address, as any other parcel. The client's example day on the mock server (production limits, switch on), same file: before 120 delivered (103 first stops + 17 double stops, 1 not scanned), driver pay 103 x 1.60 + 17 x 0.25 = 169.05; after 122 delivered (105 + 17, 1 not scanned), 105 x 1.60 + 17 x 0.25 = 172.25. Paid days are never rebuilt, so paid history does not change; an unpaid day is corrected when its file is uploaded again.

**Tested.** Backend suite: 393 passed, 110 skipped (database tests), 0 failed. Planner tests (new: two parcels on one number become two deliveries with `#2`, `#3`; the same tracking number twice is one; a row without a tracking number joins the number's parcel). Database test on a local copy, rolled back (new: a day with a shared number gives 4 deliveries, the same after a re-upload and after a journey edit). On the mock server: develop reproduced 120; this branch gave 122, each shared-number parcel with its own address, and a second upload left 122 and 123 deliveries. **Not tested:** production; a file where a shared number also crosses drivers (the existing clash rules decide that by sequence, as before).

**Risks and follow-ups.** After release, re-upload the affected unpaid days so their counts are corrected. Codes with `#n` are new; anything reading `seq_route_code` as "sequence-route" still sees the same start.
