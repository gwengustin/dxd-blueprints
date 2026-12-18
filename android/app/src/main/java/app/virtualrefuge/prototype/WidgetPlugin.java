package app.virtualrefuge.prototype;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tells the page that the app was opened from the home screen widget (BreatheWidget): a "breathe" event,
 * kept until the page listens (src/v2/create.js), so that it also arrives when the app was not running.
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
}
