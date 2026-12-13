# Driver and admin forms no longer take the browser's saved password

| Field | Value |
|---|---|
| Date | 2026-12-13 |
| Author | Jayasoorya Suryadas, with Claude Code (Claude Sonnet 5.5) |
| Issue / PR | none / see the pull request |
| Branch | `fix/admin-form-autofill` |
| Type / scope | `fix(admins)` |
| Files touched | Frontend: `reuse/AddDriverForm.jsx`, `reuse/AddAdminForm.jsx`, `reuse/AddDriverForm.test.jsx`. Journal entry. |
| Reserved files touched | None |

**What and why.** The client reported seeing their own password filled into the password box of drivers. The password boxes of the Add / Edit driver and
admin forms did not say they are for a new password, so a browser could fill in the signed-in person's saved one.

- Both password boxes of both forms now use `autocomplete="new-password"`; name, email and driver code use `autocomplete="off"`.

**Database.** None. **Config and dependencies.** None. **Money impact.** None.

**Tested.** Frontend `AddDriverForm` and `AddUsers` tests, and the build.

**Not tested.** In a real browser with a saved password.

**Follow-ups.** If a driver was saved while their password boxes were filled this way, give that driver a new password.
