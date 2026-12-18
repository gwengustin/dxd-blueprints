package app.virtualrefuge.prototype;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;

/**
 * Home screen widget: the breathing circle with "Go to my refuge", and the chosen refuge
 * in it (sent by the page, WidgetPlugin.setRefuge). 2 × 2 cells at first, resizable from 1 × 1: the circle
 * fits the widget, the label scales with it and is left out when the widget is too small.
 * A tap opens the app straight into a breathing session (WidgetPlugin tells the page, src/v2/create.js).
 */
public class BreatheWidget extends AppWidgetProvider {

    static final String ACTION_BREATHE = "app.virtualrefuge.prototype.BREATHE";

    // the refuge's picture: the widget's 56-unit drawing (res/drawable/breathe_widget_*.xml) × 7, the picture
    // filling its circle (radius 24), so that it lines up with the drawings in the same bounds
    private static final int PIC_SIZE = 56 * 7, PIC_R = 24 * 7;
    private static final int DIM = 0x59000000; // the picture darkened (35 %) so that the label stays readable
    private static final int LABEL_MIN_DP = 90; // smaller: the circle alone

    static File refugeFile(Context context) {
        return new File(context.getFilesDir(), "widget-refuge.png");
    }

    /** The refuge's picture (already framed as the home's circle, square) in a round, darkened bitmap. */
    static Bitmap roundRefuge(Bitmap src) {
        Bitmap out = Bitmap.createBitmap(PIC_SIZE, PIC_SIZE, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        float c = PIC_SIZE / 2f;
        canvas.drawCircle(c, c, PIC_R, new Paint(Paint.ANTI_ALIAS_FLAG));
        Paint in = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        in.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        canvas.drawBitmap(src, null, new RectF(c - PIC_R, c - PIC_R, c + PIC_R, c + PIC_R), in);
        Paint dim = new Paint();
        dim.setColor(DIM);
        dim.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP));
        canvas.drawRect(0, 0, PIC_SIZE, PIC_SIZE, dim);
        return out;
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

    // resized: the label follows the new size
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

        // its smaller side (dp), as the launcher gives it; nothing yet: the default 2 × 2
        Bundle o = manager.getAppWidgetOptions(id);
        int side = Math.min(
            o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH),
            o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
        );
        if (side <= 0) side = 110;
        views.setViewVisibility(R.id.breathe_label, side < LABEL_MIN_DP ? View.GONE : View.VISIBLE);
        views.setTextViewTextSize(R.id.breathe_label, TypedValue.COMPLEX_UNIT_SP, Math.min(24, side * 0.12f));

        File file = refugeFile(context);
        Bitmap pic = file.exists() ? BitmapFactory.decodeFile(file.getPath()) : null;
        if (pic != null) {
            views.setImageViewBitmap(R.id.breathe_refuge, pic);
            views.setViewVisibility(R.id.breathe_refuge, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.breathe_refuge, View.GONE);
        }

        manager.updateAppWidget(id, views);
    }
}
