# how-to.md — procedures read only when needed

## Undoing changes
By default, go back to the most recent save where all tests passed. The
owner can also name a version (such as `v0.6`) or a phase; `plan.md` says
which version ended each phase. Say in plain English what would be lost and wait for OK. Then restore
that version in a way that keeps the earlier history, and push it.

## Notes copies that differ
If the GitHub and Project copies differ, overwrite neither. Show the
owner the differences in plain English, say which looks newer and ask
which to keep. Then update both to match, and tell the owner if either
update fails.

## Splitting a large notes file
Split it by topic into smaller files, without losing anything. Update
the file map in `CLAUDE.md` and any index that lists the files.

## Slow tests
Time each test file. Speed up the slowest first, or move them to a slow
group that runs only with full testing. For a long run, set a
time limit that fits, or run it in the background and check once at
the end. Don't keep checking on it. For checks that run on GitHub after
an upload, wait with one background command that ends when they finish,
then show only the result and any errors.

## Reference results
If a change moves them when it shouldn't, find out why before going on.
Never guess new ones: run once, print the real values, check that they
make sense, then save them. Update them only for an intended change,
such as a feature the owner approved. Say in plain English which results
moved and why, record it in `docs/decisions.md`, then save the new ones.

## Screen checks
While fixing, check one screen size. With full testing, check every
size. Wait until the page is ready, not for a fixed time. I can't see the
owner's phone, so for anything only the phone shows, ask the owner to
check, one thing at a time.

## A screen test fails on GitHub but passes here
GitHub's computers draw text in DejaVu Sans; this workspace uses Inter, so
lines wrap at different words. Rerun here with GitHub's font:
`FONTCONFIG_FILE=$PWD/scripts/github-fonts.conf npx playwright test <file>`
(found 14 Dec 2026: a wrap-at-a-space bug only showed with DejaVu).
