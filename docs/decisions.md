# decisions.md

Format: **date · decision.** Why.

## Decisions
November 2026 decisions (Phases 0–1): docs/decisions-2026-11.md.

- **2026-12-06 · Step 2.2 reading spot and bookmarks layout approved**
  (pictures in chat). Owner's choices: "Continue reading" card on the
  chapter list (chapter, how far in, when); thread page's Chapters button
  becomes Continue once started; ✓ finished / ● current chapter marks;
  press and hold a paragraph → sheet with Bookmark, an optional note, and
  Copy text; per-story bookmark list (🔖) with edit note and delete. An
  all-stories bookmark list waits for the Library (Phase 3). Claude's
  choices: spot saved automatically by text position (survives rotation
  and text size), last 200 stories kept, bookmarks never dropped; full
  testing (saves data on the phone).
- **2026-12-06 · Owner gave full GitHub access**, including saving finished
  work to main without asking each time. Repository settings still can't
  be changed from the workspace (blocked by the workspace's own system).
- **2026-12-13 · Version 0.4 = steps 2.1 + 2.2, full release checks.** The
  crash check's "scroll a very long chapter" uses a practice build
  (VITE_PRACTICE=1, `src/practice.ts`): the same app answering from a saved
  public QQ story page bundled inside it, first chapter repeated to ~75,000
  words, opened straight away. Why: the pretend phone has no QQ login, real
  QQ may block GitHub's machines, and this sends no requests to QQ. The
  practice APK is built only when the crash check runs, kept in its own
  1-day artifact "practice-apk-NOT-FOR-PHONE" (never install it: it would
  replace the real app) and never published; the APK check fails if any
  practice code is in the real app. The status bar clock is frozen while
  comparing screenshots.
  Slow-frame figures are printed for the record only (the pretend phone has
  no graphics chip). Reviewer: Opus (Fable needed usage credits).
- **2026-12-14 · Reviewer only after asking the owner; it runs on Opus at
  medium effort.** Owner's choice (from setup guide v2.5). Replaces the
  earlier rules that used a strongest-model reviewer automatically for full
  testing and every release.

- **2026-12-14 · Owner skipped the 0.1–0.4 phone checks for now** and went on to
  step 2.3; the checks stay listed (owner-checks.md, progress.md).
- **2026-12-14 · Step 2.3 plan approved, built in three pieces:** (1) Aa panel +
  Settings page for text size (12–30, default 16), font (Sans / Serif / Mono,
  the phone's own fonts, nothing downloaded) and spacing (Tight / Normal /
  Loose), for chapters and posts; (2) Hide pictures = a "tap to show" line in
  place of each picture; spoilers get three choices: folded (as now), always
  open, or hidden; (3) bottom menu hides while reading, "Always show bottom
  menu" setting. Light testing per piece.

- **2026-12-14 · Header and menu while reading: one tap on the text brings
  them back** (owner's choice over "slide back when scrolling up"). The
  header is held at the top of the screen; another tap, scrolling ~120 px,
  or leaving the page hides them. Taps on links, buttons, spoilers and
  pictures don't count.
- **2026-12-14 · Hidden spoiler text and folded inline spoilers stay on the
  page (not shown)**, and the "tap to show" picture lines don't count as
  text, so saved spots and bookmarks point at the same words whatever the
  settings. (The old test that checked folded inline spoiler words weren't
  on the page was changed to check they aren't shown.)
- **2026-12-14 · Version 0.5 = step 2.3; reviewer once for steps 2.2 + 2.3
  just before release** (owner's choice). Reviewer found 1 must-fix and 2
  should-fix (all fixed; see docs/steps/2.3-reading-settings.md). Published
  14 Dec after 5 GitHub runs (owner agreed to runs 4 and 5). Crash check now taps the page to
  bring back the menu in the long chapter and also opens Settings.
- **2026-12-14 · Steps 2.4 and 2.5 agreed with the owner.** 2.4 word search
  as suggested (ignore capitals, part-word matches, spoilers handled as in
  plan.md). 2.5 kept as one step (owner declined splitting it): pictures are
  an option when saving; saving continues in the background with a progress
  notification (owner's choice; needs two new Android permissions — show
  notifications, keep working in the background — used only while saving;
  HyperOS may still stop it, so saving resumes on next open); saved list in
  Library; Get new chapters button; only stories can be saved. 1 page per
  second still applies to saving.
- **2026-12-14 · Find in page uses the browser's highlight feature** (CSS
  Custom Highlight API) instead of wrapping matches in the page: nothing is
  redrawn, so very long chapters stay smooth.
- **2026-12-14 · Offline saving keeps QQ's pages as files, read by the
  normal page loading.** Saved chapters work offline with every existing
  feature (reading spot, bookmarks, Previous / Next) without new code paths.
  Reader pages (10 chapters a request) keep saving polite.
- **2026-12-14 · Background saving is the app's own Android code** (a
  foreground service, no add-on), because the web view's timers are slowed
  down in the background. It shares the one-request-a-second gate with the
  app.
- **2026-12-14 · Builds checked in this workspace too** (Android tools now
  download from Google), so Android code is compiled before uploading.
- **2026-12-14 · Quick tests: the slower offline cases and the practice-page
  test moved to the full run** (`*.slow.test.*`); quick keeps 2 core offline
  checks. Quick run ≈ 49 s, still over the 30 s aim (open question).
- **2026-12-14 · Steps 2.4 and 2.5 built in one go, full testing and the
  reviewer only before v0.6** (owner's choice). The Library screen was built
  as pictured in chat without a separate OK (owner asked to build
  continuously); "Save chapter" sits under the chapter's author line rather
  than in a ⋯ menu (the reader header has no room).
- **2026-12-14 · Version 0.6 = steps 2.4 + 2.5, ends Phase 2.** Reviewer: 4
  must-fix, 6 should-fix, all fixed (docs/steps/2.5-offline.md). On the
  phone the saved-story list is a file, not app storage.

- **2026-12-14 · Library is one list (step 3.1).** Owner approved the v0.6
  Library screen and chose one list (followed + saved stories together)
  over two sections. Saving a story adds it to the Library; removing a
  saved story asks whether to keep the saved copy. Cards show the chapter
  name, not "ch 12 of 22" (the total needs QQ pages).

- **2026-12-14 · Rest of Phase 3 in one go, phone check postponed.**
  Owner asked to build 3.1–3.6 without stopping. Order: 3.4, 3.2, 3.3, 3.5,
  3.6. Choices made for the owner (changeable): history keeps 300; background
  checks off until turned on, every 6 h, Wi-Fi only; alerts on for Library
  stories, grouping option. Steps 3.2, 3.3 and 3.5 read logged-in QQ pages
  that can't be opened from the workspace: unconfirmed until the phone check.

- **2026-12-14 · Background checks use Android's built-in JobScheduler
  and QQ's chapter feed (threadmarks.rss).** No add-on; one small request
  per story. New permission ACCESS_NETWORK_STATE (needed for Wi-Fi only).
  Not kept across phone restarts (would need another permission). Java
  tests now run on GitHub before each build.

- **2026-12-14 · Version 0.7 = Phase 3 (steps 3.1–3.6).** Owner asked for
  the reviewer: 4 must-fix and 9 should-fix, all fixed
  (docs/steps/3.5-3.6-checks-alerts.md). Phone checks #69–#81 postponed by
  the owner.
- **2026-12-22 · Member profiles: pop-up card first, then full profile**
  (owner's choice over opening the profile straight away; layout approved).
  Owner asked for only very light testing: version 0.8 goes out with the
  changed parts' tests plus GitHub's automatic checks, no reviewer.

## 30 Dec 2026: stories open on an overview
- Owner: opening a thread should look like QQ's own page (tags, facts,
  description, tabs, chapters), and tapping a tag should list the stories
  with that tag. Layout picture approved; light testing.
- Tag lists cover the story's section, because that is the only tag address
  seen on a real QQ page.
- Expected results moved on purpose: story facts now include Watchers and
  Recent readers (left out before), as in the owner's screenshot.

## 30 Dec 2026: Reader mode
- Owner: "Add a reader mode". Chosen from a picture: one long scroll through
  the chapters, next one loading by itself. The one-chapter reader stays.

## 31 Dec 2026: thread lists look like QQ's
- Owner: lists should look like the screenshots, but with coloured initials,
  not author pictures. Buttons that would change things on QQ are left out.

## 31 Dec 2026: features for 0.10 to 0.12
- Owner picked: backup to a file they save (settings, history, read marks,
  bookmarks, reading places, Library, favourites, filters; not the login),
  screen stays on, Library find/sort, colours and margins, shelves; and as
  options to switch on: hide tags/authors, save new chapters automatically,
  volume buttons, home screen button.
- Screen on uses Android's own window setting (no permission, no add-on) and
  stops after 10 minutes without a touch, to save the battery.
- "New first" replaces "recently updated": the app doesn't know when a story
  was last updated, only what the background check found.
- Later picks: open QQ links in the app, follow authors, search a whole saved
  story, app lock with the phone's own lock, reading log, e-book export.
- Owner approved the pictures for all of them in one go (31 Dec), including the
  e-book export, which changes the rule that saved chapters stay on the phone:
  now only the owner's own export takes them out.
- App lock asks again after a minute away, not at every switch between apps.
  No new permission: Android's older "confirm" screen does the same job.
- Volume buttons, files, lock, links and the home screen button are own small
  Android code, no add-ons.
- Owner: no install file per step. Finish every pick in all threads, combine
  them in a separate thread, and tell the owner before building the final APK.
  Told and approved the same day ("Go for building the apk"): version 0.10.
- Owner (31 Dec): don't repeat a whole stopped check; go on from where it
  stopped. `.github/workflows/finish-check.yml` runs only the named steps on the
  app an earlier run built, and can publish that same app.

## Sources of outside material
- XenForo 2 watched threads and the "unread=0" filter:
  xenforo.com/community/resources/watched-thread-filtering.6876
- Android 14 JobScheduler needs ACCESS_NETWORK_STATE for network rules:
  developer.android.com/about/versions/14/behavior-changes-14
- Android emulator on GitHub: github.com/ReactiveCircus/android-emulator-runner
- Capacitor Android setup and SystemBars options: capacitorjs.com docs and the
  `@capacitor/cli` type definitions.

## Index of docs/steps/
- `docs/steps/1.1-app-skeleton.md`: app shell, menu, theme, test setup.
- `docs/steps/1.2-android-build.md`: Android wrapper, GitHub build, signing, crash check.
- `docs/steps/1.3-forums.md`: forums, thread lists, side bar, how QQ is read.
- `docs/steps/1.4-thread-page.md`: thread page, post cleaning, pictures.
- `docs/steps/1.5-login.md`: log in / log out, where the login is kept.
- `docs/steps/1.6-account.md`: Account page.
- `docs/steps/1.7-search.md`: Search QQ, how QQ's form is read, limits.
- `docs/steps/1.8-forum-filters.md`: forum sort and filters, remembered per forum.
- `docs/steps/2.1-reader.md`: chapter list, reader, how chapters load.
- `docs/steps/2.2-reading-spot-bookmarks.md`: reading spot and bookmarks.
- `docs/steps/2.3-reading-settings.md`: text settings, Settings page, hide pictures/spoilers, bottom menu.
- `docs/steps/2.4-find-in-page.md`: find a word in the page.
- `docs/steps/2.5-offline.md`: saving stories for offline reading, background saver, permissions.
- `docs/steps/3.1-library.md`: Library list, Add to Library button.
- `docs/steps/3.4-history.md`: reading history.
- `docs/steps/3.2-watched.md`: watched threads, how QQ's list is read.
- `docs/steps/3.3-read-marks.md`: read marks, New / N new badges.
- `docs/steps/3.5-3.6-checks-alerts.md`: background checks, alerts, Java tests.
- `docs/steps/4.0-member-profiles.md`: member card and profile page.
- `docs/steps/4.0-reader-mode.md`: chapters in one long scroll.
- `docs/steps/4.0-thread-lists.md`: forum page and thread rows, tag chip, Hide tags.
- `docs/steps/4.1-owner-picks.md`: shelves, backup, lock, e-book and the other picks of 31 Dec.
- `docs/steps/4.0-story-overview.md`: story overview page, tapping a tag.
