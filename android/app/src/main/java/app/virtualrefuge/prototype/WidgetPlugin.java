package app.virtualrefuge.prototype;

import android.content.Intent;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * The home screen widget (BreatheWidget) and the page (src/v2/create.js):
 * - "breathe" event: the app was opened from the widget, kept until the page listens, so that it also
 *   arrives when the app was not running;
 * - setRefuge({ image, particles }): the refuge's picture for the widget (base64 JPEG, the widget's square, its
 *   circle framed as the home's), or null for none; and its particle preset ("none": none). Kept for the
 *   widget's next redraws.
 */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    // called for the launch intent too (BridgeActivity.load), not only when the app was already open
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !BreatheWidget.ACTION_BREATHE.equals(intent.getAction())) return;
        // reopened from the recent apps: the launch intent comes back, but the widget was not tapped again
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        intent.setAction(Intent.ACTION_MAIN); // once only
        notifyListeners("breathe", new JSObject(), true);
    }

    @PluginMethod
    public void setRefuge(PluginCall call) {
        File file = BreatheWidget.refugeFile(getContext());
        String data = call.getString("image");
        if (data == null) {
            file.delete();
        } else {
            byte[] bytes;
            try {
                bytes = Base64.decode(data, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                call.reject("Not base64");
                return;
            }
            if (BitmapFactory.decodeByteArray(bytes, 0, bytes.length) == null) {
                call.reject("Not a picture");
                return;
            }
            try (FileOutputStream os = new FileOutputStream(file)) {
                os.write(bytes);
            } catch (IOException e) {
                call.reject("Could not save the picture", e);
                return;
            }
        }
        BreatheWidget.setParticles(getContext(), call.getString("particles", "fireflies"));
        BreatheWidget.updateAll(getContext());
        call.resolve();
    }
}
