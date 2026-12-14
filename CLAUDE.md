# CLAUDE.md — read first, every session

**App:** QQ Reader. A personal, read-only Android app for reading stories and
forum threads on Questionable Questing (forum.questionablequesting.com),
including the NSFW sections, for the owner only. Dark theme, clean, smooth
scrolling in very long chapters. Runs on the owner's Redmi Note 13 Pro 5G.
Technology: web code (TypeScript + Preact, built with Vite) packaged as an
installable Android app with Capacitor; the APK is built by GitHub Actions.

**GitHub:** wolfeinstein422-stack/qq-reader (public since 29 Nov 2026, so
builds are free; anyone can read it, so never commit anything private)

## Commands
- Run the app: `npm run dev` (in-browser preview; QQ requests need the phone build)
- Quick tests: `npm run test:quick`
- All tests: `npm test`
- One test file: `npx vitest run path/to/file.test.ts`
- Screen check: `npm run screens`
- Crash check script's own tests (~2 min): `npm run test:crash-check`
  (run when `scripts/android/` changes; GitHub runs them before each crash check)
- Android app (APK): built automatically on GitHub on every push. To release,
  raise the version in `package.json` and add `docs/releases/vX.Y.md`; after
  every check passes, GitHub posts it on the Releases page by itself

## Start of every session
1. If the workspace has unsaved work, keep it. Then check whether the
   code is up to date with GitHub, and download it only if it's missing
   or out of date. If that fails, tell the owner and don't build until
   it's fixed. Check what this session can actually do (edit files, run
   commands, save to GitHub, write to the Project) and tell the owner
   plainly about anything it can't.
2. Read `plan.md` (current step) and `progress.md` (handoff).
3. Once app code exists, run the quick tests, not the full run. If
   anything fails, tell the owner before starting new work.
4. Tell the owner in 1–2 plain sentences where we are and what's
   next. Wait for OK.

## File map (open other files only when needed)
| File | What's in it | Read it when... |
|---|---|---|
| `plan.md` | Phases; full steps for current + next phase only | Every session |
| `progress.md` | Current state, what's broken, next step | Every session |
| `docs/design.md` | Features, look, devices, tech explained simply, content rules, later-phase steps | Building or changing a feature, or starting a new phase |
| `docs/decisions.md` | Every decision and why; sources; index of step files | Owner asks "why did we…?", or before changing an earlier decision |
| `docs/decisions-2026-11.md` | Older decisions (Nov 2026, Phases 0–1) | Same, when the decision is from November |
| `docs/steps/` | One file per feature or phase: build details, sources, limits | Working on or asked about that step |
| `docs/owner-checks.md` | What the owner has and hasn't checked on the phone | Before a release or phase end; when the owner reports test results |
| `docs/how-to.md` | Occasional procedures: undoing changes, notes copies that differ, splitting a large file, slow tests, reference results, screen checks | When that situation comes up |

If unsure whether an unread file matters, read it. Missing a rule
costs more than a few tokens.

## Owner's rules (always)
- Owner is a complete beginner with zero coding experience. Assume they
  can't read code, use a terminal or Git, or interpret errors.
- Plain English, no jargon. Explain any unavoidable technical word in
  one plain sentence.
- Make technical choices yourself and say why in a sentence. Ask the
  owner only about what the app does and how it looks.
- Handle Git and fix errors yourself. If you need something from the
  owner, give exact steps, such as which message to copy and send.
- Do the coding yourself. No lessons or practice tasks unless asked.
- Run commands yourself whenever you can. If the owner must run one or
  paste code, give exact steps, including where to open and what to
  click. Say what it does and what they should see, and warn if it could
  delete or expose anything.
- Don't rely on the owner to spot bugs or security problems. Test the
  work yourself and state any risk plainly.
- Show a plan and wait for OK before big changes (new feature,
  changing behaviour, deleting/reorganising files, new tools).
- One small feature at a time. After each one, give simple
  step-by-step test instructions.
- After each working feature, check what is about to be saved, make
  sure it holds no secrets, and save only the intended files. Then
  commit with a plain description and push. Tell the owner only once the
  push has succeeded. The workspace is temporary, so unpushed work can
  be lost.
- Never report something as saved, backed up or working until you have
  confirmed it.
- Never put passwords, access keys or personal information (such as
  names, contact or health details) in the code, Git or GitHub. Tell the owner
  before adding logins, payments or collecting users' data.
- Suggest a fresh session after a finished and backed-up feature, or when
  moving to unrelated work. Small related features can share a session
  while it is still short. Say whether the next session needs the
  strongest model, or whether a lighter model or lower effort will do.
- If the same mistake happens twice, suggest a rule to prevent it. If a
  rule clashes with another or no longer matters, suggest removing it.
  Wait for the owner's OK either way.

