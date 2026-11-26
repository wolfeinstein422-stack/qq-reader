# progress.md — handoff (keep under ~1 page)

_Last updated: 26 November 2026_

## Done
- Phase 0: questions answered, notes written, GitHub backup confirmed.
- Step 1.1: app skeleton. Dark theme, teal highlight, bottom menu (Forums,
  Library, History, Account) with "Coming soon" pages; tests and screen
  checks set up. Details: docs/steps/1.1-app-skeleton.md.
- Step 1.2: Android app built, signed and crash-checked on GitHub; version
  0.1 published on the Releases page (GitHub posts each new version by
  itself after all checks pass). Back button fixed (found by the crash
  check). Signing key locked with the owner's GitHub secret. Details:
  docs/steps/1.2-android-build.md.
- Build follows the 26 Nov rules: crash check only for new versions or
  Android/check changes (tested on past saves); crash check script tests in
  `npm run test:crash-check`.
- Rules (26 Nov): "Early versions" and "Avoiding long waits" merged from the
  Project; then setup guide v2.0 merged in (light/full testing etc.).

## Half-done or broken
- Crash check fails since the saved pretend phone was added (commit
  7161cf0; tests and build pass). The emulator's launcher kept freezing
  ("Pixel Launcher isn't responding"), menu taps were lost, and the app
  was once restarted by Android. Only change since the last pass: starting
  from the saved phone (snapshot cache), so that's the likely cause. Not an
  app bug: 0.1 passed on the same checks before.

## Not yet checked by owner
- Version 0.1 (passes tests): installs on the phone; pages, rotation and
  Back work there.

## Next
1. Fix the crash check (one GitHub run, light testing): first try removing
   the saved pretend phone (cache steps in android.yml) to confirm the
   cause; if it passes, either leave it out or retry saving with
   animations off and a longer settle. Ask the owner before going past ~3
   runs.
2. Step 1.3: forum sections and thread lists (layout picture first).

## Open questions and ideas
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.
- Back button: every page switch is one Back step (30 switches = 30
  presses to leave). Many apps go back to Forums first, then leave. Ask the
  owner which they prefer.
- Rule clash: "label each finished phase in Git (phase-1-done)" can't be
  done from Claude's workspace (it can't push labels). Suggested fix: let the
  GitHub build add the phase label, like it does for versions. Needs the
  owner's OK.

## Reminders
- Logged-out QQ pages can be fetched from the workspace for test samples;
  NSFW/logged-in pages can only be checked on the phone.
- Android build tools can be downloaded into the workspace (local builds
  work); the pretend phone only runs on GitHub.
