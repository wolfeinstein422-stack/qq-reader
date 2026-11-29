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
1. Step 1.3: forum sections, thread lists and side bar. Layout approved
   29 Nov (docs/design.md → Look and feel). Full testing (real QQ content).
2. Step 1.4: thread page; layout approved 29 Nov (same place).
3. Steps 1.5 and 1.6: choices made 29 Nov (same place). All Phase 1
   choices are made; step 1.7 (Search QQ) details can wait until it is built.
Owner wants these built back to back, one step per chat (strongest model),
each tested and saved before the next; owner only installs each version
and reports problems. Phase 2 choices wait until the thread page is on the
phone. Login (1.5) gets the strongest-model review.

## Open questions and ideas
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.

## Reminders
- Logged-out QQ pages can be fetched from the workspace for test samples;
  NSFW/logged-in pages can only be checked on the phone.
- Android build tools can be downloaded into the workspace (local builds
  work); the pretend phone only runs on GitHub.
