# progress.md — handoff (keep under ~1 page)

_Last updated: 14 November 2026_

## Done
- Phase 0: questions answered, notes written, GitHub backup confirmed.
- Step 1.1: app skeleton. Dark theme, teal highlight, bottom menu (Forums,
  Library, History, Account) with "Coming soon" pages; tests and screen
  checks set up. Details: docs/steps/1.1-app-skeleton.md.
- Step 1.2: Android app built, signed and crash-checked on GitHub on every
  save; all checks pass for version 0.1 (not yet on the Releases page:
  this workspace can't create version labels on GitHub; owner to choose how). Back button fixed (found
  by the crash check). Two independent reviews done. Signing key locked with
  the owner's GitHub secret. Details: docs/steps/1.2-android-build.md.

## Half-done or broken
- Nothing broken. Waiting for the owner to confirm 0.1 installs and works
  on the phone.

## Next
- Owner installs 0.1 and reports back; then step 1.3 (browse forum sections
  and thread lists; show a layout picture first).

## Open questions and ideas
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.
- Back button history: now every page switch is one Back step (30 switches =
  30 presses to leave). Many apps instead go back to Forums, then leave.
  Ask the owner which they prefer.

## Reminders
- Logged-out QQ pages can be fetched from the workspace for test samples;
  NSFW/logged-in pages can only be checked on the phone.
- Project copies of the notes were last updated at the end of Phase 0.
- Full test run is ~2 min (crash-check script tests ~110 s).
