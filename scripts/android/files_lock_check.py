#!/usr/bin/env python3
"""Second check on the pretend phone, after crash_check.py: the features that
need the phone's own screens. With the practice build it saves a chapter,
exports it as an e-book, makes a backup, wipes the app, refuses a damaged
backup, restores the good one, turns pages with the volume buttons, opens a QQ
link from outside, and locks and unlocks the app.

Usage: files_lock_check.py path/to/practice.apk [step ...]
With step names, only those run (plus making a backup, if they need one).
Prints only problems; one summary line when everything passes.
"""
import io
import json
import os
import subprocess
import sys
import zipfile

import crash_check as cc
from crash_check import PKG, SAVED_TITLE, TABS, adb, launch, pause, problem, screenshot, sh, ui_nodes, wait_for

PIN = '1234'  # the pretend phone's, made up
DOWNLOADS = '/sdcard/Download'


class Stop(Exception):
    """A step failed; what follows depends on it."""


def need(pred, what: str, timeout: float = 40):
    nodes = wait_for(pred, what, timeout)
    if nodes is None:
        raise Stop(what)
    return nodes


def has(start: str):
    return lambda nodes: any(n[0].startswith(start) for n in nodes)


def tap(start: str, scroll: bool = False) -> None:
    """Taps the element whose words start with `start`, scrolling down to it if asked."""
    w, h = cc.screen_size()
    for _ in range(24 if scroll else 5):
        for label, (x, y), box in ui_nodes():
            if label.startswith(start) and box[3] - box[1] > 10 and (not scroll or h * 0.1 < box[1] and box[3] < h * 0.86):
                sh(f'input tap {x} {y}')
                return
        if scroll:
            sh(f'input swipe {w // 2} {int(h * 0.7)} {w // 2} {int(h * 0.45)} 500')
        pause(1)
    problem(f'"{start}" not found on screen')
    screenshot('not-found')
    raise Stop(start)


def file_bytes(pattern: str) -> bytes:
    names = [n for n in sh(f'ls {DOWNLOADS}').splitlines() if pattern in n]
    if not names:
        problem(f'no file like "{pattern}" in the Downloads folder: {sh(f"ls {DOWNLOADS}").split()}')
        raise Stop(pattern)
    return subprocess.run(['adb', 'exec-out', f'cat "{DOWNLOADS}/{names[-1].strip()}"'], capture_output=True, timeout=60).stdout


def bars_shown(nodes) -> bool:
    """Header and bottom menu are both on screen. The header alone isn't enough: a chapter just
    opened shows it for a moment, before jumping to its place."""
    return cc.menu_visible(nodes) and any(n[0] == 'Open side menu' and n[2][3] - n[2][1] > 10 for n in nodes)


def bring_bars() -> None:
    """Brings the header and bottom menu back; a tap while they show would hide them."""
    for _ in range(4):  # a tap while a very long chapter is still being laid out can get lost
        for _ in range(3):
            if bars_shown(ui_nodes()):
                pause(1)
                return
            pause(2)
        cc.tap_text()
        pause(2)
    need(bars_shown, 'the header and menu')


def open_settings() -> None:
    bring_bars()
    tap('Open side menu')
    need(has('Close side menu'), 'the side menu')
    tap('Settings')
    need(cc.title_shown('Settings'), 'the Settings page')


def fresh_app() -> None:
    sh(f'pm clear {PKG}')
    sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS')
    launch()
    need(cc.long_title_shown, 'the practice chapter', 90)


def save_story() -> None:
    fresh_app()
    tap('⬇ Save chapter')
    need(has('⬇ Saved for offline'), 'the chapter to be saved', 90)


def ebook() -> None:
    save_story()
    bring_bars()
    need(has('Chapter list'), 'the Chapter list button')
    tap('Chapter list')
    need(cc.story_page, 'the story page', 60)
    tap('Export e-book', scroll=True)
    tap('Choose where to save')
    need(has('SAVE'), "Android's save screen", 60)
    screenshot('ebook-save')
    tap('SAVE')
    pause(6)
    book = zipfile.ZipFile(io.BytesIO(file_bytes('.epub')))
    if book.testzip() is not None or book.namelist()[0] != 'mimetype' or not any('c1.xhtml' in n for n in book.namelist()):
        problem(f'the e-book is damaged: {book.namelist()[:5]}')
    print(f'  e-book: {len(book.namelist())} files inside', flush=True)


