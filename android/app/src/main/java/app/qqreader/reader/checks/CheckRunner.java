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
 * One background check (step 3.5): each Library story with alerts (or saving by itself) on gets its
 * chapter feed read (one request each, at least 2 seconds apart, at most 40
 * stories), then the watched-threads page if chosen (one request). What's new
 * is kept in files/checks/state.json for the app, and shown as notifications
 * (step 3.6). Runs from CheckJobService (scheduled) or "Check now" in Settings.
 */
public final class CheckRunner {
    static final String QQ = "https://forum.questionablequesting.com";
    static final int MAX_STORIES = 40;
    /** Authors looked at in one check (the ones not looked at longest first), and the pause between: QQ limits how often it searches. */
    static final int MAX_AUTHORS = 8;
    private static final long AUTHOR_GAP_MS = 12_000;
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

    /** Guards every read-change-write of state.json (the check here, "seen" from the app). */
    static final Object STATE_LOCK = new Object();

    /** Runs one check. Returns the state afterwards (also saved). Only one check at a time; never throws. */
    public static JSONObject run(Context ctx, Stop stop) {
        synchronized (RUN_LOCK) {
            try {
                return runChecked(ctx, stop);
            } catch (RuntimeException e) {
                // e.g. Android's web part updating (no cookies for a moment): try again next time.
                JSONObject s = new JSONObject();
                try {
                    synchronized (STATE_LOCK) {
                        File f = new File(dir(ctx), "state.json");
                        s = readJson(f);
                        s.put("problem", "Check failed; will try again");
                        writeFile(f, s.toString());
                    }
                } catch (JSONException | IOException | RuntimeException ignored) {
                    // nothing more to do
                }
                return s;
            }
        }
    }

    private static JSONObject runChecked(Context ctx, Stop stop) {
        File dir = dir(ctx);
        JSONObject config = readJson(new File(dir, "config.json"));
        JSONObject before;
        synchronized (STATE_LOCK) {
            before = readJson(new File(dir, "state.json"));
        }
        long now = System.currentTimeMillis() / 1000;
        String problem = "";
        String ua = config.optString("ua", "Mozilla/5.0 (Linux; Android) QQReader");

        // 1. Stories: fetch first (no lock held), remember what was found per story.
        Map<String, Long> foundNewest = new HashMap<>(); // key → newest chapter time seen now
        Map<String, Integer> foundCount = new HashMap<>(); // key → new chapters found now
        Map<String, String> foundLatest = new HashMap<>();
        Map<String, String> titles = new HashMap<>();
        Map<String, String> ids = new HashMap<>();
        Map<String, Boolean> alertsOn = new HashMap<>();
        List<String> keys = new ArrayList<>();
        JSONObject oldStories = before.optJSONObject("stories");
        if (oldStories == null) oldStories = new JSONObject();
        JSONArray list = config.optJSONArray("stories");
        int asked = 0;
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject s = list.optJSONObject(i);
            if (s == null) continue;
            String key = s.optString("key", "");
            String id = s.optString("id", "");
            if (!key.matches("\\d{1,12}") || !id.matches("[A-Za-z0-9_%-]*\\.?\\d{1,12}") || ids.containsKey(key)) continue;
            keys.add(key);
            ids.put(key, id);
            titles.put(key, s.optString("title", ""));
            alertsOn.put(key, s.optBoolean("alerts", true));
            if (!(s.optBoolean("alerts", true) || s.optBoolean("save", false)) || asked >= MAX_STORIES || !problem.isEmpty() || stop.stopped()) continue;
            asked++;
            String body;
            try {
                body = fetch(QQ + "/threads/" + id + "/threadmarks.rss?threadmark_category=1", ua);
            } catch (IOException e) {
                problem = "No connection";
                continue; // the rest keep their old state (see below)
            }
            if (body == null || !CheckLogic.isFeed(body)) continue; // gone, members only, or QQ busy: next time
            List<CheckLogic.Chapter> feed = CheckLogic.parseFeed(body);
            long newest = CheckLogic.newest(feed);
            JSONObject old = oldStories.optJSONObject(key);
            long known = old == null ? 0 : old.optLong("newest", 0);
            foundNewest.put(key, Math.max(known, newest));
            if (known == 0) continue; // first look: nothing counts as new
            List<CheckLogic.Chapter> fresh = CheckLogic.newSince(feed, known);
            if (fresh.isEmpty()) continue;
            foundCount.put(key, fresh.size());
            foundLatest.put(key, fresh.get(0).title);
        }

        // 2. Watched threads (one page).
        List<CheckLogic.Watched> watchedRows = null;
        if (config.optBoolean("watched", true) && !stop.stopped() && problem.isEmpty()) {
            try {
                String page = fetch(QQ + "/watched/threads/?unread=0", ua);
                if (page != null && CheckLogic.isLoginPage(page)) problem = "Logged out of QQ";
                else if (page != null) watchedRows = CheckLogic.parseWatched(page);
            } catch (IOException e) {
                problem = "No connection";
            }
        }

