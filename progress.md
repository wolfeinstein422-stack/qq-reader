# progress.md — handoff (keep under ~1 page)

_Last updated: 29 November 2026 (late evening)_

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
- Steps 1.3–1.6 (29 Nov, one chat, owner's choice): forums + thread lists +
  side bar, thread page, log in/out, Account page. Light tests after each,
  full testing at the end; version 0.2. Details: docs/steps/1.3–1.6.
- Pull-to-refresh sign (29 Nov): spinner while reloading, then "Updated"
  for ~1 s; nothing shown if the reload fails. Passes tests.
- Step 1.7 Search QQ (29 Nov): all of QQ's search options, read from QQ's
  own form. Passes tests (made-up QQ pages; real QQ unchecked). Details:
  docs/steps/1.7-search.md.
- Step 1.8 forum filters (29 Nov): QQ's sort and filters on each forum,
  chips, remembered per forum. Passes tests (made-up QQ pages). Details:
  docs/steps/1.8-forum-filters.md.

## Half-done or broken
- GitHub stopped starting builds on 29 Nov ~17:34 UTC ("payments have failed
  or spending limit"). Owner to choose: wait for reset, fix billing, or make
  the project public. No new APK or release until fixed.
- Nothing known. GitHub builds for 1.3–1.5 failed until the lowest Android
  version was raised to 8 (login add-on needs it) and a too-short scroll
  test was fixed.

## Not yet checked by owner
- Version 0.1 (passes tests): installs on the phone; pages, rotation and
  Back work there.
- Version 0.2: 22 of 31 checks work, 8 not tried, 1 unclear (pull to
  refresh gives no sign it reloaded). List: docs/owner-checks.md.

## Next
1. Owner finishes the 8 untried checks (reminder set for 30 Nov, 7 pm India
   time, in the 29 Nov chat). Pull-to-refresh sign now built.
2. Phase 1 release: crash + permission checks only (short), no reviewer.
Then Phase 1 ends with a new version; Phase 2 choices wait until the thread
page is checked on the phone.

## Open questions and ideas
- Search and forum filters were built on hand-written pages; check on the
  phone that QQ's real forms and results read correctly.
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.
- Swipe from the left edge to open the side bar was left out (clashes with
  Android's Back swipe). Owner may still want it.
- Pictures QQ only shows to members may not load in posts (to check on phone).

## Reminders
- Logged-out QQ pages can be fetched from the workspace for test samples;
  NSFW/logged-in pages can only be checked on the phone.
- Android build tools could be downloaded before, but on 29 Nov a download
  from Maven failed here (404), so 0.2 was built on GitHub only. The
  pretend phone only runs on GitHub.
