#!/usr/bin/env python3
"""Crash check on a pretend phone (Android emulator), run by GitHub.

Installs the APK, then: opens every page from the bottom menu, uses the Back
button, rotates the screen, goes offline, sends the app to the background and
back, and checks that the app never crashes or freezes. Also checks that the
app asks for no unexpected permissions and runs nothing in the background.
With a practice build (second APK, never published; built with VITE_PRACTICE=1)
it also opens a very long chapter (~75,000 words, from a saved QQ page inside
that build) and flings through it upright and sideways.

Usage: crash_check.py path/to/app.apk [path/to/practice.apk]  (adb must already see the emulator)
Prints only problems; one summary line when everything passes.
Screenshots and logs go to crash-check-output/ for review.
"""
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = 'app.qqreader.reader'
TABS = ['Forums', 'Library', 'History', 'Account']
ALLOWED_PERMISSIONS = {
    'android.permission.INTERNET',
    # Offline saving (step 2.5): keeps saving in the background with a progress notification.
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
    'android.permission.POST_NOTIFICATIONS',
    # Background checks (step 3.5): needed by Android for the "Wi-Fi only" choice.
    'android.permission.ACCESS_NETWORK_STATE',
    # Private permission added by Android's support library; only this app can use it.
    f'{PKG}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
}
OUT = 'crash-check-output'
problems: list[str] = []
other_froze = 0  # times another part of the pretend phone showed "isn't responding"
shot_no = 0


def pause(seconds: float) -> None:
    # CRASH_CHECK_NO_WAIT is set only by this script's own tests (simulated phone).
    if not os.environ.get('CRASH_CHECK_NO_WAIT'):
        time.sleep(seconds)


def adb(*args: str, check: bool = True, timeout: int = 60) -> str:
    r = subprocess.run(['adb', *args], capture_output=True, text=True, timeout=timeout)
    if check and r.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {r.stderr.strip() or r.stdout.strip()}")
    return r.stdout


def sh(cmd: str, timeout: int = 60) -> str:
    return adb('shell', cmd, check=False, timeout=timeout)


def problem(msg: str) -> None:
    problems.append(msg)
    print(f'  - {msg}', flush=True)


def screenshot(name: str) -> None:
    global shot_no
    shot_no += 1
    try:
        data = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=30).stdout
        with open(f'{OUT}/{shot_no:02d}-{name}.png', 'wb') as f:
            f.write(data)
    except Exception as e:  # screenshots are only for review
        print(f'  (screenshot {name} failed: {e})')


def app_alive() -> bool:
    return sh(f'pidof {PKG}').strip() != ''


unreadable_reported = False


def read_screen():
    """Reads the current screen fresh. Returns the parsed layout, or None if it can't be read.
    The old reading is deleted first, so an old screen is never mistaken for the current one."""
    global unreadable_reported
    for _ in range(3):
        sh('rm -f /sdcard/ui.xml')
        result = sh('uiautomator dump /sdcard/ui.xml', timeout=45)
        if 'dumped to' in result:
            xml = sh('cat /sdcard/ui.xml')
            try:
                return ET.fromstring(xml[xml.index('<?xml') if '<?xml' in xml else xml.index('<hierarchy'):])
            except (ET.ParseError, ValueError):
                pass
        pause(1)
    if not unreadable_reported:
        unreadable_reported = True
        problem('screen could not be read (uiautomator failed)')
    return None


def screen_rotation():
    """The screen's turn as Android reports it: 0 = upright, 1 or 3 = sideways."""
    for _ in range(5):  # the screen may be mid-turn for a moment
        root = read_screen()
        if root is not None and root.get('rotation') is not None:
            return int(root.get('rotation'))
        pause(2)
    return None


app_froze_reported = False


