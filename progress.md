# progress.md — handoff (keep under ~1 page)

_Last updated: 6 December 2026_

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
- Version 0.3 published 29 Nov (Phase 1 done): tests, build, permission
  check (internet only) and crash check passed. First crash check run was
  blocked by the emulator's own launcher freezing ("Pixel Launcher isn't
  responding"); the retry passed.

- Step 2.1 chapter list + reader (6 Dec): Chapters button on stories,
  chapter groups, one chapter at a time with Previous / Next. Passes tests
  (light testing; QQ's list/reader pages are hand-written guesses). On
  main; GitHub tests + build passed. Not in an app version yet. Details: docs/steps/2.1-reader.md.

- Step 2.2 reading spot + bookmarks (6 Dec): Continue card/button, ✓ and ●
  on chapters, press and hold → bookmark with note / copy, per-story list.
  Full testing: all tests on 3 sizes, 2 reviewer rounds fixed. On main;
  GitHub tests + build passed (3rd upload: GitHub's newer browser found
  a real press-and-hold bug, then a test-setup bug). Crash check runs
  with version 0.4. Details:
  docs/steps/2.2-reading-spot-bookmarks.md.

## Half-done or broken
- Nothing else known in the app.

## Not yet checked by owner
- Version 0.1 (passes tests): installs on the phone; pages, rotation and
  Back work there.
- Version 0.2: 22 of 31 checks work, 8 not tried. List: docs/owner-checks.md.
- Version 0.3: refresh sign, search and forum filters (new checks in
  docs/owner-checks.md). Search/filters were built on hand-written pages.
- Step 2.1 (#39–#43), once in a version. Built on hand-written QQ pages.
- Step 2.2 on the phone, once in a version (press and hold feel, Android's
  own menu not appearing, Continue landing on the right line).

## Next
1. Owner tries 0.3 on the phone (docs/owner-checks.md); fix what real QQ
   pages get wrong (search, filters, and now chapter lists).
2. Next: version 0.4 (steps 2.1 + 2.2) in a fresh session (strongest
   model) with full release checks; add "scroll a very long chapter" to
   the crash check.
3. Then step 2.3: text size, font, spacing; hide images/spoilers.

## Open questions and ideas
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.
- Swipe from the left edge to open the side bar was left out (clashes with
  Android's Back swipe). Owner may still want it.
- Pictures QQ only shows to members may not load in posts (to check on phone).

## Reminders
- This note is newer on the work branch ccr-0ab85080-t9u55l than on main
  (kept off main to avoid a 4th GitHub run); copy it to main with 0.4.
- Since 6 Dec, sessions save to their own work branch on GitHub; GitHub
  only builds from main; since 6 Dec the owner allows copying finished
  work to main without asking.
- Since 29 Nov the workspace can't open QQ pages (blocked), so new samples
  are hand-written (tests/fixtures/qq-madeup/); NSFW/logged-in pages can
  only be checked on the phone. Changing GitHub settings from the workspace
  is also blocked: the owner does it on github.com.
- Android build tools could be downloaded before, but on 29 Nov a download
  from Maven failed here (404), so 0.2 was built on GitHub only. The
  pretend phone only runs on GitHub.
