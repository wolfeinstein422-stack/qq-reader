package app.qqreader.reader;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import app.qqreader.reader.checks.ChecksPlugin;
import app.qqreader.reader.offline.OfflineSaverPlugin;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    private AppLock lock;
    /** Being rebuilt after Android closed the app: its first request (link, notification) was already followed. */
    private boolean rebuilding;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Saving stories for offline reading (src/offline/native.ts).
        registerPlugin(OfflineSaverPlugin.class);
        // Background checks for new chapters and replies (src/checks/native.ts).
        registerPlugin(ChecksPlugin.class);
        // Keeping the screen on while reading (src/keepAwake.ts).
        registerPlugin(ScreenPlugin.class);
        // Backups and e-books, and the app lock switch (src/phone.ts).
        registerPlugin(FilesPlugin.class);
        registerPlugin(LockPlugin.class);
        rebuilding = savedInstanceState != null;
        super.onCreate(savedInstanceState); // also calls onNewIntent with the first request
        lock = new AppLock(this, getBridge().getWebView());
        lock.opened();
        takeRoute(getIntent());
        rebuilding = false;
        // Owner's choice: the recent-apps screen shows a blank picture instead of
        // what's being read. Screenshots still work. Android 13 and newer.
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeRoute(intent);
    }

    @Override
    public void onStart() {
        super.onStart();
        if (lock != null) lock.onStart();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (lock != null) lock.onResume();
    }

    @Override
    public void onStop() {
        super.onStop();
        if (lock != null) lock.onStop();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == AppLock.ASK && lock != null) {
            lock.answered(resultCode == RESULT_OK);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /** Volume buttons turn the page while the app asks for them; otherwise they change the volume. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean volume = k == KeyEvent.KEYCODE_VOLUME_DOWN || k == KeyEvent.KEYCODE_VOLUME_UP;
        if (!volume || !ScreenPlugin.wantsVolumeKeys() || (lock != null && lock.locked()) || getBridge() == null) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
            PluginHandle h = getBridge().getPlugin("Screen");
            if (h != null) ((ScreenPlugin) h.getInstance()).volumePressed(k == KeyEvent.KEYCODE_VOLUME_DOWN);
        }
        return true;
    }

    /** A tapped "new chapters" notification says which page to open. */
    private void takeRoute(Intent intent) {
        if (intent == null || rebuilding) return;
        // Reopened from the recent-apps screen: Android hands back the old notification's request; don't follow it again.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        ChecksPlugin.setLaunchRoute(intent.getStringExtra(ChecksPlugin.ROUTE_EXTRA));
        intent.removeExtra(ChecksPlugin.ROUTE_EXTRA);
        // A QQ link tapped in another app (the app checks it again before opening anything).
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            ChecksPlugin.setLaunchLink(intent.getData());
            intent.setData(null);
        }
    }
}