        // 2b. Followed authors: the list of what each one started.
        Map<String, List<CheckLogic.Started>> started = new LinkedHashMap<>();
        List<String> answered = new ArrayList<>();
        Map<String, String> authorNames = new LinkedHashMap<>();
        JSONArray authors = config.optJSONArray("authors");
        for (int i = 0; authors != null && i < authors.length(); i++) {
            JSONObject a = authors.optJSONObject(i);
            String key = a == null ? "" : a.optString("key", "");
            if (key.matches("\\d{1,12}")) authorNames.put(key, a.optString("name", ""));
        }
        JSONObject oldAuthors = before.optJSONObject("authors");
        List<String> turn = new ArrayList<>(authorNames.keySet());
        Map<String, Long> looked = new HashMap<>();
        for (String key : turn) {
            JSONObject st = oldAuthors == null ? null : oldAuthors.optJSONObject(key);
            looked.put(key, st == null ? 0 : st.optLong("checked", 0));
        }
        turn.sort((a, b) -> Long.compare(looked.get(a), looked.get(b)));
        for (int i = 0; i < turn.size() && i < MAX_AUTHORS && problem.isEmpty() && !stop.stopped(); i++) {
            try {
                if (i > 0) Thread.sleep(AUTHOR_GAP_MS);
                String page = fetch(QQ + "/search/member?user_id=" + turn.get(i) + "&content=thread", ua);
                if (page != null && CheckLogic.isLoginPage(page)) problem = "Logged out of QQ";
                else {
                    // Any answer counts as a turn, so members QQ won't list don't keep the others waiting.
                    answered.add(turn.get(i));
                    if (CheckLogic.isResults(page)) started.put(turn.get(i), CheckLogic.parseStarted(page));
                    else if (CheckLogic.isNoResults(page)) started.put(turn.get(i), new ArrayList<>()); // nothing started yet
                }
            } catch (IOException e) {
                problem = "No connection";
            } catch (InterruptedException e) {
                break;
            }
        }

