# progress.md — handoff (keep under ~1 page)

_Last updated: 29 November 2026_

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
- Nothing. Crash check passes again (29 Nov): the saved pretend phone was
  removed, so each check starts a fresh one (a few minutes slower).

## Not yet checked by owner
- Version 0.1 (passes tests): installs on the phone; pages, rotation and
  Back work there.

## Next
1. Step 1.3: forum sections and thread lists (layout picture first).

## Open questions and ideas
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.
- Side bar (owner asked, 29 Nov): open from the left to jump to Forums and
  other pages. Undecided: does it replace the bottom menu or sit alongside
  it, and what else goes in it. Show a layout picture before building.
- Rule clash: "label each finished phase in Git (phase-1-done)" can't be
  done from Claude's workspace (it can't push labels). Suggested fix: let the
  GitHub build add the phase label, like it does for versions. Needs the
  owner's OK.

## Reminders
- Logged-out QQ pages can be fetched from the workspace for test samples;
  NSFW/logged-in pages can only be checked on the phone.
- Android build tools can be downloaded into the workspace (local builds
  work); the pretend phone only runs on GitHub.
