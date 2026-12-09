package app.myatlas.twa.pausa;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;
import app.myatlas.twa.R;

/** Dispara nos dois horários (alarme exato), reagenda após reiniciar e mostra a tela da Pausa com Deus. */
public class PausaReceiver extends BroadcastReceiver {
    static final String CH = "pausa_deus";
    static final int NOTIF = 7730;
    static final String ACTION = "app.myatlas.PAUSA";

    @Override public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        try {
            if (Intent.ACTION_BOOT_COMPLETED.equals(a) || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)) {
                schedule(c);
                JSONObject p = PausaStore.pending(c);
                if (p != null) {
                    if (PausaStore.today().equals(p.optString("date"))) start(c); else PausaStore.clearPending(c);
                }
                return;
            }
            if (!ACTION.equals(a)) return;
            schedule(c);
            if (!PausaStore.enabled(c)) return;
            int slot = intent.getIntExtra("slot", 0);
            String date = PausaStore.today();
            if (PausaStore.isDone(c, date, slot)) return;
            if (PausaStore.verse(c, date) == null) { PausaStore.record(c, date, slot, "", "liberada", "versículo do dia não estava salvo no aparelho"); return; }
            PausaStore.setPending(c, date, slot);
            start(c);
        } catch (Exception e) {
            PausaStore.release(c, "falha no alarme: " + e.getClass().getSimpleName());
        }
    }

    /** Mostra a tela (notificação em tela cheia + abertura direta) e liga o bloqueio total se houver permissão. */
    public static void start(Context c) {
        notifyFull(c);
        try {
            Intent i = new Intent(c, PausaActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            c.startActivity(i);
        } catch (Exception ignored) {}
        if (overlay(c)) PausaService.start(c);
    }

    public static boolean overlay(Context c) { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c); }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CH) != null) return;
        NotificationChannel ch = new NotificationChannel(CH, "Pausa com Deus", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Tela da leitura bíblica nos horários escolhidos");
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    static void notifyFull(Context c) {
        ensureChannel(c);
        Intent open = new Intent(c, PausaActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 7731, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(c, CH)
            .setSmallIcon(R.drawable.ic_stat_atlas)
            .setContentTitle("Pausa com Deus 🙏")
            .setContentText("Hora da sua leitura. Toque para abrir.")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setOngoing(true).setAutoCancel(false)
            .setContentIntent(pi).setFullScreenIntent(pi, true)
            .build();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        try { if (nm != null) nm.notify(NOTIF, n); } catch (Exception ignored) {}
    }

    public static void cancelNotif(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NOTIF);
    }

    static PendingIntent op(Context c, int slot) {
        Intent i = new Intent(c, PausaReceiver.class);
        i.setAction(ACTION);
        i.putExtra("slot", slot);
        return PendingIntent.getBroadcast(c, 5300 + slot, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Agenda o próximo disparo de cada um dos dois horários (ou cancela tudo se estiver desligado). */
    public static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int s = 0; s < 2; s++) am.cancel(op(c, s));
        JSONObject cfg = PausaStore.config(c);
        if (!cfg.optBoolean("enabled", false)) return;
        JSONArray times = cfg.optJSONArray("times");
        if (times == null) return;
        long now = System.currentTimeMillis();
        for (int s = 0; s < Math.min(2, times.length()); s++) {
            try {
                String[] t = times.getString(s).split(":");
                Calendar cal = Calendar.getInstance();
                cal.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t[0])); cal.set(Calendar.MINUTE, Integer.parseInt(t[1]));
                cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
                if (cal.getTimeInMillis() <= now + 1000) cal.add(Calendar.DAY_OF_YEAR, 1);
                long at = cal.getTimeInMillis();
                // alarme exato sem o ícone de despertador na barra; sem permissão, cai para o aproximado
                try { am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op(c, s)); }
                catch (SecurityException e) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op(c, s)); }
            } catch (Exception ignored) {}
        }
    }
}