        // 3. Merge into the file as it is now (the app may have reset counts meanwhile).
        Map<String, Integer> storyNews = new LinkedHashMap<>();
        List<String> threadNews = new ArrayList<>();
        List<String> threadIds = new ArrayList<>();
        List<String> authorNews = new ArrayList<>();
        List<Long> authorThreads = new ArrayList<>();
        JSONObject state;
        synchronized (STATE_LOCK) {
            File f = new File(dir, "state.json");
            state = readJson(f);
            try {
                JSONObject cur = state.optJSONObject("stories");
                if (cur == null) cur = new JSONObject();
                JSONObject kept = new JSONObject(); // stories no longer in the Library are forgotten
                for (String key : keys) {
                    JSONObject st = cur.optJSONObject(key);
                    if (st == null) st = new JSONObject();
                    if (foundNewest.containsKey(key)) {
                        st.put("newest", Math.max(st.optLong("newest", 0), foundNewest.get(key)));
                        st.put("checked", now);
                    }
                    Integer n = foundCount.get(key);
                    if (n != null) {
                        st.put("fresh", CheckLogic.addFresh(st.optInt("fresh", 0), n));
                        st.put("latest", foundLatest.get(key));
                        if (Boolean.TRUE.equals(alertsOn.get(key))) storyNews.put(key, st.getInt("fresh"));
                    }
                    kept.put(key, st);
                }
                state.put("stories", kept);

                JSONObject curAuthors = state.optJSONObject("authors");
                JSONObject keptAuthors = new JSONObject(); // authors no longer followed are forgotten
                for (Map.Entry<String, String> a : authorNames.entrySet()) {
                    JSONObject st = curAuthors == null ? null : curAuthors.optJSONObject(a.getKey());
                    if (st == null) st = new JSONObject();
                    if (answered.contains(a.getKey())) st.put("checked", now);
                    List<CheckLogic.Started> all = started.get(a.getKey());
                    if (all != null) {
                        boolean first = !st.has("newest"); // first look: nothing counts as new
                        long known = st.optLong("newest", 0);
                        List<CheckLogic.Started> fresh = CheckLogic.startedSince(all, known);
                        st.put("newest", fresh.isEmpty() ? known : fresh.get(0).key);
                        if (!first && !fresh.isEmpty()) {
                            st.put("fresh", CheckLogic.addFresh(st.optInt("fresh", 0), fresh.size()));
                            st.put("latest", fresh.get(0).title);
                            for (CheckLogic.Started s : fresh) {
                                authorNews.add((a.getValue().isEmpty() ? "An author" : a.getValue()) + " · " + s.title);
                                authorThreads.add(s.key);
                            }
                        }
                    }
                    keptAuthors.put(a.getKey(), st);
                }
                state.put("authors", keptAuthors);

                if (watchedRows != null) {
                    JSONObject w = state.optJSONObject("watched");
                    if (w == null) w = new JSONObject();
                    long baseline = w.optLong("baseline", 0);
                    if (baseline == 0) baseline = now; // first look: only posts after now count
                    JSONObject alertedJson = w.optJSONObject("alerted");
                    Map<String, Long> alerted = new HashMap<>();
                    for (Iterator<String> it = alertedJson == null ? null : alertedJson.keys(); it != null && it.hasNext();) {
                        String k = it.next();
                        alerted.put(k, alertedJson.optLong(k));
                    }
                    for (CheckLogic.Watched row : CheckLogic.watchedNews(watchedRows, alerted, baseline)) {
                        alerted.put(row.key, row.latest);
                        threadNews.add(row.title);
                        threadIds.add(row.id);
                    }
                    baseline = CheckLogic.pruneAlerted(alerted, baseline, now);
                    JSONObject out = new JSONObject();
                    for (Map.Entry<String, Long> e : alerted.entrySet()) out.put(e.getKey(), e.getValue());
                    w.put("alerted", out);
                    w.put("baseline", baseline);
                    state.put("watched", w);
                }
                state.put("lastRun", now);
                state.put("problem", problem);
                writeFile(f, state.toString());
            } catch (JSONException | IOException e) {
                try {
                    state.put("problem", "Couldn't save the check");
                } catch (JSONException ignored) {
                    // nothing more to do
                }
            }
        }
        notifyNews(ctx, config.optBoolean("group", true), storyNews, titles, ids, threadNews, threadIds, authorNews, authorThreads);
        return state;
    }

    /** A QQ page or feed as text, or null if QQ said no (not 2xx). IOException = no connection. */
    static String fetch(String address, String ua) throws IOException {
        URL url = new URL(address);
        for (int hop = 0; hop < 5; hop++) {
            if (!"https".equals(url.getProtocol()) || !CheckLogic.isQQHost(url.getHost())) return null;
            try {
                Thread.sleep(EXTRA_GAP_MS); // first the extra pause, then the shared gate counts the request
                SaveQueue.waitTurn();
            } catch (InterruptedException e) {
                throw new IOException("Interrupted");
            }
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
        i.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra(ChecksPlugin.ROUTE_EXTRA, route);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Builder builder(Context ctx) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
        return b.setSmallIcon(android.R.drawable.stat_notify_chat).setAutoCancel(true).setOnlyAlertOnce(true);
    }

    static void notifyNews(Context ctx, boolean group, Map<String, Integer> storiesByKey, Map<String, String> titles, Map<String, String> ids,
            List<String> threads, List<String> threadIds, List<String> authorNews, List<Long> authorThreads) {
        if (storiesByKey.isEmpty() && threads.isEmpty() && authorNews.isEmpty()) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            ensureChannel(ctx);
            Map<String, Integer> named = CheckLogic.namedStories(storiesByKey, titles);
            if (group || storiesByKey.size() + threads.size() + authorNews.size() == 1) {
                CheckLogic.Note n = CheckLogic.grouped(named, threads, authorNews);
                String route;
                if (!authorNews.isEmpty()) {
                    boolean only = storiesByKey.isEmpty() && threads.isEmpty();
                    route = !only ? "#/library" : authorNews.size() == 1 ? "#/threads/" + authorThreads.get(0) : "#/authors";
                } else if (storiesByKey.size() == 1 && threads.isEmpty()) route = "#/threads/" + ids.get(storiesByKey.keySet().iterator().next()) + "/chapters";
                else if (storiesByKey.isEmpty() && threads.size() == 1) route = "#/threads/" + threadIds.get(0) + "/latest";
                else route = storiesByKey.isEmpty() ? "#/library/watched" : "#/library";
                Notification.InboxStyle box = new Notification.InboxStyle();
                for (String l : n.lines) box.addLine(l);
                nm.notify(GROUP_NOTE_ID, builder(ctx).setContentTitle(n.title).setContentText(n.text).setStyle(box)
                    .setContentIntent(open(ctx, route, GROUP_NOTE_ID)).build());
                return;
            }
            Iterator<String> names = named.keySet().iterator();
            for (Map.Entry<String, Integer> e : storiesByKey.entrySet()) {
                String key = e.getKey();
                int id = 7100 + (int) (Long.parseLong(key) % 4000);
                nm.notify(id, builder(ctx).setContentTitle(names.next()).setContentText(CheckLogic.chapters(e.getValue()))
                    .setContentIntent(open(ctx, "#/threads/" + ids.get(key) + "/chapters", id)).build());
            }
            for (int i = 0; i < threads.size(); i++) {
                String id0 = threadIds.get(i);
                int id = 11200 + (int) (Long.parseLong(id0.substring(id0.lastIndexOf('.') + 1)) % 4000);
                nm.notify(id, builder(ctx).setContentTitle(threads.get(i)).setContentText("New posts in a watched thread")
                    .setContentIntent(open(ctx, "#/threads/" + id0 + "/latest", id)).build());
            }
            for (int i = 0; i < authorNews.size(); i++) {
                int id = 15300 + (int) (authorThreads.get(i) % 4000);
                nm.notify(id, builder(ctx).setContentTitle("New from an author you follow").setContentText(authorNews.get(i))
                    .setContentIntent(open(ctx, "#/threads/" + authorThreads.get(i), id)).build());
            }
        } catch (RuntimeException e) {
            // Notifications turned off for the app, or Android refused: the news still shows in the app.
        }
    }
}
