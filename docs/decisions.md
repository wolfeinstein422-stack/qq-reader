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
- **2026-11-25 · Rules updated from setup guide v1.8.** Owner's choice:
  helpers (subagents) on Haiku/Sonnet; reviewers on the strongest model;
  a layout picture before each new screen; a failing test before every
  bug fix; a Git label for each finished phase, used by "undo that";
  prefer no add-ons. The medical-content rule was left out because it
  doesn't apply to this app.
- **2026-11-25 · Add-ons for the Android app: Capacitor 8 (core, android,
  cli).** Already chosen; widely used for turning web apps into Android apps.
- **2026-11-25 · Signing key made and locked by GitHub with the owner's
  password secret.** Keeps the same key forever, so updates install over the
  old app without losing data; the password never passes through the chat.
- **2026-11-25 · Version numbers 0.x until the Phase 4 release (then 1.0).**
  Early versions aren't finished apps.
- **2026-11-25 · APKs published on the GitHub Releases page.** Easy download
  on the phone; every older version stays available.
- **2026-11-25 · No cloud backups of app data.** Keeps the QQ login and
  reading data on the phone only (content rule).
- **2026-11-25 · Crash check uses the ReactiveCircus Android emulator
  runner on GitHub.** Most widely used way to run a pretend phone there.
- **2026-11-25 · Add-on: @capacitor/app (official Capacitor plugin).** The
  pretend-phone check found that without it the phone's Back button closes
  the app. Now Back goes to the previous page; on the first page it tucks the
  app away (like other Android apps) instead of closing it.
- **2026-11-26 · GitHub publishes each new version by itself, after every
  check passes.** Claude's workspace can't create version labels on GitHub;
  owner approved letting the build create them.
- **2026-11-26 · Lighter release check for early versions.** Owner's choice.
  Step 1.2's last reply took a couple of hours, mostly waiting on about 8
  GitHub runs to fix emulator-only quirks and two strongest-model reviews,
  all for placeholder pages. Until real QQ content is shown: no extra
  reviewer unless signing/login/data/security changes; emulator quirks
  fixed without a new test unless they recur. See CLAUDE.md → Early versions.
- **2026-11-26 · Rules to avoid long build waits.** Owner's choice. Crash
  check only before releases or when Android setup changes; batch fixes into
  one upload; confirm uploads reached GitHub before waiting; no long fixed
  pauses; reviewers in the background; crash-check script tests out of
  everyday `npm test`; ask the owner past ~3 GitHub runs in one reply. See
  CLAUDE.md → Avoiding long waits on GitHub builds.
- **2026-11-26 · Notes merged.** The two rules above were first written only
  in the Project's copies (that chat couldn't reach GitHub); owner chose to
  merge them with GitHub's newer step 1.2 notes into both copies.
- **2026-11-26 · Rules updated from setup guide v2.0, merged with this
  project's rules.** Owner's choice. New: light vs full testing (ask before
  each feature; full for releases), "passes tests" until the owner confirms
  on the phone, a "Not yet checked by owner" list, one GitHub run per
  feature, fix flaky tests at once, made-up test data, log files for build
  output, check the session's abilities at the start, new how-to sections
  (reference results, screen checks). Kept from this project: release
  checks, Early versions, Avoiding long waits. Left out again: the
  medical-content rule (doesn't apply).
- **2026-11-29 · Back keeps going through every page visited, in reverse.**
  Owner's choice. Instead of fewer Back steps, a side bar will give quick
  jumps to Forums and the other pages (design to be agreed; see progress.md).
- **2026-11-29 · Keep the bottom menu and add a side bar for extra items;
  bottom menu hides while reading, with a setting to keep it always shown.**
  Owner's choice (option 2 of 3). More reading room without losing one-tap jumps.
- **2026-11-29 · Side bar holds favourite forums, recent stories, Search QQ,
  Settings, Log in / Log out; step 1.3 layout approved with page buttons.**
  Owner's choice. Page buttons ask QQ for fewer pages than endless scrolling.
  Search QQ added to the plan as step 1.7.
- **2026-11-29 · Step 1.4 thread page layout approved.** Owner's choice:
  stories open on page 1, chat threads on the newest page; pictures shown;
  initials instead of profile pictures (fewer QQ requests); likes and
  reaction counts shown (read-only).
- **2026-11-29 · Step 1.5 login choices.** Owner's choice: QQ's own login
  page inside the app, so the password never passes through app code; stay
  logged in until Log out; no app lock for now; blank recent-apps picture.
- **2026-11-29 · Step 1.6 Account page approved.** Owner's choice: real
  profile picture (one image), name, join date, message count, Library and
  History links, Log out with a confirm question.
- **2026-11-29 · Phases marked by their last version instead of a
  `phase-N-done` label.** Claude's workspace can't push labels; GitHub
  already labels each version. Owner's choice.
- **2026-11-29 · Steps 1.3–1.6 built in one chat; light tests after each,
  full testing once at the end.** Owner's choice (Claude had suggested one
  step per chat).