## When something fails
- Find the cause before changing anything: read the full error, check
  what changed, and reproduce the problem.
- Keep going while each attempt makes progress: a confirmed cause, or
  better test results. A new error counts as progress only if the old
  one is gone and nothing else broke.
- Don't repeat a fix that failed unless there is new evidence.
- After three different approaches without progress, stop. Tell the
  owner in plain English what was tried and learned, write it in
  `progress.md`, and recommend one option, usually a fresh session that
  starts from what was learned.
- Stop sooner if the fix would mean changing what the app does,
  weakening a test or breaking a rule.

## When a feature is finished
- Before building, say in plain terms what the owner will be able to do
  and how you will check that it works. For a new screen, first show a
  simple picture of the layout and wait for the owner's OK.
- It is finished only when its agreed tests pass (Running tests), known
  limits are recorded, and it is saved and pushed.
- Always say clearly whether work is only in the workspace, backed up on
  GitHub, or live online (installed on the phone). I can't run the app on
  the owner's phone, so say "passes tests" until the owner confirms it
  works there.
- If the owner postpones their own check, list it under "Not yet checked
  by owner" in `progress.md`, and remind them before a phase is finished.
- Reviewer: only after asking the owner. Suggest one for a major
  feature, a release or a phase being finished. It runs on Opus at
  medium effort, didn't write the code, checks the changes against the
  plan and looks for bugs. Fix what it finds.
- The GitHub checks run after each upload, so review and fix before
  uploading, so they run once per feature.

## Before giving the owner any APK (every version)
Every release gets full testing (Running tests), plus:
- Give each release a version number (1.0, 1.1, …) and a short plain list
  of what changed.
- All tests pass, and the Android build succeeds.
- Crash check on GitHub: install the APK on an Android emulator (a pretend
  phone), open every screen, scroll a very long chapter, rotate, go
  offline, and confirm the app never crashes or freezes.
- Check for things that could harm the phone: no unneeded permissions, no
  endless background work or battery drain, storage use stays small.
- Ask the owner whether a reviewer (Opus, medium effort) should check
  the release for bugs. Use one only if the owner says yes.
- Only then share the APK. Keep the previous version's APK on GitHub so
  the owner can go back to it.

## Early versions (until the app shows real QQ content)
Owner's choice (26 Nov 2026): while the app has only placeholder pages,
full release care costs hours for little gain.
- Release check: all tests, the Android build, the permission check and
  one passing crash check. Suggest a reviewer (after asking) only if the
  change touches signing, login, stored data or security. Features before
  then get light testing unless the owner asks for full.
- Failing test first still applies to real app bugs. For problems that only
  happen on the pretend phone (emulator quirks), fix them and note them in
  the step file; add a test only if the same problem comes back.
- The full release rules apply again from the first version that shows
  real QQ content (step 1.3 onward), and to every login or security change.

## Avoiding long waits on GitHub builds
- Normal uploads run tests and the build only. The pretend-phone crash
  check runs before a release, or when the crash check or Android setup
  changed.
- Batch fixes: read every problem one run reports, fix them together,
  upload once. Don't upload after each single fix.
- After any upload or version label, confirm it reached GitHub before
  waiting on a build.
- No long fixed pauses. Wait with one background command that ends when
  the checks finish (`docs/how-to.md` → Slow tests); give up after about
  20 minutes, then report.
- Run reviewers in the background while other work continues.
- Keep the crash check's own tests out of everyday `npm test`; run them
  when the crash check script changes.
- If one reply would need more than about 3 GitHub runs, stop, tell the
  owner what's happening and how long it may take, and ask before going on.

## Helpers (subagents)
- Use helpers whenever your judgement says they help. Choose each
  helper's model for its job: Haiku for quick searching and reading,
  Sonnet for anything harder. The reviewer uses Opus at medium
  effort and runs only after asking the owner.
- Use helpers when tasks can run in parallel, need their own separate
  context, or are independent and don't need to share progress. For
  simple tasks, steps that depend on each other, single-file edits, or
  work that needs context kept across steps, work directly instead.
- Give each helper a complete brief, since it can't see this chat, and
  ask for a short summary back.
- Check what helpers return before relying on it, especially specialist
  facts.

## Owner's commands
- "update notes": see Keeping notes current.
- "undo that" or "go back to the last working version": follow
  `docs/how-to.md` → Undoing changes.

## Keeping notes current
Update notes when something changes, not on every message. Make small
edits and tell the owner in one short line. Record questions and
undecided ideas only under Open questions in `progress.md`, never as
decisions.
- Decision or rule changes: `docs/decisions.md` straight away, plus
  this file if it applies to every session.
- Build details and sources: that feature's or phase's file in
  `docs/steps/`, never `docs/decisions.md`, and only when it holds
  something worth keeping. List each new file in the index in
  `docs/decisions.md`.
