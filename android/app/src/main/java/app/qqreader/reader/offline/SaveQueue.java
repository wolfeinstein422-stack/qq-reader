package app.qqreader.reader.offline;

import android.os.SystemClock;
import java.util.ArrayList;
import java.util.List;

/**
 * Saving jobs waiting or running (shared by the plugin and the background
 * service), and the shared one-request-a-second gate for QQ.
 */
public final class SaveQueue {
    static final SaveQueue I = new SaveQueue();

    /** At least this long between the starts of two requests (app and saver together). */
    static final long GAP_MS = 1000;

    static final class Item {
        String url;
        String file;
        boolean overwrite;
    }

    static final class Job {
        String id;
        String title;
        String kind;
        /** Practice build (crash check only): pages are made up here instead of asking QQ. */
        boolean practice;
        List<Item> items = new ArrayList<>();
        /** running, paused, cancelled, stopped, done */
        volatile String state = "running";
        volatile int done;
        volatile long bytes;
        final List<String> written = new ArrayList<>();
        final List<String> failed = new ArrayList<>();
    }

    interface Listener {
        void onProgress(Job job);
        void onFinished(Job job);
    }

    private final List<Job> jobs = new ArrayList<>();
    /** How recent jobs ended (paused, cancelled, stopped, done), for an app that was closed meanwhile. */
    final java.util.Map<String, String> ended = new java.util.LinkedHashMap<String, String>() {
        @Override
        protected boolean removeEldestEntry(java.util.Map.Entry<String, String> e) {
            return size() > 50;
        }
    };
    volatile Listener listener;

    synchronized Job find(String id) {
        for (Job j : jobs) if (j.id.equals(id)) return j;
        return null;
    }

    /** The background worker is running or about to start (guarded by this queue's lock). */
    boolean workerAlive;

    /**
     * Adds a job; if it's already there and paused, un-pauses it; if it ended
     * (cancelled, stopped), replaces it. Returns true if the background service
     * must be started (no worker running or lingering).
     */
    synchronized boolean add(Job job) {
        ended.remove(job.id);
        Job old = find(job.id);
        if (old != null && ("paused".equals(old.state) || "running".equals(old.state))) {
            old.state = "running";
        } else {
            if (old != null) jobs.remove(old);
            jobs.add(job);
        }
        notifyAll(); // wakes a worker waiting for more work
        boolean start = !workerAlive;
        workerAlive = true;
        return start;
    }

    /**
     * The worker's next job; if there is none, waits up to `lingerMs` for one
     * (saving often has a follow-up job, e.g. pictures). If still none, marks
     * the worker as gone (atomically with add()) and returns null.
     */
    synchronized Job nextOrQuit(long lingerMs) throws InterruptedException {
        long end = SystemClock.elapsedRealtime() + lingerMs;
        while (true) {
            Job j = next();
            if (j != null) return j;
            long left = end - SystemClock.elapsedRealtime();
            if (left <= 0) {
                workerAlive = false;
                return null;
            }
            wait(left);
        }
    }

    synchronized void workerGone() {
        workerAlive = false;
    }

    synchronized Job next() {
        for (Job j : jobs) if ("running".equals(j.state)) return j;
        return null;
    }

    synchronized void remove(Job job) {
        jobs.remove(job);
        ended.put(job.id, job.state);
    }

    /** Cancel: a running job stops after its current item; a waiting or paused one is dropped. */
    synchronized void cancel(String id) {
        Job j = find(id);
        if (j == null) return;
        if ("running".equals(j.state)) j.state = "cancelled";
        else {
            j.state = "cancelled";
            remove(j);
        }
    }

    synchronized List<Job> all() {
        return new ArrayList<>(jobs);
    }

    synchronized void setState(String id, String state) {
        Job j = find(id);
        if (j != null && "running".equals(j.state)) j.state = state;
    }

    /** Pauses every running job (from the notification's Pause button). */
    synchronized void pauseAll() {
        for (Job j : jobs) if ("running".equals(j.state)) j.state = "paused";
    }

    // ---------- Shared gate ----------

    private final Object gateLock = new Object();
    private long last = -GAP_MS;

    /** For other background work (checks, step 3.5): waits its turn at the same gate. */
    public static void waitTurn() throws InterruptedException {
        I.gate();
    }

    /** Waits until the last request started at least a second ago, then counts a new one. */
    void gate() throws InterruptedException {
        synchronized (gateLock) {
            long wait = last + GAP_MS - SystemClock.elapsedRealtime();
            if (wait > 0) Thread.sleep(wait);
            last = SystemClock.elapsedRealtime();
        }
    }
}
