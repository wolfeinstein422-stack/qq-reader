package app.qqreader.reader;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The "Lock the app" switch (src/phone.ts). Turning it on or off needs the phone's own unlock. */
@CapacitorPlugin(name = "Lock")
public class LockPlugin extends Plugin {
    @PluginMethod
    public void state(PluginCall call) {
        JSObject out = new JSObject();
        out.put("on", AppLock.isOn(getContext()));
        call.resolve(out);
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        Intent q = AppLock.question(getContext(), on ? "Confirm to turn on the app lock" : "Confirm to turn off the app lock");
        if (q != null) startActivityForResult(call, q, "answered");
        else if (on) call.reject("The phone has no screen lock");
        else finish(call, AppLock.setOn(getContext(), false));
    }

    @ActivityCallback
    private void answered(PluginCall call, ActivityResult result) {
        if (call == null) return;
        boolean yes = result.getResultCode() == Activity.RESULT_OK;
        finish(call, yes && AppLock.setOn(getContext(), Boolean.TRUE.equals(call.getBoolean("on", false))));
    }

    private static void finish(PluginCall call, boolean changed) {
        JSObject out = new JSObject();
        out.put("changed", changed);
        call.resolve(out);
    }
}
