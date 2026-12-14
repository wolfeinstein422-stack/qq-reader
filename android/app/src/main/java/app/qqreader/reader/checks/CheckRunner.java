package app.qqreader.reader.checks;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.webkit.CookieManager;
import app.qqreader.reader.offline.SaveQueue;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One background check (step 3.5): each Library story with alerts on gets its
 * chapter feed read (one request each, at least 2 seconds apart, at most 40
 * stories), then the watched-threads page if chosen (one request). What's new
 * is kept in files/checks/state.json for the app, and shown as notifications
 * (step 3.6). Runs from CheckJobService (scheduled) or "Check now" in Settings.
 */
public final class CheckRunner {
    static final String QQ = "https://forum.questionablequesting.com";
    static final int MAX_STORIES = 40;
    private static final long EXTRA_GAP_MS = 1000; // on top of the shared one-a-second gate
    private static final int MAX_BYTES = 3 * 1024 * 1024;
    static final String CHANNEL = "checks";
    private static final int GROUP_NOTE_ID = 7001;
    private static final Object RUN_LOCK = new Object();

    public interface Stop {
        boolean stopped();
    }

    private CheckRunner() {}

    static File dir(Context c) {
        File d = new File(c.getFilesDir(), "checks");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    static String readFile(File f) {
        if (!f.isFile()) return "";
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int r;
            while ((r = in.read(b)) > 0) out.write(b, 0, r);
            return out.toString("UTF-8");
        } catch (IOException e) {
            return "";
        }
    }

    /** Written whole or not at all. */
    static void writeFile(File f, String text) throws IOException {
        File tmp = new File(f.getPath() + ".part");
        try (OutputStream out = new FileOutputStream(tmp)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
        if (!tmp.renameTo(f)) {
            tmp.delete();
            throw new IOException("Can't save " + f.getName());
        }
    }

    static JSONObject readJson(File f) {
        try {
            String s = readFile(f);
            return s.isEmpty() ? new JSONObject() : new JSONObject(s);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** Runs one check. Returns the state afterwards (also saved). Only one check at a time. */
    public static JSONObject run(Context ctx, Stop stop) {
        synchronized (RUN_LOCK) {
            File dir = dir(ctx);
            JSONObject config = readJson(new File(dir, "config.json"));
            JSONObject state = readJson(new File(dir, "state.json"));
            long now = System.currentTimeMillis() / 1000;
            String problem = "";
            Map<String, Integer> storyNews = new LinkedHashMap<>();
            Map<String, String> storyRoute = new HashMap<>();
            List<String> threadNews = new ArrayList<>();
            List<String> threadIds = new ArrayList<>();
            String ua = config.optString("ua", "Mozilla/5.0 (Linux; Android) QQReader");
            try {
                JSONObject stories = state.optJSONObject("stories");
                if (stories == null) stories = new JSONObject();
                JSONArray list = config.optJSONArray("stories");
                JSONObject kept = new JSONObject();
                int asked = 0;
                for (int i = 0; list != null && i < list.length(); i++) {
                    JSONObject s = list.optJSONObject(i);
                    if (s == null) continue;
                    String key = s.optString("key", "");
                    String id = s.optString("id", "");
                    if (!key.matches("\\d{1,12}") || !id.matches("[A-Za-z0-9_%-]*\\.?\\d{1,12}")) continue;
                    JSONObject st = stories.optJSONObject(key);
                    if (st == null) st = new JSONObject();
                    kept.put(key, st);
                    if (!s.optBoolean("alerts", true) || asked >= MAX_STORIES) continue;
                    if (stop.stopped()) break;
                    asked++;
                    String body;
                    try {
                        body = fetch(QQ + "/threads/" + id + "/threadmarks.rss?threadmark_category=1", ua);
                    } catch (IOException e) {
                        problem = "No connection";
                        break;
                    }
                    if (body == null || !CheckLogic.isFeed(body)) continue; // gone, members only, or QQ busy: try next time
                    List<CheckLogic.Chapter> feed = CheckLogic.parseFeed(body);
                    long newest = CheckLogic.newest(feed);
                    long known = st.optLong("newest", 0);
                    st.put("checked", now);
                    if (known == 0) {
                        st.put("newest", newest); // first look: nothing counts as new
                        continue;
                    }
                    List<CheckLogic.Chapter> fresh = CheckLogic.newSince(feed, known);
                    if (fresh.isEmpty()) continue;
                    st.put("newest", newest);
                    st.put("fresh", st.optInt("fresh", 0) + fresh.size());
                    st.put("latest", fresh.get(0).title);
                    String title = s.optString("title", "");
                    storyNews.put(title.isEmpty() ? "A story" : title, st.getInt("fresh"));
                    storyRoute.put(title.isEmpty() ? "A story" : title, "#/threads/" + id + "/chapters");
                }
                state.put("stories", kept); // stories no longer in the Library are forgotten

                if (config.optBoolean("watched", true) && !stop.stopped() && problem.isEmpty()) {
                    JSONObject w = state.optJSONObject("watched");
                    if (w == null) w = new JSONObject();
                    try {
                        String page = fetch(QQ + "/watched/threads/?unread=0", ua);
                        if (page != null && CheckLogic.isLoginPage(page)) problem = "Logged out of QQ";
                        else if (page != null) {
                            long baseline = w.optLong("baseline", 0);
                            if (baseline == 0) {
                                w.put("baseline", now); // first look: only posts after now count
                                baseline = now;
                            }
                            JSONObject alerted = w.optJSONObject("alerted");
                            if (alerted == null) alerted = new JSONObject();
                            Map<String, Long> seen = new HashMap<>();
                            for (Iterator<String> it = alerted.keys(); it.hasNext();) {
                                String k = it.next();
                                seen.put(k, alerted.optLong(k));
                            }
                            for (CheckLogic.Watched row : CheckLogic.watchedNews(CheckLogic.parseWatched(page), seen, baseline)) {
                                alerted.put(row.key, row.latest);
                                threadNews.add(row.title);
                                threadIds.add(row.id);
                            }
                            // Keep the list small: drop marks older than 60 days.
                            for (Iterator<String> it = alerted.keys(); it.hasNext();) if (alerted.optLong(it.next()) < now - 60L * 86400) it.remove();
                            w.put("alerted", alerted);
                        }
                    } catch (IOException e) {
                        problem = "No connection";
                    }
                    state.put("watched", w);
                }
                state.put("lastRun", now);
                state.put("problem", problem);
                writeFile(new File(dir, "state.json"), state.toString());
            } catch (JSONException | IOException e) {
                try {
                    state.put("problem", "Couldn't save the check");
                } catch (JSONException ignored) {
                    // nothing more to do
                }
            }
            notifyNews(ctx, config.optBoolean("group", true), storyNews, storyRoute, threadNews, threadIds);
            return state;
        }
    }

    /** A QQ page or feed as text, or null if QQ said no (not 2xx). IOException = no connection. */
    static String fetch(String address, String ua) throws IOException {
        try {
            SaveQueue.waitTurn();
            Thread.sleep(EXTRA_GAP_MS);
        } catch (InterruptedException e) {
            throw new IOException("Interrupted");
        }
        URL url = new URL(address);
        for (int hop = 0; hop < 5; hop++) {
            if (!"https".equals(url.getProtocol()) || url.getHost() == null || !url.getHost().endsWith("questionablequesting.com")) return null;
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(20_000);
                c.setReadTimeout(30_000);
                c.setRequestProperty("User-Agent", ua);
                String cookies = CookieManager.getInstance().getCookie(url.toString());
                if (cookies != null) c.setRequestProperty("Cookie", cookies);
                int code = c.getResponseCode();
                keepCookies(url, c.getHeaderFields());
                if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                    url = new URL(url, c.getHeaderField("Location"));
                    continue;
                }
                InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                if (in == null) return null;
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream s = in) {
                    byte[] b = new byte[16 * 1024];
                    int r;
                    while ((r = s.read(b)) > 0) {
                        if (out.size() + r > MAX_BYTES) return null;
                        out.write(b, 0, r);
                    }
                }
                String text = out.toString("UTF-8");
                // QQ answers "log in" with 403 and its log-in page: hand that back so it can be told apart.
                if (code >= 200 && code < 300) return text;
                return CheckLogic.isLoginPage(text) ? text : null;
            } finally {
                c.disconnect();
            }
        }
        return null;
    }

