package app.qqreader.reader;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;

/**
 * App lock (Settings → Privacy, off to begin with): when the app is opened, or
 * returned to after a minute away, everything is covered until the phone's own
 * unlock (fingerprint, face, PIN or pattern) succeeds. The app never sees the
 * fingerprint or PIN; Android only says yes or no.
 */
final class AppLock {
    static final int ASK = 7301;
    static final long AWAY_MS = 60_000;
    private static final String PREFS = "lock";

    private final AppCompatActivity activity;
    private final View page;
    private View cover;
    private boolean asking;
    /** The owner backed out of the unlock screen: wait for the button instead of asking again at once. */
    private boolean declined;
    private long leftAt;
    /** While locked, Back tucks the app away instead of reaching the page behind the cover. */
    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            activity.moveTaskToBack(true);
        }
    };

    AppLock(AppCompatActivity activity, View page) {
        this.activity = activity;
        this.page = page;
        activity.getOnBackPressedDispatcher().addCallback(activity, back);
    }

    static boolean isOn(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("on", false);
    }

    /** False if the phone couldn't store it. */
    static boolean setOn(Context c, boolean on) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("on", on).commit();
    }

    /** Android's own unlock screen, or null if the phone has no lock. */
    @SuppressWarnings("deprecation") // the newer way needs an extra permission for the same screen
    static Intent question(Context c, String why) {
        KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
        return km == null || !km.isDeviceSecure() ? null : km.createConfirmDeviceCredentialIntent("QQ Reader", why);
    }

    boolean locked() {
        return cover != null;
    }

    void opened() {
        if (isOn(activity)) lock();
    }

    void onStart() {
        boolean away = leftAt > 0 && SystemClock.elapsedRealtime() - leftAt >= AWAY_MS;
        if (away && !locked() && isOn(activity)) lock();
    }

    void onResume() {
        if (locked() && !asking && !declined) ask();
    }

    void onStop() {
        if (asking) return; // only the unlock screen in front
        declined = false;
        if (!locked()) leftAt = SystemClock.elapsedRealtime();
    }

    void answered(boolean yes) {
        asking = false;
        declined = !yes;
        if (yes) unlock();
    }

    private void ask() {
        Intent q = question(activity, "Unlock to open");
        if (q == null) {
            unlock(); // the owner removed the phone's lock (which needed it), so there is nothing to ask
            return;
        }
        asking = true;
        declined = false;
        activity.startActivityForResult(q, ASK);
    }

    private void unlock() {
        leftAt = 0;
        if (cover == null) return;
        ((ViewGroup) cover.getParent()).removeView(cover);
        cover = null;
        back.setEnabled(false);
        page.setVisibility(View.VISIBLE);
        page.requestFocus();
    }

    private void lock() {
        if (cover != null) return;
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(0xFF101114);
        box.setClickable(true); // touches stop here
        TextView t = new TextView(activity);
        t.setText("QQ Reader is locked");
        t.setTextColor(0xFFE8EAED);
        t.setTextSize(20);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 0, 0, 48);
        Button b = new Button(activity);
        b.setText("Unlock");
        b.setOnClickListener(v -> {
            if (!asking) ask();
        });
        LinearLayout.LayoutParams wrap = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        box.addView(t, wrap);
        box.addView(b, new LinearLayout.LayoutParams(wrap));
        // The page itself is hidden too, so nothing of it can be read, typed into or read aloud by the phone.
        page.setVisibility(View.INVISIBLE);
        activity.addContentView(box, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        cover = box;
        back.setEnabled(true);
    }
}
