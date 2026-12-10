package app.myatlas.twa.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONObject;

import app.myatlas.twa.MainActivity;
import app.myatlas.twa.R;

/** Pilha de widgets (estilo HyperOS): cartões de vidro que se deslizam para cima e para baixo. */
public class StackWidget extends BaseWidget {
    @Override
    protected RemoteViews build(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_stack);
        Intent svc = new Intent(c, StackWidgetService.class);
        svc.setData(Uri.parse("vivalo://stack"));
        v.setRemoteAdapter(R.id.stack, svc);
        v.setEmptyView(R.id.stack, R.id.empty);
        Intent open = new Intent(Intent.ACTION_VIEW);
        open.setClass(c, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        v.setPendingIntentTemplate(R.id.stack, PendingIntent.getActivity(c, 8801, open, flags));
        v.setOnClickPendingIntent(R.id.empty, WidgetData.action(c, "open/home"));
        return v;
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        super.onUpdate(c, m, ids);
        m.notifyAppWidgetViewDataChanged(ids, R.id.stack);
    }
}
