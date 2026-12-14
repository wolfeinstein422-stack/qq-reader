package app.qqreader.reader.offline;

import android.Manifest;
import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's link to offline saving (see src/offline/native.ts): starts and
 * stops saving jobs, and reads, writes and deletes saved files. Files live in
 * the app's private folder only; other apps can't see them.
 */
@CapacitorPlugin(name = "OfflineSaver", permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class OfflineSaverPlugin extends Plugin implements SaveQueue.Listener {

    /** Saved file names: letters, digits and . _ - / only, never "..". */
    private static final Pattern SAFE = Pattern.compile("^[A-Za-z0-9_\\-][A-Za-z0-9_\\-./]{0,200}$");
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private final ExecutorService gates = Executors.newCachedThreadPool();

    @Override
    public void load() {
        SaveQueue.I.listener = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (SaveQueue.I.listener == this) SaveQueue.I.listener = null;
    }

    private File fileFor(String name) {
        if (name == null || !SAFE.matcher(name).matches() || name.contains("..")) return null;
        return new File(SaveService.baseDir(getContext()), name);
    }

    @PluginMethod
    public void start(PluginCall call) {
        try {
            SaveQueue.Job job = new SaveQueue.Job();
            job.id = call.getString("id", "");
            job.title = call.getString("title", "Story");
            job.kind = call.getString("kind", "pages");
            job.practice = Boolean.TRUE.equals(call.getBoolean("practice", false));
            JSArray items = call.getArray("items", new JSArray());
            for (int i = 0; i < items.length(); i++) {
                JSONObject o = items.getJSONObject(i);
                SaveQueue.Item it = new SaveQueue.Item();
                it.url = o.getString("url");
                it.file = o.getString("file");
                it.overwrite = o.optBoolean("overwrite", false);
                if (fileFor(it.file) == null || !it.url.startsWith("https://")) {
                    call.reject("Bad item");
                    return;
                }
                job.items.add(it);
            }
            if (job.id.isEmpty()) {
                call.reject("No job id");
                return;
            }
            if (SaveQueue.I.add(job)) {
                Intent i = new Intent(getContext(), SaveService.class).setAction(SaveService.ACTION_START);
                try {
                    ContextCompat.startForegroundService(getContext(), i);
                } catch (RuntimeException e) {
                    // Android refused (app in the background): the app carries on with it when opened.
                    SaveQueue.I.setState(job.id, "stopped");
                    SaveQueue.Job j = SaveQueue.I.find(job.id);
                    if (j != null) SaveQueue.I.remove(j);
                    SaveQueue.I.workerGone();
                    call.reject("Android didn't allow saving to start now");
                    return;
                }
            }
            call.resolve();
        } catch (JSONException | RuntimeException e) {
            call.reject("Couldn't start saving: " + e.getMessage());
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        SaveQueue.I.setState(call.getString("jobId", ""), "paused");
        call.resolve();
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        SaveQueue.I.cancel(call.getString("jobId", ""));
        call.resolve();
    }

    @PluginMethod
    public void running(PluginCall call) {
        JSONArray list = new JSONArray();
        for (SaveQueue.Job j : SaveQueue.I.all()) if ("running".equals(j.state)) list.put(progress(j));
        JSObject ended = new JSObject();
        synchronized (SaveQueue.I) {
            for (java.util.Map.Entry<String, String> e : SaveQueue.I.ended.entrySet()) ended.put(e.getKey(), e.getValue());
        }
        JSObject r = new JSObject();
        r.put("jobs", list);
        r.put("ended", ended);
        call.resolve(r);
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("base", SaveService.baseDir(getContext()).getAbsolutePath());
        call.resolve(r);
    }

    /** Waits for the shared one-a-second gate (off the plugin's own thread). */
    @PluginMethod
    public void gate(PluginCall call) {
        gates.execute(() -> {
            try {
                SaveQueue.I.gate();
            } catch (InterruptedException e) {
                // Go ahead anyway.
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void writeText(PluginCall call) {
        File f = fileFor(call.getString("file"));
        String text = call.getString("text", "");
        if (f == null) {
            call.reject("Bad file name");
            return;
        }
        files.execute(() -> {
            try {
                File parent = f.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("Can't make folder");
                byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
                File tmp = new File(f.getPath() + ".part");
                try (OutputStream out = new FileOutputStream(tmp)) {
                    out.write(bytes);
                }
                if (!tmp.renameTo(f)) throw new IOException("Can't save file");
                JSObject r = new JSObject();
                r.put("bytes", bytes.length);
                call.resolve(r);
            } catch (IOException e) {
                call.reject("Couldn't save (the phone may be full)");
            }
        });
    }

    @PluginMethod
    public void readText(PluginCall call) {
        File f = fileFor(call.getString("file"));
        if (f == null) {
            call.reject("Bad file name");
            return;
        }
        files.execute(() -> {
            JSObject r = new JSObject();
            if (!f.isFile()) {
                r.put("text", JSONObject.NULL);
                call.resolve(r);
                return;
            }
            try (InputStream in = new FileInputStream(f)) {
                byte[] bytes = new byte[(int) f.length()];
                int off = 0;
                int n;
                while (off < bytes.length && (n = in.read(bytes, off, bytes.length - off)) > 0) off += n;
                r.put("text", new String(bytes, 0, off, StandardCharsets.UTF_8));
                call.resolve(r);
            } catch (IOException | OutOfMemoryError e) {
                call.reject("Couldn't read the saved file");
            }
        });
    }

    @PluginMethod
    public void remove(PluginCall call) {
        File f = fileFor(call.getString("path"));
        if (f == null) {
            call.reject("Bad file name");
            return;
        }
        files.execute(() -> {
            delete(f);
            call.resolve();
        });
    }

    @PluginMethod
    public void size(PluginCall call) {
        File f = fileFor(call.getString("path"));
        if (f == null) {
            call.reject("Bad file name");
            return;
        }
        files.execute(() -> {
            JSObject r = new JSObject();
            r.put("bytes", sizeOf(f));
            call.resolve(r);
        });
    }

    private static void delete(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) delete(k);
        f.delete();
    }

    private static long sizeOf(File f) {
        if (f.isFile()) return f.length();
        long n = 0;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) n += sizeOf(k);
        return n;
    }

    private static JSObject progress(SaveQueue.Job j) {
        JSObject o = new JSObject();
        o.put("jobId", j.id);
        o.put("done", j.done);
        o.put("total", j.items.size());
        o.put("bytes", j.bytes);
        return o;
    }

    @Override
    public void onProgress(SaveQueue.Job job) {
        notifyListeners("progress", progress(job));
    }

    @Override
    public void onFinished(SaveQueue.Job job) {
        JSObject o = progress(job);
        o.put("state", job.state);
        o.put("written", new JSONArray(job.written));
        o.put("failed", new JSONArray(job.failed));
        notifyListeners("finished", o);
    }
}
