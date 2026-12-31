package app.qqreader.reader.checks;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.Test;

/** Background checks (step 3.5): reading QQ's feed and watched page, deciding what's new. */
public class CheckLogicTest {

    private static String repoFile(String rel) throws IOException {
        // Tests run from android/app.
        for (String up : new String[] { "../../", "../", "" }) {
            Path p = Paths.get(up + rel);
            if (Files.exists(p)) return new String(Files.readAllBytes(p), StandardCharsets.UTF_8);
        }
        throw new IOException("missing " + rel);
    }

    // Made-up feed in the standard RSS 2.0 layout QQ's threadmarks feed uses (threadmarks.rss).
    private static final String FEED = "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<rss version=\"2.0\"><channel><title>Reaching for home</title>"
        + "<item><title><![CDATA[Chapter 22 — Home & away]]></title><pubDate>Sun, 29 Nov 2026 09:01:30 +0000</pubDate><link>https://forum.questionablequesting.com/threads/x.41752/post-2</link></item>"
        + "<item><title>Chapter 21 &#8212; The &quot;Return&quot;</title><pubDate>Thu, 26 Nov 2026 10:00:00 +0000</pubDate></item>"
        + "<item><title>Chapter 20</title><pubDate>not a date</pubDate></item>"
        + "</channel></rss>";

    @Test
    public void feedChaptersTitlesAndDates() {
        assertTrue(CheckLogic.isFeed(FEED));
        List<CheckLogic.Chapter> f = CheckLogic.parseFeed(FEED);
        assertEquals(3, f.size());
        assertEquals("Chapter 22 — Home & away", f.get(0).title);
        assertEquals("Chapter 21 — The \"Return\"", f.get(1).title);
        assertEquals(1795942890L, f.get(0).pub);
        assertEquals(0L, f.get(2).pub);
        assertEquals(1795942890L, CheckLogic.newest(f));
    }

    @Test
    public void newSinceKeepsOnlyNewerNewestFirst() {
        List<CheckLogic.Chapter> f = CheckLogic.parseFeed(FEED);
        assertEquals(0, CheckLogic.newSince(f, 1795942890L).size());
        List<CheckLogic.Chapter> n = CheckLogic.newSince(f, 1795942890L - 86400 * 4);
        assertEquals(2, n.size());
        assertEquals("Chapter 22 — Home & away", n.get(0).title);
    }

    @Test
    public void notAFeedOrEmpty() {
        assertFalse(CheckLogic.isFeed("<html id=\"XF\" data-template=\"login\"></html>"));
        assertFalse(CheckLogic.isFeed(null));
        assertEquals(0, CheckLogic.parseFeed(null).size());
        assertEquals(0, CheckLogic.parseFeed("<rss><channel></channel></rss>").size());
    }

    @Test
    public void watchedPageRows() throws IOException {
        String html = repoFile("tests/fixtures/qq-madeup/watched-threads.html");
        List<CheckLogic.Watched> rows = CheckLogic.parseWatched(html);
        assertTrue(rows.size() > 10);
        int unread = 0;
        for (CheckLogic.Watched w : rows) {
            if (w.unread) unread++;
            assertTrue(w.id, w.id.endsWith("." + w.key));
            assertFalse(w.title.isEmpty());
        }
        assertEquals(3, unread);
        CheckLogic.Watched story = null;
        for (CheckLogic.Watched w : rows) if (w.key.equals("41752")) story = w;
        assertEquals("Reaching for home (Exalted SI/Halo)", story.title);
        assertTrue(story.unread);
        assertTrue(story.latest > 1_700_000_000L);
        assertFalse(CheckLogic.isLoginPage(html));
    }

    @Test
    public void watchedPageFromRealForumLayout() throws IOException {
        // The real (logged-out) forum page has the same rows; none are unread.
        List<CheckLogic.Watched> rows = CheckLogic.parseWatched(repoFile("tests/fixtures/qq/forum-creative-writing.html"));
        assertTrue(rows.size() > 10);
        for (CheckLogic.Watched w : rows) assertFalse(w.unread);
    }

    @Test
    public void watchedNewsOnlyAfterLastAlertOrFirstCheck() {
        List<CheckLogic.Watched> rows = List.of(
            new CheckLogic.Watched("1", "a.1", "A", true, 1000),
            new CheckLogic.Watched("2", "b.2", "B", true, 2000),
            new CheckLogic.Watched("3", "c.3", "C", false, 3000),
            new CheckLogic.Watched("4", "d.4", "D", true, 0));
        Map<String, Long> alerted = new HashMap<>();
        alerted.put("2", 2000L);
        List<CheckLogic.Watched> n = CheckLogic.watchedNews(rows, alerted, 500);
        assertEquals(1, n.size());
        assertEquals("1", n.get(0).key);
        assertEquals(0, CheckLogic.watchedNews(rows, alerted, 1500).size());
    }

    @Test
    public void groupedNoteWords() {
        Map<String, Integer> s = new LinkedHashMap<>();
        s.put("Story A", 2);
        assertEquals("New chapters", CheckLogic.grouped(s, List.of()).title);
        assertEquals("Story A · 2 new chapters", CheckLogic.grouped(s, List.of()).text);
        s.put("Story B", 1);
        CheckLogic.Note n = CheckLogic.grouped(s, List.of("Thread C"));
        assertEquals("3 updates on QQ", n.title);
        assertEquals("Story A · 2 new chapters and 2 more", n.text);
        assertEquals("Story B · 1 new chapter", n.lines.get(1));
        assertEquals("Thread C · new posts", n.lines.get(2));
        assertEquals("2 watched threads have new posts", CheckLogic.grouped(new LinkedHashMap<>(), List.of("x", "y")).title);
    }