def ui_nodes():
    """Returns (text, (x, y) centre, box) for every on-screen element with text or a description.
    A "not responding" box from another part of the phone is dismissed with Wait;
    one naming this app counts as a freeze."""
    global app_froze_reported, other_froze
    for _ in range(5):
        nodes = _ui_nodes_once()
        box = next((n for n in nodes if "isn't responding" in n[0] or 'is not responding' in n[0]), None)
        if not box:
            return nodes
        if 'QQ Reader' in box[0]:
            if not app_froze_reported:
                app_froze_reported = True
                problem("QQ Reader isn't responding (the app froze)")
            return nodes
        # Another part of the pretend phone (e.g. its launcher). First "Wait"; if it freezes
        # again, "Close app": Android restarts it, and QQ Reader isn't touched.
        other_froze += 1
        choice = 'Wait' if other_froze == 1 else 'Close app'
        button = next((n for n in nodes if n[0] == choice), None)
        print(f'  ({box[0]}: pressed {choice})', flush=True)
        if button:
            sh(f'input tap {button[1][0]} {button[1][1]}')
        pause(3)
    return nodes


def _ui_nodes_once():
    root = read_screen()
    if root is None:
        return []
    nodes = []
    for n in root.iter('node'):
        label = (n.get('text') or '').strip() or (n.get('content-desc') or '').strip()
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds', ''))
        if label and m:
            x1, y1, x2, y2 = map(int, m.groups())
            nodes.append((label, ((x1 + x2) // 2, (y1 + y2) // 2), (x1, y1, x2, y2)))
    return nodes


def wait_for(pred, what: str, timeout: float = 30):
    end = time.time() + timeout
    nodes = []
    tries = 0
    while True:
        if not app_alive():
            problem(f'app stopped while waiting for {what}')
            return None
        nodes = ui_nodes()
        if pred(nodes):
            return nodes
        tries += 1
        # On the simulated phone (script tests) nothing changes by waiting, so 3 tries are enough.
        if time.time() >= end or (os.environ.get('CRASH_CHECK_NO_WAIT') and (tries >= 3 or unreadable_reported)):
            break
        pause(1)
    problem(f'timed out waiting for {what} (saw: {sorted({n[0] for n in nodes})[:15]})')
    screenshot('timeout-' + re.sub(r'\W+', '-', what))
    return None


def menu_visible(nodes) -> bool:
    labels = [n[0] for n in nodes]
    return all(t in labels for t in TABS)


def menu_top(nodes) -> int:
    """Top edge of the bottom menu: the highest of the four buttons' lowest labels."""
    lowest = {}
    for label, _, box in nodes:
        if label in TABS and box[1] > lowest.get(label, -1):
            lowest[label] = box[1]
    return min(lowest.values()) if len(lowest) == 4 else 0


def page_title(nodes):
    """The page's title: the topmost tab name shown above the menu."""
    top = menu_top(nodes)
    above = [n for n in nodes if n[0] in TABS and n[2][3] <= top]
    return min(above, key=lambda n: n[2][1])[0] if above else None


def page_is(tab: str):
    # The menu can list a name more than once (button + its text), so the
    # title above the menu is what shows which page is open.
    return lambda nodes: menu_visible(nodes) and page_title(nodes) == tab


def tap_tab(tab: str) -> None:
    nodes = ui_nodes()
    # The menu button is the lowest element on screen with this name.
    matches = sorted((n for n in nodes if n[0] == tab), key=lambda n: n[1][1])
    if not matches:
        problem(f'menu button "{tab}" not found')
        return
    x, y = matches[-1][1]
    sh(f'input tap {x} {y}')


def title_shown(title: str):
    """A page title near the top of the screen (pages reached from the side bar), with
    the side bar closed (so its own item of the same name can't be mistaken for it)."""
    return lambda nodes: (menu_visible(nodes) and any(n[0] == title and n[2][1] < 400 for n in nodes)
                          and not any(n[0] == 'Close side menu' for n in nodes))


def tap_label(label: str) -> bool:
    """Taps the element with this text or description (the topmost one)."""
    matches = sorted((n for n in ui_nodes() if n[0] == label), key=lambda n: n[1][1])
    if not matches:
        problem(f'"{label}" not found on screen')
        return False
    x, y = matches[0][1]
    sh(f'input tap {x} {y}')
    return True


def visit_all_pages(when: str) -> None:
    for tab in TABS:
        tap_tab(tab)
        if wait_for(page_is(tab), f'{tab} page ({when})', timeout=20) is None:
            return
    # The Settings page, from the side bar.
    if tap_label('Open side menu'):
        pause(1)
        if tap_label('Settings'):
            wait_for(title_shown('Settings'), f'Settings page ({when})', timeout=20)
    screenshot(f'pages-{when}')


LONG_TITLE = 'The Welcoming Party'  # heading of the practice build's long chapter (scrolls away further down)


def long_title_shown(nodes) -> bool:
    return any(LONG_TITLE in n[0] for n in nodes)


def screen_size():
    m = re.search(r'(\d+)x(\d+)', sh('wm size'))
    return (int(m.group(1)), int(m.group(2))) if m else (1080, 2400)


def screen_image() -> bytes:
    return subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, timeout=30).stdout


def tap_text() -> None:
    """One tap on the reading page, in the left margin (clear of links): brings back the
    header and the bottom menu, which hide while reading."""
    w, h = screen_size()
    if screen_rotation() in (1, 3):
        w, h = max(w, h), min(w, h)
    else:
        w, h = min(w, h), max(w, h)
    # Just left of where the chapter's lines start: inside the app even when it is
    # shifted clear of a camera hole (sideways), and clear of links in the text.
    # Only lines really on screen: lines above or below it are listed with an empty box at the edge.
    lefts = [box[0] for label, _, box in ui_nodes() if len(label) > 30 and box[2] - box[0] > 100 and box[3] - box[1] > 10]
    x = max(4, min(lefts) - 20) if lefts else max(4, int(w * 0.02))
    sh(f'input tap {x} {h // 2}')


def fling(times: int, down: bool = True) -> None:
    """Quick finger flicks through the page (down = towards the end)."""
    w, h = screen_size()
    if screen_rotation() in (1, 3):
        w, h = max(w, h), min(w, h)
    else:
        w, h = min(w, h), max(w, h)
    y1, y2 = (int(h * 0.75), int(h * 0.3)) if down else (int(h * 0.3), int(h * 0.75))
    for _ in range(times):
        sh(f'input swipe {w // 2} {y1} {w // 2} {y2} 80')


def long_chapter(practice_apk: str) -> None:
    """9. A very long chapter from the practice build: open it, fling through
    it, rotate while reading. Fails if the app freezes, crashes or won't scroll."""
    sh(f'am force-stop {PKG}')
    sh('settings put system user_rotation 0')
    adb('install', '-r', practice_apk, timeout=180)
    t0 = time.time()
    launch()
    if wait_for(long_title_shown, 'very long chapter to open', timeout=90) is None:
        return
    print(f'  very long chapter opened in {time.time() - t0:.1f}s', flush=True)
    screenshot('long-chapter-top')
    sh(f'dumpsys gfxinfo {PKG} reset')
    # Freeze the status bar (clock, icons) so only the page can change the screen.
    sh('settings put global sysui_demo_allowed 1')
    sh('am broadcast -a com.android.systemui.demo -e command enter')
    sh('am broadcast -a com.android.systemui.demo -e command clock -e hhmm 1200')
    pause(1)
    before = screen_image()
    if not before:
        problem('long chapter: could not take a screenshot to compare')
    fling(40)
    pause(3)
    tap_text()  # the menu is hidden while reading; a tap brings it back
    if wait_for(menu_visible, 'menu after flinging through the long chapter', 30) is None:
        return
    if before and screen_image() == before:
        problem('long chapter did not scroll (screen unchanged after 40 flicks)')
    screenshot('long-chapter-deep')
    fling(10, down=False)
    sh('settings put system user_rotation 1')
    pause(3)
    tap_text()
    if wait_for(menu_visible, 'menu with the long chapter sideways', 30):
        fling(10)
        screenshot('long-chapter-landscape')
    sh('settings put system user_rotation 0')
    pause(3)
    tap_text()
    wait_for(menu_visible, 'menu with the long chapter upright again', 30)
    sh('am broadcast -a com.android.systemui.demo -e command exit')
    g = sh(f'dumpsys gfxinfo {PKG}')
    total = re.search(r'Total frames rendered:\s*(\d+)', g)
    janky = re.search(r'Janky frames:\s*(\d+)\s*\(([\d.]+)%\)', g)
    if total and janky:  # for the record only: the pretend phone draws without a graphics chip
        print(f'  long chapter: {total.group(1)} frames drawn, {janky.group(2)}% slow (pretend phone, no graphics chip)', flush=True)
    mem = re.search(r'TOTAL PSS:\s+(\d+)|TOTAL\s+(\d+)', sh(f'dumpsys meminfo {PKG}'))
    if mem:
        kb = int(mem.group(1) or mem.group(2))
        print(f'  memory use with the long chapter open: {kb // 1024} MB', flush=True)
        if kb > 400 * 1024:
            problem(f'memory use high: {kb // 1024} MB with the long chapter open')


def our_services() -> list[str]:
    """This app's own background services that are running. The page renderer
    (org.chromium.*) runs under the app's name only while the app is open."""
    records = re.findall(r'ServiceRecord\{[^}]*\}', sh(f'dumpsys activity services {PKG}'))
    ours = []
    for rec in records:
        m = re.search(r' u\d+ ([\w.]+)/([^\s}]+)', rec)
        if not m:
            problem(f'could not read a service record: {rec[:120]}')
        elif m.group(1) == PKG and not m.group(2).startswith('org.chromium.'):
            ours.append(f'{m.group(1)}/{m.group(2)}')
    return ours


SAVE_STORY = '⬇ Save whole story'
SAVED_TITLE = 'Reaching for home (Exalted SI/Halo)'  # the practice build's story


def our_notification(start: str) -> bool:
    """True if one of this app's notifications has a title starting with `start`."""
    dump = sh('dumpsys notification --noredact', timeout=60)
    return any(f'pkg={PKG}' in rec and re.search(r'android\.title=String \(' + re.escape(start), rec)
               for rec in dump.split('NotificationRecord('))


def wait_note(start: str, what: str, timeout: float) -> bool:
    end = time.time() + timeout
    tries = 0
    while True:
        if our_notification(start):
            return True
        tries += 1
        if time.time() >= end or (os.environ.get('CRASH_CHECK_NO_WAIT') and tries >= 4):
            break
        pause(2)
    problem(f'saving: timed out waiting for {what}')
    screenshot('timeout-' + re.sub(r'\W+', '-', what))
    return False


READER_MODE = '📖 Reader mode'


def story_page(nodes) -> bool:
    """The story page; Save whole story may be further down than the screen shows."""
    return any(x[0] in ('All posts', SAVE_STORY) for x in nodes)


def tap_further_down(label: str) -> bool:
    """Taps a button on a page that may need scrolling: slow swipes until the
    button is clear of the header and the bottom menu."""
    w, h = screen_size()
    for _ in range(8):
        for text, (x, y), box in ui_nodes():
            if text == label and box[3] - box[1] > 10 and box[1] > h * 0.12 and box[3] < h * 0.85:
                sh(f'input tap {x} {y}')
                return True
        sh(f'input swipe {w // 2} {int(h * 0.7)} {w // 2} {int(h * 0.5)} 600')
        pause(1)
    problem(f'"{label}" not found on the page, even after scrolling')
    return False


def reader_mode() -> bool:
    """From the practice build's story page: open Reader mode, fling through it
    and return to the story page with its Chapter list button."""
    screenshot('story-page')
    if not tap_further_down(READER_MODE):
        return False
    if wait_for(lambda n: any(len(x[0]) > 30 and x[2][3] - x[2][1] > 10 for x in n) and not story_page(n),
                'Reader mode to open', 60) is None:
        return False
    before = screen_image()
    fling(15)
    pause(2)
    if before and screen_image() == before:
        problem('Reader mode did not scroll (screen unchanged after 15 flicks)')
    screenshot('reader-mode')
    tap_text()  # brings back the header
    if wait_for(lambda n: any(x[0] == 'Chapter list' for x in n), 'Chapter list button (Reader mode)', 30) is None:
        return False
    tap_label('Chapter list')
    return wait_for(story_page, 'story page after Reader mode', 60) is not None


def offline_saving() -> None:
    """10. Save whole story, from the practice build's chapter list. There the
    phone's saver makes up each page (about 3 seconds each) instead of asking
    QQ. Fails if the app crashes, no notification shows, saving doesn't finish
    with the app in the background, the saver keeps running afterwards, or
    the story isn't in the Library."""
    sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS')
    sh(f'am force-stop {PKG}')
    launch()
    # Reopens where reading stopped (deep in the chapter), so look for its lines rather than its heading.
    if wait_for(lambda n: any(len(x[0]) > 30 for x in n), 'the chapter to open again (saving)', timeout=90) is None:
        return
    tap_text()  # brings back the header with its Chapter list button
    if wait_for(lambda n: any(x[0] == 'Chapter list' for x in n), 'Chapter list button (saving)', 30) is None:
        return
    tap_label('Chapter list')
    if wait_for(story_page, 'story page (saving)', 60) is None:
        return
    if not reader_mode():
        return
    if not tap_further_down(SAVE_STORY):
        return
    t0 = time.time()
    if not wait_note('Saving', 'the saving notification', 60):
        return
    screenshot('saving')
    sh('input keyevent KEYCODE_HOME')  # saving goes on with the app in the background
    if not wait_note('Saved', 'saving to finish with the app in the background', 240):
        return
    print(f'  saving finished in the background in {time.time() - t0:.0f}s', flush=True)
    pause(3)
    left = our_services()
    if left:
        problem(f'saving: the saver is still running after saving finished: {left}')
    launch()
    tap_tab('Library')
    if wait_for(lambda n: page_is('Library')(n) and any(SAVED_TITLE in x[0] for x in n), 'saved story in the Library', 30):
        screenshot('library-saved')


def launch() -> None:
    sh(f'am start -W -n {PKG}/.MainActivity', timeout=90)


def settle() -> None:
    """Waits for a freshly started pretend phone to calm down: Google Play
    Services must keep the same process for 30 seconds (max ~3 minutes)."""
    last, steady = None, 0
    for _ in range(18):
        pid = sh('pidof com.google.android.gms.persistent').strip()
        steady = steady + 1 if pid and pid == last else 0
        if steady >= 3:
            return
        last = pid
        pause(10)


def main() -> int:
    apk = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    print('Crash check on pretend phone:', sh('getprop ro.build.version.release').strip(), flush=True)

    settle()
    # Start from a clean phone: app closed, upright, online.
    sh(f'am force-stop {PKG}')
    sh('settings put system user_rotation 0')
    sh('cmd connectivity airplane-mode disable'); sh('svc wifi enable'); sh('svc data enable')
    adb('install', '-r', apk, timeout=180)
    adb('logcat', '-G', '16M', check=False)  # big enough that early crashes aren't pushed out
    adb('logcat', '-c', check=False)

    # Permissions the app asks for
    dump = sh(f'dumpsys package {PKG}')
    requested = set(re.findall(r'^\s+(\S+\.permission\.\S+?)(?::|$)', dump.split('requested permissions:')[1].split('install permissions:')[0], re.M)) if 'requested permissions:' in dump else set()
    extra = requested - ALLOWED_PERMISSIONS
    if extra:
        problem(f'unexpected permissions: {sorted(extra)}')

    # 1. Start
    t0 = time.time()
    launch()
    if wait_for(lambda n: page_is('Forums')(n), 'app to open on Forums', timeout=60) is None:
        return finish()
    print(f'  opened in {time.time() - t0:.1f}s', flush=True)
    screenshot('start')

    # 2. Every page from the menu
    visit_all_pages('normal')

    # 3. Back button walks back through pages
    tap_tab('Forums'); wait_for(page_is('Forums'), 'Forums before Back test', 15)
    tap_tab('Library'); wait_for(page_is('Library'), 'Library before Back test', 15)
    tap_tab('History'); wait_for(page_is('History'), 'History before Back test', 15)
    sh('input keyevent KEYCODE_BACK')
    wait_for(page_is('Library'), 'Library after Back', 15)

    # 4. Rotate to landscape and back
    sh('settings put system accelerometer_rotation 0')
    before = screen_rotation()
    sh('settings put system user_rotation 1')
    pause(3)
    after = screen_rotation()
    if before != 0 or after not in (1, 3):
        problem(f'screen did not rotate (turn before {before}, after {after})')
    elif wait_for(menu_visible, 'menu after rotating', 20):
        screenshot('landscape')
        visit_all_pages('landscape')
    sh('settings put system user_rotation 0')
    pause(3)
    wait_for(menu_visible, 'menu after rotating back', 20)

    # 5. Offline
    sh('svc wifi disable'); sh('svc data disable')
    sh('cmd connectivity airplane-mode enable')
    pause(3)
    visit_all_pages('offline')
    sh(f'am force-stop {PKG}')
    launch()  # fresh start while offline
    wait_for(menu_visible, 'menu after reopening offline', 30)
    sh('cmd connectivity airplane-mode disable')
    sh('svc wifi enable'); sh('svc data enable')

    # 6. Background and back
    sh('input keyevent KEYCODE_HOME')
    pause(3)
    launch()
    wait_for(menu_visible, 'menu after returning from background', 30)

    # 6b. Back on the first page tucks the app away without closing or crashing
    sh(f'am force-stop {PKG}')
    launch()
    if wait_for(page_is('Forums'), 'Forums after fresh start', 30):
        sh('input keyevent KEYCODE_BACK')
        pause(2)
        if not app_alive():
            problem('Back on the first page closed the app (should tuck it away)')
        elif PKG in (re.search(r'mCurrentFocus=.*', sh('dumpsys window')) or [''])[0]:
            problem("Back on the first page didn't tuck the app away")
        launch()
        wait_for(menu_visible, 'menu after Back on the first page and reopening', 30)

    # 7. Many fast taps on the menu buttons
    coords = {}
    for label, c, _ in sorted(ui_nodes(), key=lambda n: n[1][1]):
        if label in TABS:
            coords[label] = c  # lowest on screen wins: the menu button
    if len(coords) != 4:
        problem(f'could not find all menu buttons for fast taps: {sorted(coords)}')
    else:
        for i in range(80):
            x, y = coords[TABS[i % 4]]
            sh(f'input tap {x} {y}')
        wait_for(menu_visible, 'menu after fast tapping', 20)

    # 8. Nothing left running in the background after leaving the app
    sh('input keyevent KEYCODE_HOME')
    pause(3)
    jobs = [l for l in sh('dumpsys jobscheduler').splitlines() if PKG in l and 'JOB #' in l]
    if jobs:
        problem(f'background jobs scheduled: {jobs[:3]}')
    # Only services that belong to this app count; the page renderer
    # (org.chromium.*) runs under the app's name only while the app is open.
    ours = our_services()
    if ours:
        problem(f'a background service is running after leaving the app: {ours}')
    mem = re.search(r'TOTAL PSS:\s+(\d+)|TOTAL\s+(\d+)', sh(f'dumpsys meminfo {PKG}'))
    if mem:
        kb = int(mem.group(1) or mem.group(2))
        print(f'  memory use: {kb // 1024} MB', flush=True)
        if kb > 400 * 1024:
            problem(f'memory use high: {kb // 1024} MB')

    # 9. Very long chapter (practice build)
    if len(sys.argv) > 2:
        long_chapter(sys.argv[2])
        # 10. Saving a story for offline reading, in the background (practice build)
        offline_saving()

    return finish()


last_lines: list[str] = []


def finish() -> int:
    global last_lines
    log = adb('logcat', '-d', check=False, timeout=60) + '\n' + adb('logcat', '-b', 'crash', '-d', check=False, timeout=60)
    with open(f'{OUT}/logcat.txt', 'w') as f:
        f.write(log)
    lines = log.splitlines()
    last_lines = lines
    for i, l in enumerate(lines):
        crash = 'FATAL EXCEPTION' in l and any(f'Process: {PKG}' in x for x in lines[i:i + 3])
        if crash or f'ANR in {PKG}' in l:
            problem('crash/freeze in log: ' + ' | '.join(x.strip() for x in lines[i:i + 5]))
            break
    for l in lines:
        # Errors printed by the app's page (Capacitor forwards them to the log).
        if re.search(r'\sE Capacitor/Console\b', l) or ('Capacitor/Console' in l and 'Uncaught' in l):
            problem('page error: ' + l.strip()[:300])
            break
    if not app_alive() and not problems:
        launch()
        pause(3)
        if not app_alive():
            problem('app is not running at the end of the check')

    return 1 if problems else 0


def report() -> int:
    lines = last_lines
    if problems:
        # The phone's own log lines about the app, to show the real cause.
        clues = [l.strip()[:220] for l in lines if (PKG in l or 'chromium' in l.lower() or 'lowmemorykiller' in l)
                 and re.search(r'has died|Kill|kill|ANR|crash|Crash|FATAL|Force finishing|\sE\s|\sF\s|\sW\s|died|Start proc', l)]
        if clues:
            print('Phone log about the app (last 30):')
            for l in clues[-30:]:
                print('    ' + l)
        print(f'✘ Crash check found {len(problems)} problem(s)')
        return 1
    print('✔ Crash check passed: all pages, Back, rotation, offline, background, fast taps'
          + (', saving a story in the background, very long chapter' if len(sys.argv) > 2 else '') + ' — no crashes or freezes')
    return 0


# Android closed the app because Google Play Services on the pretend phone
# restarted (common just after it starts up) — not the app's fault.
PLAY_SERVICES_KILL = re.compile(r'Killing \d+:' + re.escape(PKG) + r'/\S+ .*in dying proc com\.google\.android\.gms')


def attempt() -> int:
    try:
        return main()
    except Exception as e:  # report setup errors clearly
        problem(f'check could not run: {e}')
        return finish() or 1


# Problems that are never excused by a Play Services restart.
REAL_FAULTS = ('crash/freeze', 'page error', "QQ Reader isn't responding", 'unexpected permissions',
               'background service', 'could not read a service', 'Back on the first page', 'memory use high',
               'long chapter', 'saving')


def reset() -> None:
    global unreadable_reported, app_froze_reported, last_lines, other_froze
    problems.clear()
    other_froze = 0
    unreadable_reported = app_froze_reported = False
    last_lines = []


if __name__ == '__main__':
    code = attempt()
    excusable = code and not any(p.startswith(REAL_FAULTS) for p in problems)
    play = any(PLAY_SERVICES_KILL.search(l) for l in last_lines)
    if excusable and (play or other_froze):
        first = list(problems)
        os.replace(f'{OUT}/logcat.txt', f'{OUT}/logcat-attempt1.txt')
        why = ('Google Play Services restarted on the pretend phone and Android closed the app with it' if play
               else "another part of the pretend phone (e.g. its launcher) kept freezing over the app")
        print(f"Note: {why} (not the app's fault). First attempt's problems, for the record:", flush=True)
        for p in first:
            print(f'    (attempt 1) {p}')
        print('Redoing the whole check once.', flush=True)
        reset()
        sh(f'pm clear {PKG}')  # forget what the first attempt saved (placeholder pages), as on a fresh phone
        attempt()
    sys.exit(report())