def file_rows(nodes, name: str):
    """The files' own names, not Android's "Preview the file …" buttons beside them."""
    return [n for n in nodes if n[0].startswith(name)]


def pick_file(name: str) -> None:
    tap('Restore…', scroll=True)
    pause(3)
    nodes = need(lambda n: file_rows(n, name) or any(x[0] == 'Show roots' for x in n), "Android's file list", 60)
    if not file_rows(nodes, name):  # another folder is open: go to Downloads
        tap('Show roots')
        pause(2)
        tap('Downloads')
        nodes = need(lambda n: file_rows(n, name), f'{name} in the file list', 30)
    x, y = file_rows(nodes, name)[0][1]
    sh(f'input tap {x} {y}')
    pause(3)
    left = [n for n in ui_nodes() if name in n[0]]
    if left:
        print(f'  after tapping {name} at {x},{y} the file list is still open: {left}', flush=True)


def close_file_screen() -> None:
    """After a failed step, so the next one doesn't start behind Android's file list."""
    for p in ('com.google.android.documentsui', 'com.android.documentsui'):
        sh(f'am force-stop {p}')
    sh(f'am force-stop {PKG}')
    try:
        launch()
    except subprocess.TimeoutExpired:  # the next step starts the app itself or says what's missing
        print('  (the pretend phone was slow to open the app again)', flush=True)


def backup() -> None:
    open_settings()
    tap('Back up now', scroll=True)
    need(has('SAVE'), "Android's save screen (backup)", 60)
    tap('SAVE')
    need(has('Last backup:'), 'the backup to be saved', 60)
    screenshot('backup-saved')
    data = json.loads(file_bytes('QQ Reader backup'))
    if data.get('app') != 'qq-reader-backup' or '41752' not in data['data'].get('qq.library', ''):
        problem(f'the backup is missing the Library: {sorted(data.get("data", {}))}')


def damaged() -> None:
    """Everything gone, as on a new phone; a damaged backup is refused."""
    data = file_bytes('QQ Reader backup')
    fresh_app()
    with open('broken.json', 'wb') as f:
        f.write(data[:300])
    adb('push', 'broken.json', f'{DOWNLOADS}/broken-file.json')
    sh(f'content call --uri content://media --method scan_volume --arg external_primary')
    open_settings()
    pick_file('broken-file')
    need(lambda n: any('Nothing was changed' in x[0] for x in n), 'the damaged backup to be refused', 30)


def restore() -> None:
    fresh_app()
    open_settings()
    pick_file('QQ Reader backup')
    need(has('Restore this backup?'), 'the restore question', 30)
    screenshot('restore-question')
    button = next(n for n in ui_nodes() if n[0] == 'Restore')  # not the heading or "Restore…"
    sh(f'input tap {button[1][0]} {button[1][1]}')
    pause(6)
    bring_bars()
    need(cc.menu_visible, 'the menu after restoring')
    cc.tap_tab('Library')
    need(lambda n: any(SAVED_TITLE in x[0] for x in n), 'the restored story in the Library', 30)
    screenshot('restored')


def volume() -> None:
    open_settings()
    tap('Volume buttons turn the page', scroll=True)
    pause(10)  # Android's web view writes settings to disk a few seconds later; a forced stop loses them
    sh(f'am force-stop {PKG}')
    launch()
    need(cc.long_title_shown, 'the practice chapter (volume buttons)', 90)
    pause(3)
    before = {n[0] for n in ui_nodes() if len(n[0]) > 30 and n[2][3] - n[2][1] > 10}
    sh('input keyevent KEYCODE_VOLUME_DOWN')
    pause(3)
    after = {n[0] for n in ui_nodes() if len(n[0]) > 30 and n[2][3] - n[2][1] > 10}
    if cc.long_title_shown([n for n in ui_nodes() if n[2][3] - n[2][1] > 10]) and before == after:
        problem(f"the volume button didn't turn the page (on screen: {sorted(after)[:3]})")
    screenshot('volume-page')


