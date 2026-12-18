package app.virtualrefuge.prototype;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.Shader;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;

/**
 * Home screen widget "Go to my refuge", as the v2 home's circle: the chosen refuge (sent by the page,
 * WidgetPlugin.setRefuge) clear in the circle and fading out towards the edges, its particles in a neutral loop
 * (not the biodata: res/drawable/widget_fx_*.xml, tools/make-widget-particles.mjs), a whole circle of 1 dp and
 * the label. 2 × 2 cells at first, resizable from 1 × 1: everything fits a square on the widget's smaller side,
 * the label scales with it and is left out when the widget is too small.
 * A tap opens the app: the tutorial if it is not done, otherwise a breathing session (src/v2/create.js).
 */
public class BreatheWidget extends AppWidgetProvider {

    static final String ACTION_BREATHE = "app.virtualrefuge.prototype.BREATHE";

    static final float RING = 0.36f; // the circle's radius / the square's side (same in src/v2/create.js)
    private static final float CLEAR = 0.95f; // × the circle's radius: clear up to there, then fading out
    private static final int MAX_PX = 400; // the background's bitmap at most (a widget's bitmaps go through IPC)
    private static final int DIM = 0x4D000000; // the refuge darkened (30 %) so that the circle and label stay readable
    private static final int EMPTY = 0x99000000; // no refuge yet: a dark glow under the circle
    private static final int LABEL_MIN_DP = 90; // smaller: the circle alone
    private static final String PREFS = "widget", PARTICLES = "particles";

    // the particle presets (src/shared/particles.js) and their layers in res/layout/breathe_widget.xml
    private static final String[] FX = { "fireflies", "orbs", "sparks", "snow", "rain", "bubbles", "leaves" };
    private static final int[] FX_IDS = {
        R.id.fx_fireflies,
        R.id.fx_orbs,
        R.id.fx_sparks,
        R.id.fx_snow,
        R.id.fx_rain,
        R.id.fx_bubbles,
        R.id.fx_leaves,
    };

    /** The refuge's picture as the page sent it (square, framed as the home's circle shows it). */
    static File refugeFile(Context context) {
        return new File(context.getFilesDir(), "widget-refuge.jpg");
    }

    /** The refuge's particle preset ("none": no particles). */
    static void setParticles(Context context, String particles) {
        prefs(context).edit().putString(PARTICLES, particles).apply();
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Redraws every widget placed (after a change of refuge). */
    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : manager.getAppWidgetIds(new ComponentName(context, BreatheWidget.class))) {
            update(context, manager, id);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) update(context, manager, id);
    }

    // resized: everything follows the new size
    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id);
    }

    private static void update(Context context, AppWidgetManager manager, int id) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.breathe_widget);

        Intent open = new Intent(context, MainActivity.class).setAction(ACTION_BREATHE);
        PendingIntent tap = PendingIntent.getActivity(
            context,
            0,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.breathe_widget, tap);

        // its size (dp) as the launcher gives it: the width is the smallest in portrait, the height in landscape;
        // nothing yet: the default 2 × 2
        Bundle o = manager.getAppWidgetOptions(id);
        boolean landscape = context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int w = o.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int h = o.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        if (w <= 0 || h <= 0) w = h = 110;
        int side = Math.min(w, h);
        float dp = context.getResources().getDisplayMetrics().density;

        // the layers in a square in the middle (the particles' drawable would stretch to the widget's shape)
        int padX = Math.round((w - side) / 2f * dp), padY = Math.round((h - side) / 2f * dp);
        for (int fx : FX_IDS) views.setViewPadding(fx, padX, padY, padX, padY);
        int inset = Math.round(side * (0.5f - RING) * dp);
        views.setViewPadding(R.id.breathe_ring, padX + inset, padY + inset, padX + inset, padY + inset);

        views.setViewVisibility(R.id.breathe_label, side < LABEL_MIN_DP ? View.GONE : View.VISIBLE);
        views.setTextViewTextSize(R.id.breathe_label, TypedValue.COMPLEX_UNIT_SP, Math.min(20, side * 0.095f));

        String particles = prefs(context).getString(PARTICLES, "fireflies");
        for (int i = 0; i < FX.length; i++) {
            views.setViewVisibility(FX_IDS[i], FX[i].equals(particles) ? View.VISIBLE : View.GONE);
        }

        views.setImageViewBitmap(R.id.breathe_refuge, background(context, Math.min(MAX_PX, Math.round(side * dp))));
        manager.updateAppWidget(id, views);
    }

    /** The refuge, darkened, clear inside the circle and fading out to nothing at the square's edges (as the
     * home's vignette); no refuge: a dark glow, so that the circle shows on any wallpaper. */
    private static Bitmap background(Context context, int n) {
        Bitmap out = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        File file = refugeFile(context);
        Bitmap pic = file.exists() ? BitmapFactory.decodeFile(file.getPath()) : null;
        if (pic != null) {
            canvas.drawBitmap(pic, null, new Rect(0, 0, n, n), new Paint(Paint.FILTER_BITMAP_FLAG));
            canvas.drawColor(DIM, PorterDuff.Mode.SRC_ATOP);
        } else {
            canvas.drawColor(EMPTY);
        }
        // the fade: opaque up to the clear radius, then a smooth step down to 0 at the edge
        float half = n / 2f, from = RING * 2 * CLEAR;
        int steps = 12;
        int[] colors = new int[steps + 2];
        float[] stops = new float[steps + 2];
        colors[0] = Color.BLACK;
        stops[0] = 0;
        for (int i = 0; i <= steps; i++) {
            float k = i / (float) steps;
            float a = 1 - k * k * (3 - 2 * k);
            colors[i + 1] = Color.argb(Math.round(a * 255), 0, 0, 0);
            stops[i + 1] = from + (1 - from) * k;
        }
        Paint mask = new Paint(Paint.ANTI_ALIAS_FLAG);
        mask.setShader(new RadialGradient(half, half, half, colors, stops, Shader.TileMode.CLAMP));
        mask.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
        canvas.drawRect(0, 0, n, n, mask);
        return out;
    }
}
