package app.virtualrefuge.prototype;

import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Flashlight of the phone, for the flashlight companion of the breathing guide (src/companion.js):
 * it glows up on the inhale and fades on the exhale, like "Every light glows with the breathing".
 * Needs Android 13+ and a back flashlight whose strength can be set (turnOnTorchWithStrengthLevel):
 * a flashlight that can only be on or off would blink, so it is not offered then.
 */
@CapacitorPlugin(name = "Torch")
public class TorchPlugin extends Plugin {

    private CameraManager cm;
    private String cameraId;
    private int maxStrength = 1;
    private int strength = 0; // on the light's thread only

    // drawn at a steady pace on its own thread (SmoothLight); only a change of strength reaches the flashlight
    private final SmoothLight light = new SmoothLight("torch") {
        @Override
        protected void render(float level) {
            if (cameraId == null) return;
            int s = Math.round(level * maxStrength);
            if (s == strength) return;
            try {
                if (s <= 0) cm.setTorchMode(cameraId, false);
                else cm.turnOnTorchWithStrengthLevel(cameraId, s);
                strength = s;
            } catch (Exception ignored) {} // camera busy or flashlight refused: try again next frame
        }

        @Override
        protected void turnOff() {
            if (cameraId == null || strength == 0) return;
            try {
                cm.setTorchMode(cameraId, false);
            } catch (Exception ignored) {}
            strength = 0;
        }
    };

    @Override
    public void load() {
        if (Build.VERSION.SDK_INT < 33) return;
        try {
            cm = getContext().getSystemService(CameraManager.class);
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics c = cm.getCameraCharacteristics(id);
                Boolean flash = c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = c.get(CameraCharacteristics.LENS_FACING);
                Integer max = c.get(CameraCharacteristics.FLASH_INFO_STRENGTH_MAXIMUM_LEVEL);
                if (Boolean.TRUE.equals(flash) && facing != null && facing == CameraCharacteristics.LENS_FACING_BACK
                        && max != null && max > 1) {
                    cameraId = id;
                    maxStrength = max;
                    break;
                }
            }
        } catch (Exception e) {
            cameraId = null;
        }
    }

    /** { available, levels }: whether the flashlight can glow (strength can be set), and how many steps it has. */
    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", cameraId != null);
        r.put("levels", maxStrength);
        call.resolve(r);
    }

    /** { level: 0..1 }: how bright the flashlight is. */
    @PluginMethod
    public void set(PluginCall call) {
        light.set(call.getFloat("level", 0f));
        call.resolve(new JSObject());
    }

    @PluginMethod
    public void off(PluginCall call) {
        light.off();
        call.resolve(new JSObject());
    }

    // never left on when the app leaves the screen
    @Override
    protected void handleOnPause() {
        light.off();
    }

    @Override
    protected void handleOnDestroy() {
        light.quit(null);
    }
}