def link() -> None:
    sh('input keyevent KEYCODE_HOME')
    sh(f'am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -p {PKG} -d https://forum.questionablequesting.com/threads/reaching-for-home-exalted-si-halo.41752/threadmarks')
    need(cc.story_page, 'the story from a QQ link', 60)
    screenshot('from-link')
    # Closed by Android in the background, then opened from its icon: the old link must not open again.
    pause(6)
    sh('input keyevent KEYCODE_HOME')
    pause(4)
    sh(f'am kill {PKG}')
    pause(2)
    if cc.app_alive():
        print('  (Android kept the app open: old link not checked)', flush=True)
        return
    launch()
    need(cc.long_title_shown, 'the practice chapter, not the old link', 90)


def enter_pin() -> None:
    pause(2)
    sh(f'input text {PIN}')
    sh('input keyevent KEYCODE_ENTER')


def nothing_shows(when: str) -> None:
    seen = [n[0] for n in ui_nodes() if n[0] in TABS or len(n[0]) > 60 or SAVED_TITLE in n[0]]
    if seen:
        problem(f'app lock: the app shows {when}: {seen[:3]}')


def lock() -> None:
    sh(f'locksettings set-pin {PIN}')
    pause(2)
    try:
        open_settings()
        tap('Lock the app', scroll=True)
        need(lambda n: not cc.menu_visible(n), "the phone's unlock screen", 20)
        enter_pin()
        need(cc.menu_visible, 'Settings after confirming', 30)
        sh(f'am force-stop {PKG}')
        launch()
        need(lambda n: not cc.menu_visible(n), 'the unlock screen on opening', 20)
        pause(2)
        nothing_shows('behind the unlock screen')
        screenshot('lock-asks')
        for _ in range(3):  # the first Back may only close the keyboard of the PIN screen
            sh('input keyevent KEYCODE_BACK')
            pause(4)
            if has('QQ Reader is locked')(ui_nodes()):
                break
            print(f"  after Back: {[n[0] for n in ui_nodes() if n[0]][:5]}", flush=True)
            screenshot('lock-after-back')
        need(has('QQ Reader is locked'), 'the locked cover', 10)
        nothing_shows('on the locked cover')
        screenshot('locked')
        sh('input keyevent KEYCODE_VOLUME_DOWN')
        # Back from the cover must not reach the page.
        sh('input keyevent KEYCODE_BACK')
        pause(2)
        launch()
        pause(3)
        nothing_shows('after Back from the cover')
        if any(n[0].upper() == 'UNLOCK' for n in ui_nodes()):
            tap(next(n[0] for n in ui_nodes() if n[0].upper() == 'UNLOCK'))
        enter_pin()
        pause(3)
        bring_bars()
        need(cc.menu_visible, 'the app after unlocking', 30)
        # Gone for a moment only: no second question.
        sh('input keyevent KEYCODE_HOME')
        pause(3)
        launch()
        need(cc.menu_visible, 'the app after a moment away', 20)
        screenshot('unlocked')
    finally:
        sh(f'locksettings clear --old {PIN}')


STEPS = (ebook, backup, damaged, restore, volume, link, lock)


def chosen(names: list) -> list:
    unknown = set(names) - {s.__name__ for s in STEPS}
    if unknown:
        sys.exit(f'Unknown steps: {sorted(unknown)}')
    steps = [s for s in STEPS if not names or s.__name__ in names]
    if ebook not in steps and any(s in steps for s in (backup, damaged, restore)):
        steps = [save_story, backup] + [s for s in steps if s is not backup]
    return steps


def main() -> int:
    steps = chosen(sys.argv[2:])
    os.makedirs(cc.OUT, exist_ok=True)
    cc.shot_no = 50
    if sys.argv[2:]:  # on its own, not after crash_check.py: the phone has just started
        cc.settle()
    adb('install', '-r', sys.argv[1], timeout=180)
    adb('logcat', '-c', check=False)
    sh(f'rm -f {DOWNLOADS}/*')
    for step in steps:
        print(f'  {step.__name__}…', flush=True)
        try:
            step()
        except Stop:
            screenshot(f'{step.__name__}-stopped')
            close_file_screen()
        except Exception as e:
            problem(f'{step.__name__} could not be checked: {e}')
    os.path.exists(f'{cc.OUT}/logcat.txt') and os.replace(f'{cc.OUT}/logcat.txt', f'{cc.OUT}/logcat-crash-check.txt')
    cc.finish()
    if cc.problems:
        cc.report()
        return 1
    print(f'✔ Files and lock check passed: {", ".join(s.__name__ for s in steps)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