    @Test
    public void cleanLimitsAndDecodes() {
        assertEquals("a < b & c", CheckLogic.clean("a &lt; b &amp; c"));
        assertEquals("x y", CheckLogic.clean("<b>x</b>\n  y"));
        assertEquals(300, CheckLogic.clean(new String(new char[1000]).replace('\0', 'z')).length());
        assertEquals("&#99999999;", CheckLogic.clean("&#99999999;")); // too long a number: left as is
    }

    // ---------- Reviewer fixes (v0.7) ----------

    @Test
    public void oldAlertMarksDroppedRaiseTheBaselineSoNoRepeat() {
        long now = 100L * 86400;
        Map<String, Long> alerted = new HashMap<>();
        alerted.put("1", now - 70L * 86400); // alerted post is 70 days old
        long baseline = CheckLogic.pruneAlerted(alerted, now - 80L * 86400, now);
        assertTrue(alerted.isEmpty());
        assertEquals(now - 60L * 86400, baseline);
        List<CheckLogic.Watched> rows = List.of(new CheckLogic.Watched("1", "a.1", "A", true, now - 70L * 86400));
        assertEquals(0, CheckLogic.watchedNews(rows, alerted, baseline).size());
    }

    @Test
    public void onlyQQHostsCount() {
        assertTrue(CheckLogic.isQQHost("forum.questionablequesting.com"));
        assertTrue(CheckLogic.isQQHost("questionablequesting.com"));
        assertFalse(CheckLogic.isQQHost("evilquestionablequesting.com"));
        assertFalse(CheckLogic.isQQHost("questionablequesting.com.evil.net"));
        assertFalse(CheckLogic.isQQHost(null));
    }

    @Test
    public void storiesWithTheSameTitleStaySeparateInAlerts() {
        Map<String, Integer> s = new LinkedHashMap<>();
        Map<String, String> titles = new HashMap<>();
        titles.put("1", "");
        titles.put("2", "");
        titles.put("3", "Same");
        titles.put("4", "Same");
        s.put("1", 1);
        s.put("2", 2);
        s.put("3", 1);
        s.put("4", 3);
        Map<String, Integer> named = CheckLogic.namedStories(s, titles);
        assertEquals(4, named.size());
        assertEquals(List.of("A story", "A story (2)", "Same", "Same (4)"), new java.util.ArrayList<>(named.keySet()));
    }

    @Test
    public void foundChaptersAddToWhatTheOwnerHasNotSeen() {
        // A check that found 2 new chapters, after the owner reset the count to 0 while it ran: 2, not old + 2.
        assertEquals(2, CheckLogic.addFresh(0, 2));
        assertEquals(5, CheckLogic.addFresh(3, 2));
        assertEquals(3, CheckLogic.addFresh(3, 0));
        assertEquals(0, CheckLogic.addFresh(-4, 0));
    }

    @Test
    public void hugeTimeNumbersDontBreakTheWatchedPage() {
        String row = "<div class=\"structItem structItem--thread is-unread\"><div class=\"structItem-title\"><a href=\"/threads/x.5/\">X</a></div>"
            + "<div class=\"structItem-cell structItem-cell--latest\"><time data-time=\"99999999999999999999999\"></time></div></div>";
        List<CheckLogic.Watched> rows = CheckLogic.parseWatched(row);
        assertEquals(1, rows.size());
        assertEquals(0L, rows.get(0).latest);
    }

    @Test
    public void aMemberWhoStartedNothingYet() {
        assertTrue(CheckLogic.isNoResults("<html id=\"XF\" data-template=\"message_page\"><div class=\"blockMessage\">\n No results found.</div>"));
        // Asked too soon, or someone else's words on a real list: not "nothing yet".
        assertFalse(CheckLogic.isNoResults("<html data-template=\"message_page\"><div class=\"blockMessage\">You must wait at least 10 seconds.</div>"));
        assertFalse(CheckLogic.isNoResults("<html data-template=\"search_results\"><h3>No results found</h3>"));
        assertFalse(CheckLogic.isNoResults(null));
    }

    @Test
    public void whatAMemberStarted() throws IOException {
        String page = repoFile("tests/fixtures/qq-madeup/search-results.html");
        assertTrue(CheckLogic.isResults(page));
        assertFalse(CheckLogic.isResults("<html data-template=\"login\">"));
        assertFalse(CheckLogic.isResults(null));
        List<CheckLogic.Started> all = CheckLogic.parseStarted(page);
        assertEquals(1, all.size()); // the reply and the bad link aren't started threads
        assertEquals(12345L, all.get(0).key);
        assertEquals("The Long Road Quest", all.get(0).title);
        assertEquals(0, CheckLogic.startedSince(all, 12345L).size());
        assertEquals(1, CheckLogic.startedSince(all, 12344L).size());
        assertEquals(0, CheckLogic.parseStarted(null).size());
    }

    @Test
    public void authorNewsInOneNotification() {
        java.util.List<String> none = new java.util.ArrayList<>();
        CheckLogic.Note one = CheckLogic.grouped(new LinkedHashMap<>(), none, java.util.Arrays.asList("WriterTwo · A New Tale"));
        assertEquals("New from an author you follow", one.title);
        assertEquals("WriterTwo · A New Tale", one.text);
        Map<String, Integer> stories = new LinkedHashMap<>();
        stories.put("Story", 2);
        CheckLogic.Note mixed = CheckLogic.grouped(stories, none, java.util.Arrays.asList("A · B", "A · C"));
        assertEquals("3 updates on QQ", mixed.title);
        assertEquals("Story · 2 new chapters and 2 more", mixed.text);
    }
}