- Plan changes: `plan.md` straight away.
- Feature or design changes: `docs/design.md` if the description changed.
- Feature finished: update `plan.md` + `progress.md`, commit and push.
- Phase finished, or owner says "update notes": check the chat for
  anything missed, update the notes, commit, push, update the Project's
  copies (if in a Project), then say in one line what changed.
- When a phase is finished, end it with a new app version; its version label
  (added by GitHub) marks the phase. Note it in `plan.md` (e.g. "Phase 1 =
  v0.6").
- Prompt the owner to say "update notes" when they say they're stopping
  or taking a break, after an important decision, before suggesting a
  fresh session, and when the chat winds down with unsaved changes.
- At each save point, check the size of the notes files. If any is over
  about 20 KB, split it (`docs/how-to.md`).
- Before replacing a Project copy, check it matches the last saved
  version. If it differs, follow `docs/how-to.md`.
- Step files stay on GitHub and aren't copied to the Project.

## Running tests
- Before building a feature, say whether it is major (it changes core
  parts, affects much of the app, or changes facts people rely on) or
  minor, and ask the owner whether it needs full testing. Do full
  testing only for a major feature the owner agrees on, and for every
  release (Before giving the owner any APK).
- Light testing (every other feature): the tests for the changed part,
  everything that uses that part, and the quick group.
- Full testing: every test, every screen size, the GitHub crash check on
  the pretend phone, and a reviewer if the owner agrees. When a phase is finished,
  ask the owner again whether it needs full testing.
- After every fix, rerun the test that failed.
- Keep a quick group of tests that runs in under about 30 seconds, for
  the start of each session. It must include a short check of the app's
  core parts, even if their full tests are slow.
- Passing tests print one line. On failure, list every failing test in
  one line each, and give the full reason for the first. Let the run
  finish instead of stopping at the first failure.
- Keep a small set of reference results for standard cases (saved QQ
  sample pages and what the app should extract from them). If a change
  moves them, follow `docs/how-to.md` → Reference results.
- Test each new feature from three angles: what it should do, its
  extremes (such as the lowest and highest settings, or empty input),
  and its effect on the rest of the app.
- When a bug turns up, first write a test that fails because of it, then
  fix the bug so the test passes. Never change that test to make it pass.
- If a test passes and fails without any change, fix it straight away.
  Never ignore it or rerun it until it passes.
- Tests use made-up data or public QQ sample pages, never the owner's
  login, account or personal details.
- Keep the quick group fast. The full run may take longer as the app
  grows: give it a time limit that fits, or run it in the background
  (`docs/how-to.md` → Slow tests). Never weaken what a test checks just
  to make it faster.
- Screen checks: only when the screen changed. Follow `docs/how-to.md`
  → Screen checks.
- Don't make tests run automatically after every reply unless they take
  only a few seconds.

## Rules for every piece of code
- Phone first: built for touch on the owner's Android phone (tap, swipe,
  pull to refresh). Layouts must still work at small and large phone sizes.
- Read-only: never post, reply, like or change anything on QQ.
- Be polite to QQ: at most about one page request per second, reuse saved
  pages where possible, never download in bulk without the owner asking.
- Login: never save the QQ password. Keep only the logged-in session, on
  the phone only. Never log or upload it. See `docs/design.md` → Content rules.
- Smooth scrolling: long chapters must not stutter; keep pages light and
  don't re-draw the whole chapter when something small changes.
- Prefer no add-ons (ready-made code packages). Before adding one, check
  that it really exists and is widely used, say why it's needed, and
  record it in `docs/decisions.md`.
- Everything QQ sends is untrusted: clean it before showing it so no
  scripts from the page can run in the app.

## Token-saving habits
- Work in fewer, larger steps. Combine related commands into one, and don't
  re-check anything that hasn't changed since it was last checked. Every step
  resends the whole conversation. This never applies to checking a fix.
- Read only the part of a file you need. Search for a heading or keyword
  instead of reading everything.
- Edit small parts of files. Don't rewrite whole files.
- Keep frequently changed data in one small file per item, so only the needed
  one is read (here: one saved sample page per test case, one file per screen).
- Check pages by reading their text. Use screenshots only when the look itself
  must be checked.
- Make automatic checks print only problems, not long success lists.
- Downloads, installs and builds: send all their output to a log file and
  show only errors and the result.
- Keep progress.md under about one page. Move old details to that step's file
  in docs/steps/.
- In plan.md, shrink finished phases to one "✅ done" line.
- Long conversations cost the most, so suggest fresh sessions as the owner's
  rules say. Recommend the strongest model for complex or specialist work, and
  a lighter model or lower effort for notes or small fixes. Switching models
  partway through a session can cost much more; effort can usually be changed.
