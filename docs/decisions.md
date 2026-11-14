# decisions.md

Format: **date · decision.** Why.

## Decisions
- **2026-11-14 · Personal, read-only app for the owner only.** Owner's choice.
- **2026-11-14 · Installable Android app, not a browser web page.** Browsers
  block one site reading another; an installed app can read QQ directly,
  keeps the login on the phone, needs no server, and can run background alerts.
- **2026-11-14 · Capacitor + TypeScript + Preact + Vite.** Web-style code is
  quick to build and test; Preact is small and fast for smooth scrolling;
  Capacitor turns it into an Android app.
- **2026-11-14 · Android build runs on GitHub Actions.** Owner has no coding
  tools; GitHub builds the install file for free.
- **2026-11-14 · Dark theme only.** Owner's choice.
- **2026-11-14 · Never store the QQ password; keep only the session on the
  phone.** Safety rule.
- **2026-11-14 · Gentle page requests (~1/second max).** Avoid burdening QQ
  or getting the account flagged.
- **2026-11-14 · Four phases instead of eight.** Owner asked for no extra
  phases; related work merged (login into Phase 1, offline into Phase 2,
  alerts with library). Future features come after release, not as a phase.
- **2026-11-14 · Release check before every APK.** Owner's rule: each version
  is tested for crashes on a pretend phone, checked for battery, storage and
  permission problems, and reviewed before the APK is shared. Previous APK kept.

- **2026-11-14 · Teal highlight colour.** Owner's choice; kept as one
  setting so it can be changed later.
- **2026-11-14 · Bottom menu: Forums, Library, History, Account.** Owner
  accepted the suggested four sections.
- **2026-11-14 · Vitest for quick checks, Playwright for screen checks.**
  Vitest runs fast with Vite; Playwright opens the app in a real browser at
  phone sizes, so layout problems are caught without a phone.
- **2026-11-14 · Block outside scripts in the app (Content Security Policy).**
  Extra protection so nothing copied from QQ can run.

## Sources of outside material
- None yet.

## Index of docs/steps/
- `docs/steps/1.1-app-skeleton.md`: app shell, menu, theme, test setup.
