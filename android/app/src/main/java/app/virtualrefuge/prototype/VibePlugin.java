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
 * the start of the exhale is a long, light vibration, unlike the short pulse of the inhale (Capacitor's Haptics can
 * only vibrate at the phone's default strength).
 * wave({ timings: [ms…], amplitudes: [0..255…], fallback: ms }): one segment per timing, played once. A phone whose
 * motor cannot set its strength gets one buzz of `fallback` ms instead (short, so it stays light).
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
            else {
                long ms = call.getInt("fallback", 40);
                if (ms > 0) vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            }
            call.resolve();
        } catch (JSONException e) {
            call.reject("timings and amplitudes must be numbers");
        }
    }
}
