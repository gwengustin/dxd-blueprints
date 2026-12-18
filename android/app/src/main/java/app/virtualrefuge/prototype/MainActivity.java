package app.virtualrefuge.prototype;

import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Android 17+: connections to the local network (SimData on the PC) need this runtime permission
    private static final String LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK";
    private static final int LOCAL_NETWORK_REQUEST = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // app's own plugins: must be registered before the bridge starts
        registerPlugin(BrightnessPlugin.class);
        registerPlugin(GlyphPlugin.class);
        registerPlugin(TorchPlugin.class);
        registerPlugin(VibePlugin.class);
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // the phone's back: the page's own Back first (v2: window.nativeBack, create.js); nothing to go back to
        // there: the app goes to the background
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript(
                    "(function(){try{return !!(window.nativeBack&&window.nativeBack())}catch(e){return false}})()",
                    handled -> {
                        if (!"true".equals(handled)) moveTaskToBack(true);
                    });
            }
        });
        if (Build.VERSION.SDK_INT >= 37 && checkSelfPermission(LOCAL_NETWORK) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { LOCAL_NETWORK }, LOCAL_NETWORK_REQUEST);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        // granted: reload the page so that it connects to SimData straight away
        if (requestCode == LOCAL_NETWORK_REQUEST && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            getBridge().reload();
        }
    }
}
