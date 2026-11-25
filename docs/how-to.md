# how-to.md — procedures read only when needed

## Undoing changes
By default, go back to the most recent save where all tests passed. The
owner can also name a phase label, such as `phase-1-done`. Say in plain English what would be lost and wait for OK. Then restore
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
group that runs only when a feature is finished. For a long run, set a
time limit that fits, or run it in the background and check once at
the end. Don't keep checking on it.

## Updating reference results
Update them only for an intended change, such as a feature the owner
approved. Say in plain English which results moved and why, record it
in `docs/decisions.md`, then save the new results.
