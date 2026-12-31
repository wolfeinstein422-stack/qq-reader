"""Tests for the crash check script itself, using a simulated phone (fake/adb).
Each case says whether the crash check must pass or fail."""
import os, subprocess, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def run_check(*apks, **fake):
    with tempfile.TemporaryDirectory() as d:
        env = {**os.environ, 'PATH': f'{HERE}/fake:' + os.environ['PATH'], 'FAKE_STATE': f'{d}/state.json',
               'CRASH_CHECK_NO_WAIT': '1', **fake}
        r = subprocess.run([sys.executable, f'{HERE}/crash_check.py', 'app.apk', *apks], cwd=d, env=env,
                           capture_output=True, text=True, timeout=300)
        return r.returncode, r.stdout + r.stderr


class CrashCheck(unittest.TestCase):
    def assertPasses(self, *apks, **fake):
        code, out = run_check(*apks, **fake)
        self.assertEqual(code, 0, out)

    def assertFails(self, expect, *apks, **fake):
        code, out = run_check(*apks, **fake)
        self.assertNotEqual(code, 0, f'should have failed: {out}')
        self.assertIn(expect, out)

    def test_healthy_app_passes(self):
        self.assertPasses()

    def test_healthy_app_with_doubled_menu_labels_passes(self):
        self.assertPasses(FAKE_DUP='1')

    def test_pages_not_changing_fails_even_with_doubled_menu_labels(self):
        self.assertFails('timed out waiting for Library page', FAKE_DUP='1', FAKE_STUCK='1')

    def test_stale_screen_reading_is_not_trusted(self):
        self.assertFails('screen could not be read', FAKE_STALE='1')

    def test_screen_not_rotating_fails(self):
        self.assertFails('did not rotate', FAKE_NO_ROTATE='1')

    def test_rotation_seen_when_camera_hole_shifts_the_app(self):
        self.assertPasses(FAKE_CUTOUT='1')

    def test_extra_permission_fails(self):
        self.assertFails('unexpected permissions', FAKE_PERM='\n    android.permission.CAMERA')

    def test_our_crash_fails(self):
        self.assertFails('crash/freeze', FAKE_LOG='E AndroidRuntime: FATAL EXCEPTION: main\nE AndroidRuntime: Process: app.qqreader.reader, PID: 1')

    def test_our_crash_in_crash_buffer_fails(self):
        self.assertFails('crash/freeze', FAKE_CRASHLOG='E AndroidRuntime: FATAL EXCEPTION: main\nE AndroidRuntime: Process: app.qqreader.reader, PID: 1')

    def test_other_app_crash_is_ignored(self):
        self.assertPasses(FAKE_LOG='E AndroidRuntime: FATAL EXCEPTION: main\nE AndroidRuntime: Process: com.android.systemui, PID: 1')

    def test_page_error_fails(self):
        self.assertFails('page error', FAKE_LOG='11-25 10:00:00.000 1 1 E Capacitor/Console: File: x - Line 1 - Msg: Uncaught TypeError')

    def test_borrowed_web_viewer_service_is_ignored(self):
        self.assertPasses(FAKE_SERVICES='ACTIVITY MANAGER SERVICES\n  * ServiceRecord{1a2b u0 com.google.android.webview/org.chromium.content.app.SandboxedProcessService0:0}\n    app=ProcessRecord{3c u0a99 app.qqreader.reader}')

    def test_page_renderer_running_under_our_name_is_ignored(self):
        self.assertPasses(FAKE_SERVICES='  * ServiceRecord{9f u0 app.qqreader.reader/org.chromium.content.app.SandboxedProcessService0:0}')

    def test_problems_come_with_phone_log_lines_about_the_app(self):
        code, out = run_check(FAKE_STUCK='1', FAKE_LOG='11-25 10:00 I ActivityManager: Process app.qqreader.reader (pid 1234) has died: fg TOP')
        self.assertNotEqual(code, 0)
        self.assertIn('has died', out)

    def test_our_own_background_service_fails(self):
        self.assertFails('background service', FAKE_SERVICES='  * ServiceRecord{1a2b u0 app.qqreader.reader/.SyncService}')

    def test_play_services_restart_once_is_retried_and_passes(self):
        code, out = run_check(FAKE_DYING='once')
        self.assertEqual(code, 0, out)
        self.assertIn('Google Play Services restarted', out)

    def test_redo_starts_without_what_the_first_attempt_saved(self):
        # The practice story saved by the first attempt is placeholder pages: reading it again would fail.
        code, out = run_check('practice.apk', FAKE_DYING='early')
        self.assertEqual(code, 0, out)
        self.assertIn('Google Play Services restarted', out)
        self.assertEqual(out.count('saving finished in the background'), 2, out)

    def test_real_crash_is_not_hidden_by_the_redo(self):
        self.assertFails('crash/freeze', FAKE_DYING='once',
                         FAKE_LOG_FIRST='E AndroidRuntime: FATAL EXCEPTION: main\nE AndroidRuntime: Process: app.qqreader.reader, PID: 1')

    def test_unusual_service_record_still_counts(self):
        self.assertFails('background service', FAKE_SERVICES='  * ServiceRecord{1a2b u0 app.qqreader.reader/.SyncService c:app.qqreader.reader}')

    def test_back_on_first_page_closing_the_app_fails(self):
        self.assertFails('Back on the first page closed the app', FAKE_BACK_CLOSES='1')

    def test_play_services_restart_every_time_fails(self):
        self.assertFails('app stopped', FAKE_DYING='always')

    def test_other_part_of_phone_not_responding_is_waited_out(self):
        code, out = run_check(FAKE_SYSTEM_ANR='1')
        self.assertEqual(code, 0, out)
        self.assertIn("pressed Wait", out)

    def test_other_part_of_phone_freezing_again_is_closed(self):
        code, out = run_check(FAKE_SYSTEM_ANR='sticky')
        self.assertEqual(code, 0, out)
        self.assertIn("pressed Close app", out)

    def test_other_part_of_phone_freezing_all_attempt_long_is_redone_once(self):
        code, out = run_check(FAKE_SYSTEM_ANR='attempt1')
        self.assertEqual(code, 0, out)
        self.assertIn('kept freezing over the app', out)
        self.assertIn('Redoing the whole check once', out)

    def test_our_app_not_responding_fails(self):
        self.assertFails("QQ Reader isn't responding", FAKE_APP_ANR='1')

    def test_app_not_running_fails(self):
        self.assertFails('app stopped', FAKE_DEAD='1')

    # 9. Very long chapter (practice build)
    def test_long_chapter_passes(self):
        code, out = run_check('practice.apk')
        self.assertEqual(code, 0, out)
        self.assertIn('very long chapter opened', out)
        self.assertIn('very long chapter —', out)

    def test_long_chapter_skipped_without_practice_build(self):
        code, out = run_check()
        self.assertEqual(code, 0, out)
        self.assertNotIn('long chapter', out)

    def test_long_chapter_not_scrolling_fails(self):
        self.assertFails('long chapter did not scroll', 'practice.apk', FAKE_NO_SCROLL='1')

    def test_long_chapter_without_screenshots_fails(self):
        self.assertFails('could not take a screenshot', 'practice.apk', FAKE_NO_SCREENSHOT='1')

    def test_long_chapter_not_opening_fails(self):
        self.assertFails('timed out waiting for very long chapter to open', 'practice.apk', FAKE_LONG_BROKEN='1')

    def test_long_chapter_sideways_with_camera_hole_passes(self):
        self.assertPasses('practice.apk', FAKE_CUTOUT='1')

    def test_long_chapter_tap_not_bringing_menu_back_fails(self):
        self.assertFails('timed out waiting for menu after flinging', 'practice.apk', FAKE_TAP_IGNORED='1')

    def test_settings_not_opening_with_side_bar_left_open_fails(self):
        self.assertFails('timed out waiting for Settings page', FAKE_SETTINGS_STUCK='1')

    def test_side_bar_not_opening_fails(self):
        self.assertFails('"Settings" not found', FAKE_NO_SIDE='1')

    def test_long_chapter_crash_while_scrolling_fails(self):
        self.assertFails('app stopped while waiting for menu after flinging', 'practice.apk', FAKE_LONG_CRASH='1')


    # Reader mode, from the story page (practice build)
    def test_reader_mode_missing_fails(self):
        self.assertFails('Reader mode" not found on the page', 'practice.apk', FAKE_NO_READER_MODE='1')

    def test_reader_mode_not_opening_fails(self):
        self.assertFails('timed out waiting for Reader mode to open', 'practice.apk', FAKE_READER_MODE_STUCK='1')

    # 10. Saving a story in the background (practice build)
    def test_saving_passes(self):
        code, out = run_check('practice.apk')
        self.assertEqual(code, 0, out)
        self.assertIn('saving finished in the background', out)

    def test_saving_without_notification_fails(self):
        self.assertFails('saving: timed out waiting for the saving notification', 'practice.apk', FAKE_NO_SAVE='1')

    def test_saving_never_finishing_fails(self):
        self.assertFails('saving: timed out waiting for saving to finish', 'practice.apk', FAKE_SAVE_STUCK='1')

    def test_saver_left_running_fails(self):
        self.assertFails('saving: the saver is still running', 'practice.apk', FAKE_SAVER_LEFT='1')

    def test_other_apps_saving_notification_is_ignored(self):
        # The pretend phone's own "Saving screenshot" note must not count as ours.
        self.assertFails('saving: timed out waiting for the saving notification', 'practice.apk', FAKE_NO_SAVE='1')


if __name__ == '__main__':
    unittest.main()
