package app.virtualrefuge.prototype;

import android.os.Handler;
import android.os.HandlerThread;

/**
 * Drives a light (Glyph, flashlight) towards the level the page asks for, at a steady pace on its own
 * thread. The page's calls arrive at an uneven rhythm (its frames, then the bridge), which made the
 * lights jerky when they were drawn straight away: here they glide to each new level instead.
 * Every state change happens on the light's thread.
 */
abstract class SmoothLight {

    private static final long STEP_MS = 25; // 40 frames per second
    private static final float TAU = 0.06f; // s: how quickly the light catches up (a small lag, no steps)
    private static final float ALPHA = 1f - (float) Math.exp(-STEP_MS / 1000f / TAU);

    private final HandlerThread thread;
    private final Handler handler;
    private float target = 0f;
    private float current = 0f;
    private float shown = -1f;
    private boolean running = false;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            current += (target - current) * ALPHA;
            if (Math.abs(current - target) < 0.001f) current = target;
            if (Math.abs(current - shown) >= 0.002f || (current == target && current != shown)) {
                shown = current;
                render(current);
            }
            handler.postDelayed(this, STEP_MS);
        }
    };

    SmoothLight(String name) {
        thread = new HandlerThread(name);
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    /** Level the light glides to, 0..1. */
    void set(float level) {
        handler.post(() -> {
            target = Math.max(0f, Math.min(1f, level));
            if (!running) {
                running = true;
                handler.post(tick);
            }
        });
    }

    /** Off at once (end of the session, app in the background). */
    void off() {
        handler.post(this::stopNow);
    }

    /** Off, then after.run() on the light's thread, then the thread ends. */
    void quit(Runnable after) {
        handler.post(() -> {
            stopNow();
            if (after != null) after.run();
            thread.quitSafely();
        });
    }

    private void stopNow() {
        running = false;
        handler.removeCallbacks(tick);
        target = 0f;
        current = 0f;
        shown = -1f;
        turnOff();
    }

    /** Draws the light at this level (0..1), on the light's thread. */
    protected abstract void render(float level);

    /** Switches the light off, on the light's thread. */
    protected abstract void turnOff();
}
