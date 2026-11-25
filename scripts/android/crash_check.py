#!/usr/bin/env python3
"""Crash check on a pretend phone (Android emulator), run by GitHub.

Installs the APK, then: opens every page from the bottom menu, uses the Back
button, rotates the screen, goes offline, sends the app to the background and
back, and checks that the app never crashes or freezes. Also checks that the
app asks for no unexpected permissions and runs nothing in the background.

Usage: crash_check.py path/to/app.apk  (adb must already see the emulator)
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
    # Private permission added by Android's support library; only this app can use it.
    f'{PKG}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
}
OUT = 'crash-check-output'
problems: list[str] = []
shot_no = 0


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


def ui_nodes():
    """Returns (text, (x, y) centre) for every on-screen element with text or a description."""
    for _ in range(3):
        sh('uiautomator dump /sdcard/ui.xml', timeout=45)
        xml = sh('cat /sdcard/ui.xml')
        if '<hierarchy' in xml:
            break
        time.sleep(1)
    else:
        return []
    try:
        root = ET.fromstring(xml[xml.index('<?xml') if '<?xml' in xml else xml.index('<hierarchy'):])
    except (ET.ParseError, ValueError):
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
    while time.time() < end:
        nodes = ui_nodes()
        if pred(nodes):
            return nodes
        if not app_alive():
            problem(f'app stopped while waiting for {what}')
            return None
        time.sleep(1)
    problem(f'timed out waiting for {what} (saw: {sorted({n[0] for n in nodes})[:15]})')
    screenshot('timeout-' + re.sub(r'\W+', '-', what))
    return None


def menu_visible(nodes) -> bool:
    labels = [n[0] for n in nodes]
    return all(t in labels for t in TABS)


def page_is(tab: str):
    # The page title and the menu button both carry the name, so it appears at least twice.
    return lambda nodes: menu_visible(nodes) and sum(1 for n in nodes if n[0] == tab) >= 2


def tap_tab(tab: str) -> None:
    nodes = ui_nodes()
    # The menu button is the lowest element on screen with this name.
    matches = sorted((n for n in nodes if n[0] == tab), key=lambda n: n[1][1])
    if not matches:
        problem(f'menu button "{tab}" not found')
        return
    x, y = matches[-1][1]
    sh(f'input tap {x} {y}')


def visit_all_pages(when: str) -> None:
    for tab in TABS:
        tap_tab(tab)
        if wait_for(page_is(tab), f'{tab} page ({when})', timeout=20) is None:
            return
    screenshot(f'pages-{when}')


def launch() -> None:
    sh(f'am start -W -n {PKG}/.MainActivity', timeout=90)


def main() -> int:
    apk = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    print('Crash check on pretend phone:', sh('getprop ro.build.version.release').strip(), flush=True)

    adb('install', '-r', apk, timeout=180)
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
    sh('settings put system user_rotation 1')
    time.sleep(3)
    if wait_for(menu_visible, 'menu after rotating', 20):
        screenshot('landscape')
        visit_all_pages('landscape')
    sh('settings put system user_rotation 0')
    time.sleep(3)
    wait_for(menu_visible, 'menu after rotating back', 20)

    # 5. Offline
    sh('svc wifi disable'); sh('svc data disable')
    sh('cmd connectivity airplane-mode enable')
    time.sleep(3)
    visit_all_pages('offline')
    launch()  # reopen while offline
    wait_for(menu_visible, 'menu after reopening offline', 30)
    sh('cmd connectivity airplane-mode disable')
    sh('svc wifi enable'); sh('svc data enable')

    # 6. Background and back
    sh('input keyevent KEYCODE_HOME')
    time.sleep(3)
    launch()
    wait_for(menu_visible, 'menu after returning from background', 30)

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
    time.sleep(3)
    jobs = [l for l in sh('dumpsys jobscheduler').splitlines() if PKG in l and 'JOB #' in l]
    if jobs:
        problem(f'background jobs scheduled: {jobs[:3]}')
    services = sh(f'dumpsys activity services {PKG}')
    if 'ServiceRecord' in services:
        problem('a background service is running after leaving the app')
    mem = re.search(r'TOTAL PSS:\s+(\d+)|TOTAL\s+(\d+)', sh(f'dumpsys meminfo {PKG}'))
    if mem:
        kb = int(mem.group(1) or mem.group(2))
        print(f'  memory use: {kb // 1024} MB', flush=True)
        if kb > 400 * 1024:
            problem(f'memory use high: {kb // 1024} MB')

    return finish()


def finish() -> int:
    log = adb('logcat', '-d', check=False, timeout=60)
    with open(f'{OUT}/logcat.txt', 'w') as f:
        f.write(log)
    lines = log.splitlines()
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
        time.sleep(3)
        if not app_alive():
            problem('app is not running at the end of the check')

    if problems:
        print(f'✘ Crash check found {len(problems)} problem(s)')
        return 1
    print('✔ Crash check passed: all pages, Back, rotation, offline, background, fast taps — no crashes or freezes')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as e:  # report setup errors clearly
        problem(f'check could not run: {e}')
        sys.exit(finish() or 1)
