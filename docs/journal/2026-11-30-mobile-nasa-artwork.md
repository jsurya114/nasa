# Mobile: NASA artwork and the company Expo account

| Field | Value |
|---|---|
| Date | 2026-11-30 |
| Author | Jayasoorya, with Claude Code (Claude Sonnet 5.5) |
| Issue / PR | none / pull request into `develop` (see the PR) |
| Branch | `build/mobile-nasa-artwork` (from `develop`) |
| Type / scope | `build(mobile)` |
| Files touched | `mobile/assets/icon.png`, `splash-icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `mobile/app.config.js` (one line: `owner`), `mobile/app.config.test.js`, `mobile/test-fixtures/expo-placeholder-splash-icon.png` (new), `.github/workflows/ci.yml` (mobile build-configuration step), this entry. |
| Reserved files touched | `mobile/` is Jasil's area (OWNERSHIP.md). Changed with the repository owner's go-ahead in this session, for the first Android build. |

**What and why.** The production build refuses Expo's placeholder artwork (PR #354), so the first Google Play build could not run. The five app images are now made from NASA's logo (`Frontend/src/assets/logo.png`, its purple background made transparent): the app icon is the white and orange logo on the brand purple `#4C2A85`; the splash is the logo on the splash colour already in the config; the Android adaptive icon has the logo inside the safe zone on a purple layer, and a white-only version for themed icons. `favicon.png` (web only) is unchanged.

**Expo owner.** The Expo project `nasa-logistics` was created in the company account `nasa-logistics-carriers-llc`. The person who signs in to build also has a personal account, so `owner` now names the company account; without it Expo looks for the project in the personal account and stops.

**Tests.** The placeholder test assumed `assets/` still held Expo's images. It now copies the real assets, puts Expo's placeholder splash back (kept as a 17 KB fixture) and checks production still refuses it, and checks that the shipped artwork passes. The CI step "Check the build configuration" had the same assumption and now does the same: production with `assets/` must load, and a temporary copy with the placeholder splash put back must be refused (pointed out by Jasil in review).

**Database.** None. **Config and dependencies.** None in the repository. The build settings (`EAS_PROJECT_ID`, `NASA_APP_ID=com.nasaroutes.app`, `NASA_WEB_ORIGIN`, `NASA_API_ORIGIN`, `GOOGLE_SERVICES_FILE`) go into Expo's environment variables for the project, not into files. **Money impact.** None.

**Tested.** `mobile` suite 90 passed (after `npm ci`, as the local `node_modules` was missing `expo-notifications`). The production config loads with the real app ID, project ID and owner. Each image was checked by eye. **Not tested:** an EAS build; the icon on a real Android phone (round, squircle and themed masks); the splash on a device.

**Risks and follow-ups.** `docs/MOBILE_STORE_READINESS.md` still says the icons are placeholders and the Android notification small icon is not started; Jasil to update it. The notification small icon still needs a white, transparent image.