- **2026-11-29 · Side bar opens with the ☰ button, not an edge swipe.** The
  left-edge swipe is Android's Back gesture on the owner's phone.
- **2026-11-29 · QQ pages fetched by Android itself (Capacitor's built-in
  CapacitorHttp), shared login cookie.** No add-on; a normal web request from
  the app would be blocked as "another site".
- **2026-11-29 · Add-on: @capacitor/inappbrowser 4.1 (official Capacitor
  plugin, ~55k downloads a week).** Shows QQ's own login page inside the app
  so the password never passes through app code. Runs with `isIsolated:
  false` so its login cookie is shared with the app; it only ever opens QQ.
- **2026-11-29 · Log out also tells QQ (its own Log out link), then removes
  the login cookie on the phone.** Ends the session on QQ's side too; it
  changes nothing on QQ the read-only rule protects (posts, likes).
- **2026-11-29 · Lowest Android version raised from 7 to 8.** The login
  add-on needs Android 8; the owner's phone has Android 13+.
- **2026-11-29 · Location, camera and microphone permissions removed.** The
  login add-on's Android library adds them (found by the GitHub permission
  check); QQ's login page needs none. App still asks for internet only.
- **2026-11-29 · New notes file `docs/owner-checks.md`.** Owner asked for a
  file listing which phone checks are done, untried or unclear, with a
  reminder. Added to the CLAUDE.md file map.
- **2026-11-29 · Pull to refresh shows a spinner while reloading, then a
  short "Updated" message.** Owner's choice; before, it reloaded with no sign.
- **2026-11-29 · Step 1.7 search: best match first, with a switch for
  "Titles only" or "Titles + first post".** Owner's choice. Light testing for
  the refresh sign (search testing changed below).
- **2026-11-29 · Search offers every option QQ's own search form has; the
  app reads that form on the phone and builds the filters from it.** Owner
  asked for all QQ's options. This workspace can't open QQ's search page, and
  reading the live form keeps up with logged-in-only and future options.
  Layout approved: search box, type and sort menus, Filters button opening
  a panel. If QQ has no "first post only" search, "Titles + all text" is used.
- **2026-11-29 · Forum pages get QQ's own thread-list filters and sort
  order (prefix, started by, last updated, sort by), read the same way.**
  Owner's choice. Added to the plan as step 1.8.
- **2026-11-29 · No full testing for the refresh sign, search (1.7) or forum
  filters (1.8): light testing of only the features built in that session.**
  Owner's choice, to save tokens (overrides the earlier full-testing choice
  for search).
- **2026-11-29 · Phase 1 release check: GitHub crash check and permission
  check only, no strongest-model reviewer. Keep the crash check short: one
  run, at most one retry after a batched fix, then report.** Owner's choice.
- **2026-11-29 · Step 1.8 forum filters layout approved: sort menu, Filters
  panel, chips for active filters; each forum remembers its own sort and
  filters.** Owner's choice.
- **2026-11-29 · Project made public on GitHub.** Owner's choice: GitHub
  stopped starting builds on the private project (billing/limit); public
  projects build free. Checked first: no secrets or personal details in the
  history. Owner told that views/clones show only as counts, copies can't be
  taken back, and public QQ sample pages in the tests become visible.
- **2026-11-29 · Version 0.3 = Phase 1 release.** Crash check still covers the
  four bottom-menu pages only (owner asked to keep it short); search and
  forum filters are covered by unit and screen tests.
- **2026-11-30 · Step 2.1 chapter list and reader layout approved** (picture
  in the 30 Nov chat): chapter list with story info, buttons to switch
  QQ's chapter groups (main chapters, side stories, info), title + words +
  date per chapter, "New" marked; reader shows one chapter with Previous /
  Next at the bottom and a chapter-list button at the top. Owner's choice:
  tapping a story still opens the thread page, which gets a "Chapters"
  button. Light testing for 2.1 (owner's choice; full testing at release).
  Technical choice: chapters load from QQ's own reader pages, which carry
  several chapters per request (fewer requests to QQ).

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

## Sources of outside material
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