    private static void keepCookies(URL url, Map<String, List<String>> headers) {
        CookieManager cm = CookieManager.getInstance();
        for (Map.Entry<String, List<String>> e : headers.entrySet()) {
            if (e.getKey() == null || !e.getKey().equalsIgnoreCase("Set-Cookie")) continue;
            for (String v : e.getValue()) cm.setCookie(url.toString(), v);
        }
        cm.flush();
    }

    // ---------- Notifications (step 3.6) ----------

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "New chapters and replies", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Stories in your Library with new chapters, and watched threads with new posts.");
        nm.createNotificationChannel(ch);
    }

    private static PendingIntent open(Context ctx, String route, int code) {
        Intent i = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (i == null) i = new Intent();
        i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra(ChecksPlugin.ROUTE_EXTRA, route);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Builder builder(Context ctx) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
        return b.setSmallIcon(android.R.drawable.stat_notify_chat).setAutoCancel(true).setOnlyAlertOnce(true);
    }

    static void notifyNews(Context ctx, boolean group, Map<String, Integer> stories, Map<String, String> storyRoute, List<String> threads, List<String> threadIds) {
        if (stories.isEmpty() && threads.isEmpty()) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        ensureChannel(ctx);
        try {
            if (group || stories.size() + threads.size() == 1) {
                CheckLogic.Note n = CheckLogic.grouped(stories, threads);
                String route = stories.size() == 1 && threads.isEmpty() ? storyRoute.values().iterator().next()
                    : stories.isEmpty() ? "#/library/watched" : "#/library";
                Notification.InboxStyle box = new Notification.InboxStyle();
                for (String l : n.lines) box.addLine(l);
                nm.notify(GROUP_NOTE_ID, builder(ctx).setContentTitle(n.title).setContentText(n.text).setStyle(box)
                    .setContentIntent(open(ctx, route, GROUP_NOTE_ID)).build());
                return;
            }
            for (Map.Entry<String, Integer> e : stories.entrySet()) {
                int id = 7100 + (e.getKey().hashCode() & 0xfff);
                nm.notify(id, builder(ctx).setContentTitle(e.getKey()).setContentText(CheckLogic.chapters(e.getValue()))
                    .setContentIntent(open(ctx, storyRoute.get(e.getKey()), id)).build());
            }
            for (int i = 0; i < threads.size(); i++) {
                int id = 7100 + (threadIds.get(i).hashCode() & 0xfff) + 0x1000;
                nm.notify(id, builder(ctx).setContentTitle(threads.get(i)).setContentText("New posts in a watched thread")
                    .setContentIntent(open(ctx, "#/threads/" + threadIds.get(i) + "/latest", id)).build());
            }
        } catch (SecurityException e) {
            // Notifications turned off for the app: the news still shows in the app.
        }
    }
}
