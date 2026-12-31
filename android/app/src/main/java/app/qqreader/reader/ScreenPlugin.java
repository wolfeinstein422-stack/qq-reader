package app.qqreader.reader;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;
import app.qqreader.reader.checks.ChecksPlugin;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Small things about the phone itself, none needing a permission: keeping the
 * screen on while reading (src/keepAwake.ts), volume buttons that turn the page
 * (src/volumeButtons.ts), the home screen button (src/shortcut.ts) and the
 * phone's page for opening QQ links in this app.
 */
@CapacitorPlugin(name = "Screen")
public class ScreenPlugin extends Plugin {
    /** True while the app wants the volume buttons (a chapter is open and the setting is on). */
    private static volatile boolean volumeKeys = false;

    @Override
    public void load() {
        volumeKeys = false;
    }

    @PluginMethod
    public void keepOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void volumeKeys(PluginCall call) {
        volumeKeys = Boolean.TRUE.equals(call.getBoolean("on", false));
        call.resolve();
    }

    static boolean wantsVolumeKeys() {
        return volumeKeys;
    }

    void volumePressed(boolean down) {
        JSObject e = new JSObject();
        e.put("down", down);
        notifyListeners("volume", e);
    }

    /** Asks the home screen to add a button that opens the last story. Android shows its own question. */
    @PluginMethod
    public void addHomeButton(PluginCall call) {
        boolean ok = false;
        if (Build.VERSION.SDK_INT >= 26) {
            ShortcutManager sm = getContext().getSystemService(ShortcutManager.class);
            if (sm != null && sm.isRequestPinShortcutSupported()) {
                Intent i = new Intent(Intent.ACTION_MAIN)
                    .setClass(getContext(), MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    .putExtra(ChecksPlugin.ROUTE_EXTRA, "#/last");
                ShortcutInfo s = new ShortcutInfo.Builder(getContext(), "last-story")
                    .setShortLabel("Continue")
                    .setLongLabel("Continue reading")
                    .setIcon(Icon.createWithResource(getContext(), R.mipmap.ic_launcher))
                    .setIntent(i)
                    .build();
                try {
                    ok = sm.requestPinShortcut(s, null);
                } catch (IllegalStateException | IllegalArgumentException e) {
                    ok = false; // the app isn't in front, or the home screen refused
                }
            }
        }
        JSObject out = new JSObject();
        out.put("ok", ok);
        call.resolve(out);
    }

    /** The phone's page where the owner allows this app to open QQ links. */
    @PluginMethod
    public void openLinkSettings(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                getActivity().startActivity(new Intent(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, app));
                call.resolve();
                return;
            }
        } catch (ActivityNotFoundException | SecurityException e) {
            // This phone has no such page: the app's own page has a way there.
        }
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
            call.resolve();
        } catch (ActivityNotFoundException | SecurityException e) {
            call.reject("Couldn't open the phone's settings");
        }
    }
}
