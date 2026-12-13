package app.virtualrefuge.prototype;

import android.content.ComponentName;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.nothing.ketchum.Common;
import com.nothing.ketchum.Glyph;
import com.nothing.ketchum.GlyphFrame;
import com.nothing.ketchum.GlyphManager;
import java.util.Arrays;

/**
 * Glyph lights on the back of a Nothing Phone, for the Glyph companions of the breathing guide
 * (src/companion.js). The two effects of the first test (nothing-breath-lab): the C strip filling up
 * as a progress bar (mode "strip"), or a soft glow of every LED through setFrameColors (mode "glow",
 * Phone (3a) / (3a) Pro only: code 24111, 36 LEDs, 0-4000; the C strip is used on other models). The SDK's own "animate" is not used: abrupt.
 * The Glyph only works while the app is in the foreground; on other phones every call does nothing.
 */
@CapacitorPlugin(name = "Glyph")
public class GlyphPlugin extends Plugin {

    private static final int LEDS_24111 = 36;
    private static final int MAX_LIGHT = 4000;

    private GlyphManager gm;
    private boolean ready = false;
    private boolean glowWorks = true;

    @Override
    public void load() {
        if (Build.VERSION.SDK_INT < 33) return; // the Glyph SDK needs Android 13+
        try {
            gm = GlyphManager.getInstance(getContext().getApplicationContext());
            gm.init(new GlyphManager.Callback() {
                @Override
                public void onServiceConnected(ComponentName name) {
                    try {
                        boolean ok = Common.is24111() ? gm.register(Glyph.DEVICE_24111) : gm.register();
                        gm.openSession();
                        ready = ok;
                    } catch (Exception e) {
                        ready = false;
                    }
                }

                @Override
                public void onServiceDisconnected(ComponentName name) {
                    ready = false;
                }
            });
        } catch (Throwable t) {
            gm = null; // not a Nothing phone
        }
    }

    /** { available }: true once the Glyph service accepted the app (Nothing phone, debug mode on). */
    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", ready);
        call.resolve(r);
    }

    /** { level: 0..1, mode: "strip" | "glow" }: how much the Glyph is lit, and how. */
    @PluginMethod
    public void set(PluginCall call) {
        float level = Math.max(0f, Math.min(1f, call.getFloat("level", 0f)));
        boolean glow = "glow".equals(call.getString("mode", "strip"));
        if (ready) {
            try {
                if (glow && glowWorks && Common.is24111()) {
                    int[] colors = new int[LEDS_24111];
                    Arrays.fill(colors, Math.round(level * MAX_LIGHT));
                    gm.setFrameColors(colors);
                } else {
                    progress(level);
                }
            } catch (Exception e) {
                glowWorks = false; // undocumented call refused: fall back to the C strip
                progress(level);
            }
        }
        call.resolve(new JSObject());
    }

    @PluginMethod
    public void off(PluginCall call) {
        turnOff();
        call.resolve(new JSObject());
    }

    private void progress(float level) {
        try {
            GlyphFrame frame = gm.getGlyphFrameBuilder().buildChannelC().build();
            gm.displayProgress(frame, Math.round(level * 100));
        } catch (Exception ignored) {}
    }

    private void turnOff() {
        if (!ready) return;
        try {
            gm.turnOff();
        } catch (Exception ignored) {}
    }

    // the Glyph SDK is only allowed in the foreground: lights off when the app leaves the screen
    @Override
    protected void handleOnPause() {
        turnOff();
    }

    @Override
    protected void handleOnDestroy() {
        if (gm == null) return;
        try {
            gm.turnOff();
            gm.closeSession();
        } catch (Exception ignored) {}
        gm.unInit();
    }
}
