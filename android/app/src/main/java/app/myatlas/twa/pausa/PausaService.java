package app.myatlas.twa.pausa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import app.myatlas.twa.R;

/** Bloqueio total: enquanto a leitura estiver pendente, traz a tela de volta se o usuário sair dela.
 *  Nunca prende o celular: pausa em ligações e no botão de emergência, e libera sozinho após o tempo máximo. */
public class PausaService extends Service {
    static final String CH = "pausa_deus_bloqueio";
    static final long MAX_MS = 20 * 60_000L;      // tempo máximo de bloqueio
    final Handler h = new Handler(Looper.getMainLooper());

    public static void start(Context c) {
        try {
            Intent i = new Intent(c, PausaService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) {}
    }
    public static void stop(Context c) { try { c.stopService(new Intent(c, PausaService.class)); } catch (Exception ignored) {} }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Pausa com Deus (bloqueio)", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, PausaActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, 7732, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, CH)
            .setSmallIcon(R.drawable.ic_stat_atlas)
            .setContentTitle("Pausa com Deus")
            .setContentText("Termine a leitura para liberar o celular.")
            .setOngoing(true).setPriority(NotificationCompat.PRIORITY_LOW).setContentIntent(pi).build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(7733, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(7733, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        h.removeCallbacks(tick);
        h.postDelayed(tick, 1500);
        return START_STICKY;
    }

    final Runnable tick = new Runnable() {
        @Override public void run() {
            long delay = 1200;
            try {
                JSONObject p = PausaStore.pending(PausaService.this);
                if (p == null || !PausaStore.enabled(PausaService.this)) { stopSelf(); return; }
                long now = System.currentTimeMillis();
                if (now - p.optLong("since", now) > MAX_MS) { PausaStore.release(PausaService.this, "tempo máximo de bloqueio (20 min)"); return; }
                if (!PausaReceiver.overlay(PausaService.this)) { stopSelf(); return; }   // sem permissão: só o modo app
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
                boolean inCall = am != null && (am.getMode() == AudioManager.MODE_IN_CALL || am.getMode() == AudioManager.MODE_IN_COMMUNICATION || am.getMode() == AudioManager.MODE_RINGTONE);
                if (pm != null && !pm.isInteractive()) delay = 3000;
                else if (inCall || PausaStore.pauseUntil(PausaService.this) > now) delay = 2000;
                else if (!PausaActivity.visible) {
                    if (PausaStore.bumpLaunch(PausaService.this) > 25) { PausaStore.release(PausaService.this, "a tela não conseguiu abrir"); return; }
                    Intent i = new Intent(PausaService.this, PausaActivity.class);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION);
                    startActivity(i);
                }
            } catch (Exception e) {
                PausaStore.release(PausaService.this, "falha no bloqueio: " + e.getClass().getSimpleName());
                return;
            }
            h.postDelayed(this, delay);
        }
    };

    @Override public void onDestroy() { h.removeCallbacks(tick); super.onDestroy(); }
}
