package app.qqreader.reader;

import android.os.Build;
import android.os.Bundle;
import app.qqreader.reader.offline.OfflineSaverPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Saving stories for offline reading (src/offline/native.ts).
        registerPlugin(OfflineSaverPlugin.class);
        super.onCreate(savedInstanceState);
        // Owner's choice: the recent-apps screen shows a blank picture instead of
        // what's being read. Screenshots still work. Android 13 and newer.
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
        }
    }
}
