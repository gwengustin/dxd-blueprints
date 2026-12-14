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
 * (src/companion.js), one of three effects:
 * - "strip": the C strip filling up as a progress bar (every model)
 * - "glow": a soft glow of every LED through setFrameColors
 * - "around": the three strips fill one after the other (B, C then A), going round the camera
 * "glow" and "around" need a Phone (3a) / (3a) Pro (code 24111, 36 LEDs, 0-4000); other models use
 * the C strip. The SDK's own "animate" is not used: abrupt.
 * The Glyph only works while the app is in the foreground; on other phones every call does nothing.
 */
@CapacitorPlugin(name = "Glyph")
public class GlyphPlugin extends Plugin {

    private static final int LEDS_24111 = 36;
    private static final int MAX_LIGHT = 4000;
    /* Phone (3a) LED indexes in the order they light up, going round the camera clockwise from the
     * bottom (Glyph Developer Kit README): B_1..B_5 = 31..35 from the bottom up to the left side,
     * C_1..C_20 = 0..19 from the left side over the top to the top right, A_1..A_11 = 20..30 down the
     * right side. */
    private static final int[] AROUND = new int[LEDS_24111];

    static {
        int k = 0;
        for (int i = 31; i <= 35; i++) AROUND[k++] = i; // B
        for (int i = 0; i <= 19; i++) AROUND[k++] = i; // C
        for (int i = 20; i <= 30; i++) AROUND[k++] = i; // A
    }

    private GlyphManager gm;
    private volatile boolean ready = false;
    private volatile String mode = "strip";
    private volatile float strength = 1f; // "around": brightness of the lit LEDs (fades with the guide)
    private boolean glowWorks = true; // on the light's thread only

    // drawn at a steady pace on its own thread (SmoothLight): smooth even when the page's calls are uneven
    private final SmoothLight light = new SmoothLight("glyph") {
        @Override
        protected void render(float level) {
            draw(level);
        }

        @Override
        protected void turnOff() {
            if (!ready) return;
            try {
                gm.turnOff();
            } catch (Exception ignored) {}
        }
    };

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

    /**
     * { level: 0..1, mode: "strip" | "glow" | "around", strength: 0..1 }: how much the Glyph is lit, and how.
     * "around": level = how far round the light has gone, strength = how bright it is.
     */
    @PluginMethod
    public void set(PluginCall call) {
        mode = call.getString("mode", "strip");
        strength = Math.max(0f, Math.min(1f, call.getFloat("strength", 1f)));
        light.set(call.getFloat("level", 0f));
        call.resolve(new JSObject());
    }

    @PluginMethod
    public void off(PluginCall call) {
        light.off();
        call.resolve(new JSObject());
    }

    private void draw(float level) {
        if (!ready) return;
        try {
            if (!"strip".equals(mode) && glowWorks && Common.is24111()) {
                int[] colors = new int[LEDS_24111];
                if ("around".equals(mode)) {
                    // the lit part goes round LED after LED; the LED at its tip lights up gradually
                    float lit = level * LEDS_24111;
                    for (int k = 0; k < LEDS_24111; k++)
                        colors[AROUND[k]] = Math.round(Math.max(0f, Math.min(1f, lit - k)) * strength * MAX_LIGHT);
                } else {
                    Arrays.fill(colors, Math.round(level * MAX_LIGHT));
                }
                gm.setFrameColors(colors);
            } else {
                progress(level);
            }
        } catch (Exception e) {
            glowWorks = false; // undocumented call refused: fall back to the C strip
            progress(level);
        }
    }

    private void progress(float level) {
        try {
            GlyphFrame frame = gm.getGlyphFrameBuilder().buildChannelC().build();
            gm.displayProgress(frame, Math.round(level * 100));
        } catch (Exception ignored) {}
    }

    // the Glyph SDK is only allowed in the foreground: lights off when the app leaves the screen
    @Override
    protected void handleOnPause() {
        light.off();
    }

    @Override
    protected void handleOnDestroy() {
        light.quit(() -> {
            if (gm == null) return;
            try {
                gm.closeSession();
            } catch (Exception ignored) {}
            gm.unInit();
        });
    }
}
