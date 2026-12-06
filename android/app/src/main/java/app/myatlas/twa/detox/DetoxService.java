package app.myatlas.twa.detox;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import app.myatlas.twa.MainActivity;

/** Vigia qual app está em primeiro plano (acesso de uso) e cobre os apps bloqueados com a tela de pausa. */
public class DetoxService extends Service {
    static final String CH = "vivalo_detox";
    final Handler h = new Handler(Looper.getMainLooper());
    String current = null;
    long lastShown = 0;
    String lastShownPkg = null;

    public static void start(Context c) {
        if (!DetoxStore.anyEnabled(c)) { stop(c); return; }
        Intent i = new Intent(c, DetoxService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) {}
    }
    public static void stop(Context c) { try { c.stopService(new Intent(c, DetoxService.class)); } catch (Exception ignored) {} }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Detox digital", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("app.myatlas://action/tool/detox"), this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 991, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, CH)
                .setSmallIcon(getResources().getIdentifier("ic_stat_atlas", "drawable", getPackageName()))
                .setContentTitle("Detox digital ligado 🌿")
                .setContentText("Os apps escolhidos ficam bloqueados nos horários definidos.")
                .setOngoing(true).setPriority(NotificationCompat.PRIORITY_MIN).setContentIntent(pi).build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(7712, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(7712, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        h.removeCallbacks(tick);
        h.post(tick);
        return START_STICKY;
    }

    final Runnable tick = new Runnable() {
        @Override public void run() {
            long delay = 700;
            try {
                if (!DetoxStore.anyEnabled(DetoxService.this)) { stopSelf(); return; }
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null && !pm.isInteractive()) delay = 3000;
                else check();
            } catch (Exception ignored) {}
            h.postDelayed(this, delay);
        }
    };

    void check() {
        UsageStatsManager um = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (um == null) return;
        long now = System.currentTimeMillis();
        UsageEvents ev = um.queryEvents(now - 8000, now);
        UsageEvents.Event e = new UsageEvents.Event();
        while (ev.hasNextEvent()) {
            ev.getNextEvent(e);
            if (e.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND) current = e.getPackageName();
        }
        if (current == null) return;
        JSONObject rule = DetoxStore.ruleFor(this, current, now);
        if (rule == null) return;
        if (current.equals(lastShownPkg) && now - lastShown < 1500) return;
        lastShown = now; lastShownPkg = current;
        Intent i = new Intent(this, BlockActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        i.putExtra("pkg", current);
        i.putExtra("rule", rule.optString("name", "Detox"));
        i.putExtra("end", rule.optBoolean("always", false) ? "" : rule.optString("end", ""));
        i.putExtra("unlock", rule.optString("unlock", "wait"));
        startActivity(i);
    }

    @Override public void onDestroy() { h.removeCallbacks(tick); super.onDestroy(); }
}
