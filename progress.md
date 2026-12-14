# progress.md — handoff (keep under ~1 page)

_Last updated: 14 December 2026 (v0.6)_

## Done
- Phase 0 and Phase 1 (v0.1–v0.3): app skeleton, Android build and signing,
  forums, threads, login, Account, search, forum filters. Details in
  docs/steps/1.x files.
- v0.4 (6–13 Dec): chapter list and reader; reading spot and bookmarks.
- v0.5 (14 Dec): reading settings, hide pictures / spoilers, bottom menu hides
  while reading. Details: docs/steps/2.1–2.3.
- Step 2.4 find in page (14 Dec): 🔍 in chapters and threads, highlights,
  "3 of 12", spoilers handled. docs/steps/2.4-find-in-page.md.
- Step 2.5 offline reading (14 Dec): Save whole story / Save chapter, pictures
  option, background saving with a notification (new Android code), Library
  list, Get new chapters, reading offline. docs/steps/2.5-offline.md.
- Version 0.6 (14 Dec) = steps 2.4 + 2.5, ends Phase 2. Full testing here
  (212 unit tests, 81 screen checks on 3 sizes with both fonts, crash check
  script tests, Android build), Opus reviewer: 4 must-fix and 6 should-fix,
  all fixed with tests that fail without the fix. New permissions:
  FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS.
  Crash check now saves a story in the background on the pretend phone.
  Published 14 Dec (GitHub: tests, build, permissions, crash check passed;
  saving in the background took 49 s there; memory 68 / 89 MB). First
  upload's tests timed out on GitHub's slower computers (offline tests got
  more time).

- Step 3.1 Library list (14 Dec): "+ Add to Library" on chapter lists; one
  list with saved stories; Continue spot on each card; remove asks (keep or
  delete saved copy). Light testing: 221 unit tests, 81 screen checks (both
  fonts). Not in a version yet. docs/steps/3.1-library.md.

- Step 3.4 History (14 Dec): History tab lists stories/threads opened,
  newest first; ✕ and Clear. Light testing. docs/steps/3.4-history.md.
- Step 3.2 Watched threads (14 Dec): Library → Watched threads, New badges,
  filter. Built on a made-up page: unconfirmed. docs/steps/3.2-watched.md.
- Step 3.3 read marks (14 Dec): "New" / "3 new" on thread lists since last
  looked; Mark this page read (app only). docs/steps/3.3-read-marks.md.
- Owner asked (14 Dec) to build 3.1–3.6 in one go, phone check postponed
  (docs/decisions.md). Order: 3.4 ✅, 3.2 ✅, 3.3 ✅, 3.5, 3.6, then v0.7.

## Half-done or broken
- Nothing else known in the app.

## Not yet checked by owner
- Version 0.1 (passes tests): installs on the phone; pages, rotation and
  Back work there.
- Version 0.2: 22 of 31 checks work, 8 not tried. List: docs/owner-checks.md.
- Version 0.3: refresh sign, search and forum filters (new checks in
  docs/owner-checks.md). Search/filters were built on hand-written pages.
- Owner chose (14 Dec) to skip phone checks for now; all stay listed.
- Version 0.5: #50–#58 (reading settings, hide pictures/spoilers, menu tap).
- Version 0.6: #59–#68 (find in page, saving, background notification,
  offline reading, Library). Background saving on HyperOS especially.
- Steps 3.1, 3.4, 3.2: #69–#77 (Library list, History, Watched threads, read marks). Owner chose (14 Dec) to keep checks for later.
- Version 0.4: #39–#49 in docs/owner-checks.md (chapter list and reader
  were built on hand-written QQ pages; press and hold feel; Continue
  landing on the right line; very long chapters).

## Next
1. Step 3.5 background checks, then 3.6, then version 0.7.

## Open questions and ideas
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  side margins, use on a computer, a setting to change the highlight colour.
  Never treat these as approved.
- Swipe from the left edge to open the side bar was left out (clashes with
  Android's Back swipe). Owner may still want it.
- Pictures QQ only shows to members may not load in posts (to check on phone).
- Quick tests take ~50 s (aim: 30 s). Faster needs reorganising older tests.

## Reminders
- GitHub's computers draw text in DejaVu Sans (this workspace: Inter), so
  lines wrap differently. Before uploading reader changes, also run the
  screen tests with `FONTCONFIG_FILE=$PWD/scripts/github-fonts.conf`
  (docs/how-to.md). The pretend phone's launcher can freeze; the crash check
  now closes it and redoes itself once.
- Since 6 Dec, sessions save to their own work branch on GitHub; GitHub
  only builds from main; since 6 Dec the owner allows copying finished
  work to main without asking.
- Since 29 Nov the workspace can't open QQ pages (blocked), so new samples
  are hand-written (tests/fixtures/qq-madeup/); NSFW/logged-in pages can
  only be checked on the phone. Changing GitHub settings from the workspace
  is also blocked: the owner does it on github.com.
- Since 14 Dec the Android tools download from Google again: install with
  sdkmanager into /opt/android-sdk (platforms;android-36, build-tools;36.0.0)
  and run `ANDROID_HOME=/opt/android-sdk ./gradlew assembleDebug` in android/.
  The pretend phone still only runs on GitHub.
