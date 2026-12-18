package app.virtualrefuge.prototype;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/**
 * Home screen widget (2 × 2 cells): the breathing circle with "Start breathing", as on the v2 home.
 * A tap opens the app straight into a breathing session (WidgetPlugin tells the page, src/v2/create.js).
 * Static: nothing to update after it is placed.
 */
public class BreatheWidget extends AppWidgetProvider {

    static final String ACTION_BREATHE = "app.virtualrefuge.prototype.BREATHE";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        Intent open = new Intent(context, MainActivity.class).setAction(ACTION_BREATHE);
        PendingIntent tap = PendingIntent.getActivity(
            context,
            0,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.breathe_widget);
            views.setOnClickPendingIntent(R.id.breathe_widget, tap);
            manager.updateAppWidget(id, views);
        }
    }
}
