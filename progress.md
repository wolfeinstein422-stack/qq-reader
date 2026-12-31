# progress.md — handoff (keep under ~1 page)

_Last updated: 31 December 2026 (v0.9)_

## Done
- Phases 0–2 (v0.1–v0.6): skeleton, Android build, forums, threads, login,
  Account, search, filters, reader, reading spot, bookmarks, settings, find
  in page, offline saving. Details in docs/steps/1.x and 2.x files.
- Version 0.7 (14 Dec) = Phase 3, built in one chat (owner's choice, phone
  check postponed); full testing, reviewer (13 findings, all fixed):
  3.1 Library list · 3.4 History · 3.2 Watched threads (made-up page,
  unconfirmed) · 3.3 New / N new badges · 3.5–3.6 background checks and
  alerts (new Android code, permission ACCESS_NETWORK_STATE). Details in
  docs/steps/3.x files.

- Version 0.8 (22 Dec): links to one post open at that post; member card and
  profile page (docs/steps/4.0-member-profiles.md). Very light testing
  (owner's choice), no reviewer.

- Version 0.9 (31 Dec): story page with tappable tags, Reader mode, thread
  lists like QQ's (docs/steps/4.0-story-overview.md, 4.0-reader-mode.md,
  4.0-thread-lists.md). Full tests here, reviewer (7 findings, all fixed).
  Published on the Releases page after the crash check passed.

- Built and lightly tested, on the work branch only (31 Dec): version number
  in ☰ and Settings; keep the screen on (src/keepAwake.ts, Android part not
  compiled yet); Library find and sort; highlight colour, pure black, margins.

## Half-done or broken
- Nothing else known in the app.

## Not yet checked by owner
- Story overview: #86–#88. Reader mode: #89–#91.
  Thread lists: #92–#94.
- Version 0.8: #82–#85 (post links, member card, profile lists).
- Version 0.1 (passes tests): installs on the phone; pages, rotation and
  Back work there.
- Version 0.2: 22 of 31 checks work, 8 not tried. List: docs/owner-checks.md.
- Version 0.3: refresh sign, search and forum filters (new checks in
  docs/owner-checks.md). Search/filters were built on hand-written pages.
- Owner chose (14 Dec) to skip phone checks for now; all stay listed.
- Version 0.5: #50–#58 (reading settings, hide pictures/spoilers, menu tap).
- Version 0.6: #59–#68 (find in page, saving, background notification,
  offline reading, Library). Background saving on HyperOS especially.
- Phase 3 steps: #69–#81 (Library list, History, Watched threads, read
  marks, background checks). Owner chose (14 Dec) to keep checks for later.
- Version 0.4: #39–#49 in docs/owner-checks.md (chapter list and reader
  were built on hand-written QQ pages; press and hold feel; Continue
  landing on the right line; very long chapters).

## Next
1. Owner: phone check (most important now: login, watched threads,
   background checks; docs/owner-checks.md #69–#81 and older).
2. Phase 4 (release, v1.0): plan the steps with the owner first.

## Open questions and ideas
- Owner's picks (31 Dec), one at a time, pictures first where the look changes.
  **No APK for each step (owner, 31 Dec): build every pick on the work branch,
  don't put them on main; a separate thread then combines all threads' work,
  and the owner is told before the final APK is built.** Groups below are only
  the order:
  0.10 = backup file (the owner saves it; picture shown, OK pending),
  version number, keep the screen on, find and sort in the Library, colours
  and side margins (all built except the backup).
  0.11 = shelves with private notes; option to hide tags/authors in lists.
  0.12 = options: save new chapters automatically, volume buttons turn the
  page, home screen button that opens the last story.
  0.13 = open QQ links in the app, search inside a whole saved story, reading
  log (read per week, finished stories). 0.14 = follow authors with alerts,
  app lock by the phone's own lock (no separate PIN; security: full testing),
  export a saved story as an e-book (confirm first: changes the rule that
  saved chapters stay on the phone).
  Shown but not picked: saved searches, time left in a chapter (9), auto-scroll, read-aloud.
- Future-feature ideas the owner hasn't picked yet: auto-scroll, read-aloud,
  time left, use on a computer. Never treat these as approved.
- Swipe from the left edge to open the side bar was left out (clashes with
  Android's Back swipe). Owner may still want it.
- Pictures QQ only shows to members may not load in posts (to check on phone).
- Quick tests take ~65 s (aim: 30 s). Faster needs reorganising older tests.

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
  and run `ANDROID_HOME=/opt/android-sdk ./gradlew testDebugUnitTest
  assembleDebug` in android/ (after `npm run build && npx cap sync android`).
  The pretend phone still only runs on GitHub.
- GitHub commands that use GitHub's GraphQL are blocked from the workspace
  (e.g. `gh release list`); `gh run list/view/watch`, `gh release view` and
  `gh api repos/...` work.
