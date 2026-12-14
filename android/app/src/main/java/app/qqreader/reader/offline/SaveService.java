package app.qqreader.reader.offline;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;
import java.util.Map;

/**
 * Saves pages and pictures for offline reading in the background, one at a
 * time and about one a second, with a notification showing progress. Stops
 * itself when there's nothing left to save, so there's no work (or battery
 * use) the rest of the time.
 */
public class SaveService extends Service {
    static final String ACTION_START = "app.qqreader.reader.offline.START";
    static final String ACTION_PAUSE = "app.qqreader.reader.offline.PAUSE";
    private static final String CHANNEL = "saving";
    private static final int NOTE_ID = 4101;
    private static final int DONE_NOTE_ID = 4102;
    private static final String QQ_HOST = "questionablequesting.com";
    private static final long MAX_PAGE_BYTES = 30L * 1024 * 1024;
    private static final long MAX_PICTURE_BYTES = 20L * 1024 * 1024;
    /** Tries per item when the connection drops, and waits between them. */
    private static final int NET_TRIES = 3;
    private static final long NET_WAIT_MS = 10_000;
    /** QQ says "too busy" (429/503): wait this long, a few times. */
    private static final int BUSY_TRIES = 3;
    private static final long BUSY_WAIT_MS = 30_000;

    private static volatile Thread worker;
    private volatile int lastStartId;
    private String userAgent = "";

    static File baseDir(Context c) {
        return new File(c.getFilesDir(), "offline");
    }

