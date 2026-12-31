package app.qqreader.reader.checks;

import java.text.ParsePosition;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Background checks (step 3.5), the parts that need no phone: reading QQ's
 * chapter feed (threadmarks.rss) and watched-threads page, and deciding what
 * is new. Plain Java so it can be tested on a computer (CheckLogicTest).
 */
public final class CheckLogic {
    private CheckLogic() {}

    /** One chapter from a story's feed. */
    public static final class Chapter {
        public final String title;
        public final long pub; // seconds since 1970, 0 if unknown

        Chapter(String title, long pub) {
            this.title = title;
            this.pub = pub;
        }
    }

    /** One row of the watched-threads page. */
    public static final class Watched {
        public final String key; // thread number
        public final String id; // "slug.123"
        public final String title;
        public final boolean unread;
        public final long latest; // seconds of the newest post, 0 if unknown

        Watched(String key, String id, String title, boolean unread, long latest) {
            this.key = key;
            this.id = id;
            this.title = title;
            this.unread = unread;
            this.latest = latest;
        }
    }

    private static final Pattern ITEM = Pattern.compile("<item\\b[^>]*>(.*?)</item>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);
    private static final Pattern TITLE = Pattern.compile("<title\\b[^>]*>(.*?)</title>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);
    private static final Pattern PUB = Pattern.compile("<pubDate\\b[^>]*>(.*?)</pubDate>", Pattern.DOTALL | Pattern.CASE_INSENSITIVE);
    private static final Pattern CDATA = Pattern.compile("^\\s*<!\\[CDATA\\[(.*?)]]>\\s*$", Pattern.DOTALL);

    /** Chapters in a feed, as listed (QQ lists the newest first, but order isn't relied on). */
    public static List<Chapter> parseFeed(String xml) {
        List<Chapter> out = new ArrayList<>();
        if (xml == null) return out;
        Matcher m = ITEM.matcher(xml);
        while (m.find() && out.size() < 500) {
            String body = m.group(1);
            Matcher t = TITLE.matcher(body);
            Matcher p = PUB.matcher(body);
            String title = t.find() ? clean(t.group(1)) : "";
            long pub = p.find() ? rfc822(clean(p.group(1))) : 0;
            out.add(new Chapter(title, pub));
        }
        return out;
    }

    /** True if the text is an RSS feed at all (QQ sends an HTML page when logged out or the story is gone). */
    public static boolean isFeed(String xml) {
        return xml != null && Pattern.compile("<(rss|channel)\\b", Pattern.CASE_INSENSITIVE).matcher(xml).find();
    }

    static long rfc822(String s) {
        String[] forms = { "EEE, dd MMM yyyy HH:mm:ss Z", "EEE, d MMM yyyy HH:mm:ss Z", "dd MMM yyyy HH:mm:ss Z", "EEE, dd MMM yyyy HH:mm:ss zzz" };
        for (String f : forms) {
            SimpleDateFormat d = new SimpleDateFormat(f, Locale.ENGLISH);
            d.setLenient(false);
            Date when = d.parse(s.trim(), new ParsePosition(0));
            if (when != null) return when.getTime() / 1000;
        }
        return 0;
    }

    /** Text inside a feed or page tag: CDATA opened, tags removed, the usual entities decoded, spaces tidied. */
    static String clean(String raw) {
        Matcher c = CDATA.matcher(raw);
        String s = c.matches() ? c.group(1) : raw;
        s = s.replaceAll("<[^>]*>", " ");
        s = s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#039;", "'").replace("&#39;", "'").replace("&apos;", "'");
        Matcher n = Pattern.compile("&#(\\d{1,6});").matcher(s);
        StringBuffer sb = new StringBuffer();
        while (n.find()) {
            int cp = Integer.parseInt(n.group(1));
            n.appendReplacement(sb, Matcher.quoteReplacement(Character.isValidCodePoint(cp) ? new String(Character.toChars(cp)) : ""));
        }
        n.appendTail(sb);
        s = sb.toString().replace("&amp;", "&");
        s = s.replaceAll("\\s+", " ").trim();
        return s.length() > 300 ? s.substring(0, 300) : s;
    }

    /** Chapters newer than `since` (seconds), newest first. */
    public static List<Chapter> newSince(List<Chapter> feed, long since) {
        List<Chapter> out = new ArrayList<>();
        for (Chapter c : feed) if (c.pub > since) out.add(c);
        out.sort((a, b) -> Long.compare(b.pub, a.pub));
        return out;
    }

    /** Newest chapter time in a feed, 0 if none. */
    public static long newest(List<Chapter> feed) {
        long n = 0;
        for (Chapter c : feed) n = Math.max(n, c.pub);
        return n;
    }

    private static final Pattern ROW = Pattern.compile("<div\\s+class=\"structItem structItem--thread([^\"]*)\"(.*?)(?=<div\\s+class=\"structItem structItem--thread|<div\\s+class=\"block-footer|$)", Pattern.DOTALL);
    private static final Pattern TITLE_LINK = Pattern.compile("<div class=\"structItem-title\"[^>]*>(.*?)</div>", Pattern.DOTALL);
    private static final Pattern THREAD_A = Pattern.compile("<a\\s+href=\"/threads/([A-Za-z0-9_%-]*\\.?(\\d+))/(?:unread)?\"[^>]*>(.*?)</a>", Pattern.DOTALL);
    private static final Pattern LATEST = Pattern.compile("structItem-cell--latest.*?data-time=\"(\\d+)\"", Pattern.DOTALL);

    /** Rows of QQ's watched-threads page (the same layout as a forum's thread list). */
    public static List<Watched> parseWatched(String html) {
        Map<String, Watched> out = new LinkedHashMap<>();
        if (html == null) return new ArrayList<>();
        Matcher m = ROW.matcher(html);
        while (m.find() && out.size() < 200) {
            String cls = m.group(1);
            String body = m.group(2);
            Matcher t = TITLE_LINK.matcher(body);
            if (!t.find()) continue;
            // The thread's own link is the last thread link in the title (labels and prefixes come first).
            Matcher a = THREAD_A.matcher(t.group(1));
            String id = null, key = null, title = null;
            while (a.find()) {
                id = a.group(1);
                key = a.group(2);
                title = clean(a.group(3));
            }
            if (id == null || out.containsKey(key)) continue;
            Matcher l = LATEST.matcher(body);
            long latest = 0;
            if (l.find() && l.group(1).length() <= 12) latest = Long.parseLong(l.group(1)); // longer: not a real time
            out.put(key, new Watched(key, id, title, (" " + cls + " ").contains(" is-unread "), latest));
        }
        return new ArrayList<>(out.values());
    }

    /** True if QQ answered with its log-in page instead (logged out). */
    public static boolean isLoginPage(String html) {
        return html != null && html.contains("data-template=\"login\"");
    }

    /** Watched threads with posts newer than the last alert for them (or than the first check). */
    public static List<Watched> watchedNews(List<Watched> rows, Map<String, Long> alerted, long baseline) {
        List<Watched> out = new ArrayList<>();
        for (Watched w : rows) {
            if (!w.unread || w.latest <= 0) continue;
            Long last = alerted.get(w.key);
            if (w.latest > (last != null ? last : baseline)) out.add(w);
        }
        return out;
    }

    /** Only QQ's own addresses (not "evilquestionablequesting.com"). */
    public static boolean isQQHost(String host) {
        return host != null && (host.equals("questionablequesting.com") || host.endsWith(".questionablequesting.com"));
    }

    /**
     * Drops alert marks older than 60 days (keeps the file small) and returns the new
     * baseline: nothing older than the dropped marks can alert again.
     */
    public static long pruneAlerted(Map<String, Long> alerted, long baseline, long now) {
        long cutoff = now - 60L * 86400;
        alerted.values().removeIf(t -> t == null || t < cutoff);
        return Math.max(baseline, cutoff);
    }

    /** New chapters the owner hasn't seen: what's already counted (maybe reset to 0 meanwhile) plus what this check found. */
    public static int addFresh(int current, int found) {
        return Math.max(0, current) + Math.max(0, found);
    }

    /** Story number → count, as display names (no title: "A story"; same names get the number added). */
    public static Map<String, Integer> namedStories(Map<String, Integer> byKey, Map<String, String> titles) {
        Map<String, Integer> out = new LinkedHashMap<>();
        for (Map.Entry<String, Integer> e : byKey.entrySet()) {
            String t = titles.get(e.getKey());
            String name = t == null || t.isEmpty() ? "A story" : t;
            if (out.containsKey(name)) name = name + " (" + e.getKey() + ")";
            out.put(name, e.getValue());
        }
        return out;
    }

    /** One notification's words. */
    public static final class Note {
        public final String title;
        public final String text;
        public final List<String> lines;

        Note(String title, String text, List<String> lines) {
            this.title = title;
            this.text = text;
            this.lines = lines;
        }
    }

    /** "2 new chapters" / "1 new chapter". */
    public static String chapters(int n) {
        return n + " new chapter" + (n == 1 ? "" : "s");
    }

    /** One thread or story a member started. */
    public static final class Started {
        public final long key; // thread number: QQ counts up, so a higher one is newer
        public final String title;

        Started(long key, String title) {
            this.key = key;
            this.title = title;
        }
    }

    private static final Pattern RESULT = Pattern.compile("<h3 class=\"contentRow-title\"[^>]*>(.*?)</h3>", Pattern.DOTALL);
    private static final Pattern LABEL = Pattern.compile("<span class=\"label[^\"]*\"[^>]*>.*?</span>", Pattern.DOTALL);

    /** True if QQ answered with a list of search results. */
    public static boolean isResults(String html) {
        return html != null && html.contains("data-template=\"search_results\"");
    }

    private static final Pattern NOTHING = Pattern.compile("class=\"blockMessage[^\"]*\"[^>]*>\\s*[^<]*(no results|nothing (was )?found|no matches)", Pattern.CASE_INSENSITIVE);

    /** True if QQ answered that there is nothing to list (a message, not a list). */
    public static boolean isNoResults(String html) {
        return html != null && !isResults(html) && NOTHING.matcher(html).find();
    }

    /** The threads in QQ's list of what a member started. */
    public static List<Started> parseStarted(String html) {
        List<Started> out = new ArrayList<>();
        if (html == null) return out;
        Matcher m = RESULT.matcher(html);
        while (m.find() && out.size() < 100) {
            Matcher a = THREAD_A.matcher(LABEL.matcher(m.group(1)).replaceAll(" "));
            if (a.find() && a.group(2).length() <= 12) out.add(new Started(Long.parseLong(a.group(2)), clean(a.group(3))));
        }
        return out;
    }

    /** What was started after thread number `known`, newest first. */
    public static List<Started> startedSince(List<Started> all, long known) {
        List<Started> out = new ArrayList<>();
        for (Started s : all) if (s.key > known) out.add(s);
        out.sort((a, b) -> Long.compare(b.key, a.key));
        return out;
    }

    /** All news in one notification (owner's "group alerts" choice). */
    public static Note grouped(Map<String, Integer> storyNews, List<String> threadNews) {
        return grouped(storyNews, threadNews, new ArrayList<>());
    }

    /** authorNews: "Name · title" of something a followed author started. */
    public static Note grouped(Map<String, Integer> storyNews, List<String> threadNews, List<String> authorNews) {
        List<String> lines = new ArrayList<>();
        for (Map.Entry<String, Integer> e : storyNews.entrySet()) lines.add(e.getKey() + " · " + chapters(e.getValue()));
        for (String t : threadNews) lines.add(t + " · new posts");
        lines.addAll(authorNews);
        int stories = storyNews.size(), threads = threadNews.size(), authors = authorNews.size();
        String title;
        if (Math.max(stories, Math.max(threads, authors)) < stories + threads + authors) title = (stories + threads + authors) + " updates on QQ";
        else if (authors > 0) title = authors == 1 ? "New from an author you follow" : authors + " new stories or threads by authors you follow";
        else if (stories > 0) title = stories == 1 ? "New chapters" : stories + " stories have new chapters";
        else title = threads == 1 ? "New posts" : threads + " watched threads have new posts";
        String text = lines.isEmpty() ? "" : lines.get(0) + (lines.size() > 1 ? " and " + (lines.size() - 1) + " more" : "");
        return new Note(title, text, lines);
    }
}
