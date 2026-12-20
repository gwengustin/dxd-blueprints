package app.virtualrefuge.prototype;

import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Screen brightness of the app's window, for the brightness companion of the breathing guide
 * (src/companion.js). Only this window changes: the system setting is left untouched, and a
 * negative value gives the user's own brightness back.
 */
@CapacitorPlugin(name = "Brightness")
public class BrightnessPlugin extends Plugin {

    @PluginMethod
    public void set(PluginCall call) {
        float level = call.getFloat("level", -1f);
        getActivity().runOnUiThread(() -> {
            WindowManager.LayoutParams lp = getActivity().getWindow().getAttributes();
            lp.screenBrightness = level < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.min(1f, level);
            getActivity().getWindow().setAttributes(lp);
            call.resolve(new JSObject());
        });
    }
}