    static boolean isWorking() {
        Thread w = worker;
        return w != null && w.isAlive();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            userAgent = WebSettings.getDefaultUserAgent(this);
        } catch (RuntimeException e) {
            userAgent = "Mozilla/5.0 (Linux; Android) QQReader";
        }
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Saving stories", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Progress while stories are saved for offline reading");
        ch.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        lastStartId = startId;
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_PAUSE.equals(action)) {
            SaveQueue.I.pauseAll();
            if (!isWorking()) stopSelf();
            return START_NOT_STICKY;
        }
        SaveQueue.Job first = SaveQueue.I.next();
        try {
            ServiceCompat.startForeground(this, NOTE_ID, progressNote(first), Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0);
        } catch (RuntimeException e) {
            // Android refused (e.g. asked while the app was in the background): stop; the app carries on when opened.
            stopEverything();
            return START_NOT_STICKY;
        }
        synchronized (SaveService.class) {
            if (!isWorking()) {
                worker = new Thread(this::work, "qq-saver");
                worker.start();
            }
        }
        return START_NOT_STICKY;
    }

    /** Android 15 and newer limit how long saving may run in a day: stop at once (it must, within seconds). */
    @Override
    public void onTimeout(int startId, int fgsType) {
        stopEverything();
    }

    /** Marks every job stopped (the app carries on with them when opened) and ends the service now. */
    private void stopEverything() {
        for (SaveQueue.Job j : SaveQueue.I.all()) SaveQueue.I.setState(j.id, "stopped");
        Thread w = worker;
        if (w != null) w.interrupt();
        if (w == null || !w.isAlive()) SaveQueue.I.workerGone();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    /** How long the worker waits for a follow-up job (e.g. pictures after pages) before stopping. */
    private static final long LINGER_MS = 30_000;

    private void work() {
        SaveQueue.Job last = null;
        try {
            SaveQueue.Job job;
            long linger = LINGER_MS;
            while ((job = SaveQueue.I.nextOrQuit(linger)) != null) {
                run(job);
                last = job;
                // Finished: wait a little for a follow-up job (pictures). Paused or cancelled: stop soon.
                linger = "done".equals(job.state) ? LINGER_MS : 2_000;
                if ("done".equals(job.state)) showWaiting(job);
            }
        } catch (InterruptedException e) {
            SaveQueue.I.workerGone(); // stopped by Android (time limit): jobs were marked stopped
        } finally {
            boolean mine;
            synchronized (SaveService.class) {
                if (worker == Thread.currentThread()) worker = null;
                mine = worker == null; // false if a new worker was started for a new job meanwhile
            }
            if (mine) {
                NotificationManagerCompat.from(this).cancel(NOTE_ID);
                // One "Saved" note when everything is finished (not between a story's pages and its pictures).
                if (last != null && "done".equals(last.state)) showDone(last);
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                // Only if no newer start is on its way (that one runs the new job).
                stopSelfResult(lastStartId);
            }
        }
    }

    private void run(SaveQueue.Job job) {
        File base = baseDir(this);
        int i = job.done;
        while (true) {
            if (!"running".equals(job.state) || i >= job.items.size()) {
                synchronized (SaveQueue.I) {
                    if ("running".equals(job.state) && i < job.items.size()) continue;
                    if ("running".equals(job.state)) job.state = "done";
                    SaveQueue.I.remove(job);
                }
                break;
            }
            SaveQueue.Item it = job.items.get(i);
            File f = new File(base, it.file);
            if (it.overwrite || !f.isFile() || f.length() == 0) {
                String result = fetchWithTries(job, it, f);
                if ("stopped".equals(result)) {
                    SaveQueue.I.setState(job.id, "stopped");
                    continue;
                }
                if ("interrupted".equals(result)) continue; // paused or cancelled meanwhile: this item isn't done
                if ("ok".equals(result)) job.written.add(it.file);
                else job.failed.add(it.url);
            }
            i++;
            job.done = i;
            showProgress(job);
            SaveQueue.Listener l = SaveQueue.I.listener;
            if (l != null) l.onProgress(job);
        }
        SaveQueue.Listener l = SaveQueue.I.listener;
        if (l != null) l.onFinished(job);
    }

    /** "ok", "failed" (QQ said no / not a picture) or "stopped" (no connection). */
    private String fetchWithTries(SaveQueue.Job job, SaveQueue.Item it, File f) {
        int net = 0;
        int busy = 0;
        while ("running".equals(job.state)) {
            try {
                SaveQueue.I.gate();
                int code = download(it.url, f, "pictures".equals(job.kind), job);
                if (code >= 200 && code < 300) return "ok";
                if ((code == 429 || code == 503) && ++busy < BUSY_TRIES) {
                    Thread.sleep(BUSY_WAIT_MS);
                    continue;
                }
                return "failed";
            } catch (IOException e) {
                if (++net >= NET_TRIES) return "stopped";
                try {
                    Thread.sleep(NET_WAIT_MS);
                } catch (InterruptedException ie) {
                    return "stopped";
                }
            } catch (InterruptedException e) {
                return "stopped";
            }
        }
        return "interrupted";
    }

    /** Fetches one address into a file (written whole or not at all). Returns the HTTP status. */
    private int download(String address, File dest, boolean picture, SaveQueue.Job job) throws IOException {
        if (job.practice) return practicePage(address, dest, job);
        URL url = new URL(address);
        HttpURLConnection c = null;
        for (int hop = 0; hop < 6; hop++) {
            if (!"https".equals(url.getProtocol())) return 400;
            c = (HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20_000);
            c.setReadTimeout(30_000);
            c.setRequestProperty("User-Agent", userAgent);
            c.setRequestProperty("Accept", picture ? "image/*" : "text/html");
            boolean qq = isQQ(url);
            if (qq) {
                String cookies = CookieManager.getInstance().getCookie(url.toString());
                if (cookies != null) c.setRequestProperty("Cookie", cookies);
            }
            int code = c.getResponseCode();
            if (qq) keepCookies(url, c.getHeaderFields());
            if (code >= 300 && code < 400 && c.getHeaderField("Location") != null) {
                url = new URL(url, c.getHeaderField("Location"));
                c.disconnect();
                continue;
            }
            if (code < 200 || code >= 300) {
                c.disconnect();
                return code;
            }
            if (picture) {
                String type = c.getContentType();
                if (type == null || !type.toLowerCase(java.util.Locale.ROOT).startsWith("image/")) {
                    c.disconnect();
                    return 415;
                }
            }
            long max = picture ? MAX_PICTURE_BYTES : MAX_PAGE_BYTES;
            File parent = dest.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Can't make folder");
            File tmp = new File(dest.getPath() + ".part");
            long n = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16 * 1024];
                int r;
                while ((r = in.read(buf)) > 0) {
                    n += r;
                    if (n > max) {
                        out.close();
                        tmp.delete();
                        return 413;
                    }
                    out.write(buf, 0, r);
                }
            } catch (IOException e) {
                tmp.delete(); // connection dropped mid-way: no half file left behind
                throw e;
            } finally {
                c.disconnect();
            }
            if (!tmp.renameTo(dest)) {
                tmp.delete();
                throw new IOException("Can't save file");
            }
            job.bytes += n;
            return code;
        }
        return 310;
    }

    /** Practice build only (crash check): a made-up page after a few seconds, no internet used. */
    private static int practicePage(String address, File dest, SaveQueue.Job job) throws IOException {
        try {
            Thread.sleep(3000);
        } catch (InterruptedException e) {
            throw new IOException("Interrupted");
        }
        File parent = dest.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Can't make folder");
        byte[] body = ("<!DOCTYPE html><html><body><p>Practice page for " + address.replace("<", "") + "</p></body></html>").getBytes(java.nio.charset.StandardCharsets.UTF_8);
        try (OutputStream out = new FileOutputStream(dest)) {
            out.write(body);
        }
        job.bytes += body.length;
        return 200;
    }

    private static boolean isQQ(URL u) {
        String h = u.getHost();
        return h != null && (h.equals(QQ_HOST) || h.endsWith("." + QQ_HOST));
    }

    /** QQ may renew its login cookie: keep it where the app's own requests find it. */
    private static void keepCookies(URL url, Map<String, List<String>> headers) {
        CookieManager cm = CookieManager.getInstance();
        for (Map.Entry<String, List<String>> e : headers.entrySet()) {
            if (e.getKey() == null || !e.getKey().equalsIgnoreCase("Set-Cookie")) continue;
            for (String v : e.getValue()) cm.setCookie(url.toString(), v);
        }
    }

    // ---------- Notification ----------

    private PendingIntent openApp() {
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) open = new Intent();
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification progressNote(SaveQueue.Job job) {
        Intent pause = new Intent(this, SaveService.class).setAction(ACTION_PAUSE);
        PendingIntent pausePi = PendingIntent.getService(this, 1, pause, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        int total = job != null ? job.items.size() : 0;
        int done = job != null ? job.done : 0;
        String what = job != null && "pictures".equals(job.kind) ? "pictures" : "pages";
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Saving " + (job != null ? job.title : "stories"))
            .setContentText(total > 0 ? done + " of " + total + " " + what : "Starting…")
            .setProgress(Math.max(total, 1), done, total == 0)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setContentIntent(openApp())
            .addAction(0, "Pause", pausePi)
            .build();
    }

    private void showProgress(SaveQueue.Job job) {
        try {
            NotificationManagerCompat.from(this).notify(NOTE_ID, progressNote(job));
        } catch (SecurityException e) {
            // Notifications not allowed: saving carries on without showing progress there.
        }
    }

    /** Between a job and a possible follow-up (e.g. pictures): the note says it's finishing. */
    private void showWaiting(SaveQueue.Job job) {
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Saving " + job.title)
            .setContentText("Finishing…")
            .setProgress(0, 0, true)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(openApp())
            .build();
        try {
            NotificationManagerCompat.from(this).notify(NOTE_ID, n);
        } catch (SecurityException e) {
            // Not allowed: nothing to show.
        }
    }

    private void showDone(SaveQueue.Job job) {
        String text = job.failed.isEmpty() ? "Ready to read offline" : job.failed.size() + " couldn't be saved — see the Library";
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Saved " + job.title)
            .setContentText(text)
            .setAutoCancel(true)
            .setSilent(true)
            .setContentIntent(openApp())
            .build();
        try {
            NotificationManagerCompat.from(this).notify(DONE_NOTE_ID, n);
        } catch (SecurityException e) {
            // Not allowed: nothing to show.
        }
    }
}
