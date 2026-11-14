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
- Hide images and/or spoilers (option).
- Word search inside the current page.
- Save chapters to read offline.
- Library of the owner's stories.
- Reading history.
- Watched threads; mark threads read; badge when new replies exist since the
  owner last viewed the thread.
- Alerts: turn alerts on per story; option to group alerts together.
- Future features: kept in an ideas list, planned and added later.

## Ideas for later (not planned yet)
- Auto-scroll, read-aloud, side margins, use on a computer.

## Look and feel
- Dark theme only (for now). Clean, uncluttered, reading-first.
- Smooth, stutter-free scrolling in very long chapters.

## Devices
- Android phone: Redmi Note 13 Pro 5G. Installed as a normal app.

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
- **Tests (Vitest):** small automatic checks that the app reads QQ pages
  correctly, using saved sample pages.
- **Git:** saves a snapshot of the project each time we finish something, so we
  can go back. GitHub keeps a private copy online. To see saved versions, the
  command is `git log --oneline` (Claude can run it for you).

## Content rules
- Never save the QQ password; keep only the login session, on the phone only.
- Never upload the session, account details or reading history anywhere.
- Request QQ pages gently (about one per second at most).
- Clean every QQ page before showing it, so no scripts from it can run.
- QQ's content belongs to its authors; saved chapters stay on the phone for
  personal reading only.

## Later phases
### Phase 3 — Story reader
- Threadmark index screen; jump to any chapter.
- Reader mode: chapters only, next/previous chapter.
- Save the exact reading spot (chapter + line) and return to it.
- Bookmarks inside chapters.
- Text settings: size, font, line spacing.
- Hide images / spoilers option.
- Word search in the current page.
### Phase 4 — Library and tracking
- Library list; add/remove stories.
- Watched threads from the owner's QQ account.
- Mark thread read; badge when new replies exist since last viewed.
- Reading history list.
### Phase 5 — Offline
- Save a chapter or a whole story; read without internet; delete saved items.
### Phase 6 — Alerts
- Background check for new chapters/replies at a gentle interval.
- Alerts on/off per story; option to group alerts into one.
### Phase 7 — Future features
- Pick from the ideas list with the owner, then plan each one.
