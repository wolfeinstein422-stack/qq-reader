package app.qqreader.reader.checks;

import android.Manifest;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.File;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's link to background checks (see src/checks/native.ts): saves the
 * owner's choices and Library list for the check, turns the schedule on or off,
 * runs a check now, and hands back what was found.
 */
@CapacitorPlugin(name = "Checks", permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class ChecksPlugin extends Plugin {
    public static final String ROUTE_EXTRA = "qqRoute";
    static final int JOB_ID = 4242;
    private static volatile String launchRoute = null;
    private final ExecutorService work = Executors.newSingleThreadExecutor();

    /** A notification was tapped: the page it should open (checked by the app before use). */
    public static void setLaunchRoute(String route) {
        if (route != null && route.startsWith("#/") && route.length() < 300) launchRoute = route;
    }

    private static volatile String launchLink = null;

    /** A QQ link was tapped in another app. */
    public static void setLaunchLink(Uri link) {
        String s = link.toString();
        if (CheckLogic.isQQHost(link.getHost()) && s.length() < 1000) launchLink = s;
    }

    @PluginMethod
    public void takeLink(PluginCall call) {
        String l = launchLink;
        launchLink = null;
        JSObject out = new JSObject();
        if (l != null) out.put("url", l);
        call.resolve(out);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        JSObject config = call.getObject("config", new JSObject());
        work.execute(() -> {
            try {
                Context ctx = getContext();
                CheckRunner.writeFile(new File(CheckRunner.dir(ctx), "config.json"), config.toString());
                schedule(ctx, config);
                call.resolve();
            } catch (IOException | RuntimeException e) {
                call.reject("Couldn't save the check settings");
            }
        });
    }

    static void schedule(Context ctx, JSONObject config) {
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        if (!config.optBoolean("on", false)) {
            js.cancel(JOB_ID);
            return;
        }
        int hours = Math.max(1, Math.min(48, config.optInt("hours", 6)));
        long period = hours * 3600_000L;
        JobInfo current = js.getPendingJob(JOB_ID);
        int net = config.optBoolean("wifiOnly", true) ? JobInfo.NETWORK_TYPE_UNMETERED : JobInfo.NETWORK_TYPE_ANY;
        if (current != null && current.getIntervalMillis() == period && current.getNetworkType() == net) return; // unchanged: keep its timing
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(ctx, CheckJobService.class))
            .setPeriodic(period, Math.min(period / 2, 3600_000L))
            .setRequiredNetworkType(net)
            .setRequiresBatteryNotLow(true)
            .build();
        js.schedule(job);
    }

    @PluginMethod
    public void results(PluginCall call) {
        work.execute(() -> {
            try {
                JSONObject s;
                synchronized (CheckRunner.STATE_LOCK) {
                    s = CheckRunner.readJson(new File(CheckRunner.dir(getContext()), "state.json"));
                }
                call.resolve(toJs(s));
            } catch (RuntimeException e) {
                call.reject("Couldn't read the check results");
            }
        });
    }

    /** The owner opened a story: its "new chapters" count starts again from 0. */
    @PluginMethod
    public void seen(PluginCall call) {
        reset(call, "stories");
    }

    /** The owner opened a followed author's list. */
    @PluginMethod
    public void seenAuthor(PluginCall call) {
        reset(call, "authors");
    }

    private void reset(PluginCall call, String list) {
        String key = call.getString("key", "");
        work.execute(() -> {
            try {
                synchronized (CheckRunner.STATE_LOCK) {
                    File f = new File(CheckRunner.dir(getContext()), "state.json");
                    JSONObject state = CheckRunner.readJson(f);
                    JSONObject all = state.optJSONObject(list);
                    JSONObject st = all == null ? null : all.optJSONObject(key);
                    if (st != null && st.optInt("fresh", 0) != 0) {
                        st.put("fresh", 0);
                        CheckRunner.writeFile(f, state.toString());
                    }
                }
                call.resolve();
            } catch (JSONException | IOException | RuntimeException e) {
                call.reject("Couldn't save");
            }
        });
    }

    /** "Check now" in Settings (the app is open, so no schedule needed). */
    @PluginMethod
    public void runNow(PluginCall call) {
        // Its own thread, so "seen" and "results" aren't held up while it runs.
        new Thread(() -> {
            try {
                JSONObject s;
                synchronized (CheckRunner.STATE_LOCK) {
                    s = CheckRunner.readJson(new File(CheckRunner.dir(getContext()), "state.json"));
                }
                long now = System.currentTimeMillis() / 1000;
                // A check finished in the last 3 minutes (maybe a scheduled one): show that instead of asking QQ again.
                if (now - s.optLong("lastRun", 0) >= RECENT_SECS) s = CheckRunner.run(getContext(), () -> false);
                call.resolve(toJs(s));
            } catch (RuntimeException e) {
                call.reject("Check failed");
            }
        }, "qq-check-now").start();
    }

    static final long RECENT_SECS = 180;

    @PluginMethod
    public void takeLaunchRoute(PluginCall call) {
        String r = launchRoute;
        launchRoute = null;
        JSObject out = new JSObject();
        if (r != null) out.put("route", r);
        call.resolve(out);
    }

    private static JSObject toJs(JSONObject o) {
        try {
            return new JSObject(o.toString());
        } catch (JSONException e) {
            return new JSObject();
        }
    }
}
