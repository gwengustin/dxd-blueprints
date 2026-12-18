package app.virtualrefuge.prototype;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/**
 * Soft vibrations with a strength, for the vibration companion of the breathing guide (src/shared/companion.js):
 * the start of the exhale is a long, light swell, unlike the short pulse of the inhale (Capacitor's Haptics can
 * only vibrate at the phone's default strength).
 * wave({ timings: [ms…], amplitudes: [0..255…] }): one segment per timing, played once. A phone whose motor
 * cannot set its strength gets short taps instead, closer together where the swell is stronger.
 */
@CapacitorPlugin(name = "Vibe")
public class VibePlugin extends Plugin {

    private Vibrator vibrator;

    @Override
    public void load() {
        Context c = getContext();
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = c.getSystemService(VibratorManager.class);
            if (vm != null) vibrator = vm.getDefaultVibrator();
        } else vibrator = c.getSystemService(Vibrator.class);
    }

    @PluginMethod
    public void wave(PluginCall call) {
        if (vibrator == null || !vibrator.hasVibrator()) {
            call.resolve();
            return;
        }
        JSArray t = call.getArray("timings"), a = call.getArray("amplitudes");
        try {
            int n = Math.min(t.length(), a.length());
            long[] timings = new long[n];
            int[] amps = new int[n];
            for (int i = 0; i < n; i++) {
                timings[i] = t.getLong(i);
                amps[i] = Math.max(0, Math.min(255, a.getInt(i)));
            }
            if (n == 0) {
                call.resolve();
                return;
            }
            if (vibrator.hasAmplitudeControl()) vibrator.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
            else vibrator.vibrate(VibrationEffect.createWaveform(taps(timings, amps), -1));
            call.resolve();
        } catch (JSONException e) {
            call.reject("timings and amplitudes must be numbers");
        }
    }

    // no strength control: each segment becomes a short tap and a pause, the pause shorter as the swell grows
    private static long[] taps(long[] timings, int[] amps) {
        long[] p = new long[2 * timings.length];
        for (int i = 0; i < timings.length; i++) {
            long on = amps[i] == 0 ? 0 : Math.min(timings[i], Math.max(8, Math.round(timings[i] * amps[i] / 255.0)));
            p[2 * i] = timings[i] - on; // off first (createWaveform starts with a pause)
            p[2 * i + 1] = on;
        }
        return p;
    }
}
