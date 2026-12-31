# design.md

## Who it's for and scope
- Just the owner. Personal reader for forum.questionablequesting.com (QQ),
  including NSFW sections.
- Read-only: no posting, replying, liking or editing on QQ.

## Features (agreed)
- Browse forum sections, thread lists and forum posts.
- Account page.
- Story reading with the threadmark index (QQ's chapter list).
- Remember exactly where reading stopped: the chapter, page and the line.
- Bookmarks.
- Text settings: size, font, line spacing.
- Hide images (tap-to-show line instead) and spoilers: folded (default),
  always open, or hidden.
- Word search inside the current page.
- Search QQ (side bar): every option QQ's own search has; sort menu (best
  match first) and a Filters panel; results show title, forum, author, date
  and first lines.
- Forum pages: QQ's sort order and filters (prefix, started by, last
  updated); active filters shown as removable labels; remembered per forum.
- Save chapters or whole stories (stories only) to read offline; pictures
  optional; saving continues in the background with a progress notification;
  saved list in Library (size, delete); Get new chapters button.
- Library of the owner's stories: one list of stories added with "+ Add to
  Library" and stories saved for offline, last read first; each card shows
  where the owner stopped (step 3.1). Find by title or author; sort by last
  read, new chapters first, or title. History tab (3.4). Watched threads
  from QQ beside the Library (3.2); New / N new badges (3.3). Background
  checks and alerts, off until turned on in Settings (3.5–3.6).
- Reading history.
- Watched threads; mark threads read; badge when new replies exist since the
  owner last viewed the thread.
- Alerts: turn alerts on per story; option to group alerts together.
- Future features: kept in an ideas list, planned and added later.

## Ideas for later (not planned yet)
- Auto-scroll, read-aloud, side margins, use on a computer, change the
  highlight colour.

## Look and feel
- Dark theme only (for now). Clean, uncluttered, reading-first.
- Library shelves (Reading, To read, Finished, Dropped) with a private note per
  story; forum lists can hide chosen tags and authors ("2 threads hidden · Show").
- ☰ also has Authors you follow (alerts through background checks) and the
  Reading log (time and chapters per week, finished stories).
- A saved story can be searched as a whole, exported as an e-book (words only),
  and set to save new chapters by itself when the app opens.
- Settings: backup file and restore, volume buttons as page turners, a home
  screen button to the last story, opening QQ links from other apps, app lock.
- Highlight colour teal by default; Settings → Look offers five others, a pure
  black background and narrow / normal / wide side margins for the text.
- Bottom menu: Forums, Library, History, Account. Hidden while reading a
  chapter or thread; a setting keeps it always shown. One tap on the text
  brings back the header (held at the top) and the menu; tap again or
  scroll on to hide them.
- The app's version shows at the bottom of the side menu and of Settings
  (owner's request, 31 Dec 2026; taken from `package.json`).
- Side bar (☰ button, top left; no swipe from the left edge, which is
  Android's Back gesture): favourite forums (star a forum to add it), recent
  stories, Search QQ, Settings, Log in / Log out. Each item appears once its
  feature exists (now: Search QQ, Settings, favourites, Log in / Log out).
- The screen stays on while a chapter or thread is open (switch in Settings,
  on by default); 10 minutes without a touch lets the phone sleep as usual.
- Text settings: Aa button in the reader and thread pages opens a panel at
  the bottom (size − / +, font, spacing; changes show at once); the same
  options on the Settings page.
- Forums page: sections grouped like QQ (Writing, Off-topic, …) with thread
  count and latest activity. Thread list rows: initials, dot and bold title
  when unread, label, author, words, tappable tags, replies, last update;
  stickies on top; Mark page read (app only) and Hide tags; page buttons (‹ Page 1 of N ›), not
  endless scrolling (gentler on QQ).
- Story overview: opening a story shows its section, title, author, date,
  tags, facts, description (long ones folded), Start / Continue reading,
  Library, All posts, bookmarks and save buttons, then QQ's chapter groups as
  tabs, statistics and chapters. Tapping a tag lists the stories with that tag
  in the same section. Threads without chapters open on their posts.
- Reader mode (button on a story's page): chapters one after another in one
  long scroll; the next loads near the end. Continue remembers the mode.
- Thread page: each post shows initials circle (no profile pictures, to save
  QQ requests), name (author marked), date, post number, likes and reaction
  counts (display only). Quotes in a box with a teal line; spoilers folded
  until tapped; pictures shown. "All posts" on a story opens page 1;
  chat threads open on their newest page. Previous / Go to page… /
  Next at the bottom.
- Member profiles: tapping a name on a post, chapter or chapter list opens a
  pop-up card (picture, title, joined, last seen, messages, likes); "View full
  profile" opens a page with their stories and threads, posts, and About.
- Login: QQ's own login page shown inside the app (the app never sees the
  password). Stay logged in until Log out. App lock optional (Settings → Privacy), using
  the phone's own unlock; the app never sees the PIN or fingerprint. Blank picture
  in the recent-apps screen. Logged out: normal sections plus a "Log in to
  see more sections" line.
- Account page: real QQ profile picture, name, join date, message count,
  links to Library and History; Log out at the bottom with "Are you sure?".
- App icon: two teal book spines on dark; dark start-up screen.
- Phone Back button: goes to the previous page; on the first page it tucks
  the app away instead of closing it.
- Smooth, stutter-free scrolling in very long chapters.
- Pull down at the top of a page to refresh it (spinning ring, then
  "Updated"); Back returns to the same
  spot (the same post in long threads).

## Devices
- Android phone: Redmi Note 13 Pro 5G. Installed as a normal app.
  Needs Android 8 or newer (the login add-on needs it).

## Technology, explained simply
- **Web code (TypeScript + Preact + Vite):** the app's screens are written the
  same way as a website. Preact is a small, fast toolkit for screens, which
  helps scrolling stay smooth.
- **Capacitor:** wraps that web code into a real Android app. Chosen because a
  plain web page isn't allowed to read another site (QQ); an installed app is,
  with no server needed, and it can check for new chapters in the background.
- **On-phone storage:** library, history, bookmarks and saved chapters are kept
  in a small database on the phone only.
- **GitHub Actions:** GitHub's free robot that builds the Android install file
  (APK) every time new code is saved, so nothing needs installing on a laptop.
  Each new version is posted on the repo's Releases page for download on the
  phone; older versions stay there.
- **Tests (Vitest):** small automatic checks that the app reads QQ pages
  correctly, using saved sample pages.
- **Git:** saves a snapshot of the project each time we finish something, so we
  can go back. GitHub keeps a copy online (public since 29 Nov 2026). To see saved versions, the
  command is `git log --oneline` (Claude can run it for you).

## Content rules
- Never save the QQ password; keep only the login session, on the phone only.
- Never upload the session, account details or reading history anywhere.
  App data is kept out of Google backups and phone-to-phone transfers.
- Request QQ pages gently (about one per second at most).
- Clean every QQ page before showing it, so no scripts from it can run.
- QQ's content belongs to its authors; saved chapters stay on the phone (unless the
  owner exports one as an e-book) for
  personal reading only.

## Later phases
### Phase 3 — Library, tracking and alerts
- Library list; add/remove stories.
- Watched threads from the owner's QQ account.
- Mark thread read; badge when new replies exist since last viewed.
- Reading history list.
- Background check for new chapters/replies at a gentle interval.
- Alerts on/off per story; option to group alerts into one.
### Phase 4 — Release
- Loading, error and empty screens; screen-reader friendly; privacy check.
### After release
- Pick from the ideas list with the owner and add one at a time.
