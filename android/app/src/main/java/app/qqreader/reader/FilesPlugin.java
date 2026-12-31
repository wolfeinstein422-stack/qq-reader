package app.qqreader.reader;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Saves a file where the owner chooses, and opens one they pick, through
 * Android's own file screens (src/phone.ts): backups and e-books. The app sees
 * only the file picked, so it needs no permission.
 */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {
    private static final int MAX_BYTES = 40 * 1024 * 1024;
    /** What's to be written, kept out of the call: Android can't carry big calls through its file screen. */
    private byte[] waiting;

    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("base64");
        if (data == null) {
            call.reject("Nothing to save");
            return;
        }
        try {
            waiting = Base64.decode(data, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Nothing to save");
            return;
        }
        call.getData().remove("base64");
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mime", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "QQ Reader file"));
        start(call, i, "saved");
    }

    @PluginMethod
    public void open(PluginCall call) {
        // Any type: phones disagree about what a backup file is called.
        start(call, new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), "opened");
    }

    private void start(PluginCall call, Intent i, String then) {
        try {
            startActivityForResult(call, i, then);
        } catch (ActivityNotFoundException e) {
            waiting = null;
            call.reject("This phone has no file screen");
        }
    }

    private static Uri picked(ActivityResult r) {
        return r.getResultCode() == Activity.RESULT_OK && r.getData() != null ? r.getData().getData() : null;
    }

    /** True only if the file is certainly empty (just made by the file screen). */
    private boolean isEmpty(Uri file) {
        try (InputStream in = getContext().getContentResolver().openInputStream(file)) {
            return in != null && in.read() == -1;
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        byte[] data = waiting;
        waiting = null;
        if (call == null) return;
        Uri to = picked(result);
        JSObject out = new JSObject();
        if (to == null) {
            out.put("saved", false);
            call.resolve(out);
            return;
        }
        new Thread(() -> {
            // An older backup picked to be replaced must survive if this fails before writing.
            boolean wasEmpty = isEmpty(to);
            try {
                if (data == null) throw new IOException("Android closed the app meanwhile");
                // "wt": an older, longer file of the same name is emptied first.
                try (OutputStream o = getContext().getContentResolver().openOutputStream(to, "wt")) {
                    if (o == null) throw new IOException("No file");
                    o.write(data);
                }
                out.put("saved", true);
                call.resolve(out);
            } catch (IOException | RuntimeException e) {
                try {
                    // Don't leave a new, half-written file that looks like a backup.
                    if (wasEmpty) DocumentsContract.deleteDocument(getContext().getContentResolver(), to);
                } catch (IOException | RuntimeException ignored) {
                    // that place can't delete files
                }
                call.reject("Couldn't save the file");
            }
        }, "qq-file").start();
    }

    @ActivityCallback
    private void opened(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri from = picked(result);
        JSObject out = new JSObject();
        if (from == null) {
            call.resolve(out);
            return;
        }
        new Thread(() -> {
            try (InputStream in = getContext().getContentResolver().openInputStream(from)) {
                if (in == null) throw new IOException("No file");
                ByteArrayOutputStream all = new ByteArrayOutputStream();
                byte[] b = new byte[64 * 1024];
                int n;
                while ((n = in.read(b)) > 0) {
                    if (all.size() + n > MAX_BYTES) throw new IOException("Too big");
                    all.write(b, 0, n);
                }
                out.put("text", all.toString("UTF-8"));
                call.resolve(out);
            } catch (IOException | RuntimeException e) {
                call.reject("Couldn't open the file");
            }
        }, "qq-file").start();
    }
}
