package app.myatlas.twa.media;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;

/**
 * Mini player universal SEM acesso a notificações (o Play Protect bloqueia APKs com essa permissão).
 * Controle: teclas de mídia do sistema → vale para qualquer app (Spotify, YouTube, Deezer…).
 * Nome da música: avisos públicos que os players mandam (Spotify com "Transmissão do status do dispositivo" ligada,
 * e players que usam o padrão com.android.music.*).
 */
public class MediaHub {
    public interface Emit { void send(JSObject o); }
    private final Context ctx;
    private final Emit emit;
    private final AudioManager am;
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean started = false;

    private String pkg, title, artist, album, trackId;
    private long duration = 0, position = 0, at = 0;
    private Boolean playingHint = null;
    private long lastMeta = 0;
    private boolean lastActive = false;

    private static final String[] ACTIONS = {
        "com.spotify.music.metadatachanged", "com.spotify.music.playbackstatechanged",
        "com.android.music.metachanged", "com.android.music.playstatechanged",
        "com.sec.android.app.music.metachanged", "com.miui.player.metachanged", "com.htc.music.metachanged",
        "com.amazon.mp3.metachanged", "com.real.IMP.metachanged", "com.sonyericsson.music.metachanged",
        "com.samsung.sec.android.MusicPlayer.metachanged", "deezer.android.app.metachanged",
        "com.soundcloud.android.metachanged", "com.apple.android.music.metachanged",
    };

    private final BroadcastReceiver rcv = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            try {
                String a = i.getAction() == null ? "" : i.getAction();
                Bundle e = i.getExtras();
                if (e == null) return;
                if (a.startsWith("com.spotify.music")) pkg = "com.spotify.music";
                else if (a.contains(".")) {
                    String p = a.substring(0, a.lastIndexOf('.'));
                    pkg = p.equals("com.android.music") ? (pkg != null ? pkg : null) : p;
                }
                String t = e.getString("track"); if (t != null) { title = t; lastMeta = System.currentTimeMillis(); }
                String ar = e.getString("artist"); if (ar != null) artist = ar;
                String al = e.getString("album"); if (al != null) album = al;
                String id = e.getString("id"); if (id != null) trackId = id;
                long len = num(e, "length", num(e, "duration", -1));
                if (len > 0) duration = len < 20000 ? len * 1000 : len; // alguns mandam segundos
                long pos = num(e, "playbackPosition", num(e, "position", -1));
                if (pos >= 0) { position = pos; at = System.currentTimeMillis(); }
                if (e.containsKey("playing")) playingHint = e.getBoolean("playing");
                else if (e.containsKey("isplaying")) playingHint = e.getBoolean("isplaying");
                push();
            } catch (Exception ignored) { }
        }
    };

    private static long num(Bundle e, String k, long def) {
        Object o = e.get(k);
        if (o instanceof Number) return ((Number) o).longValue();
        try { if (o instanceof String) return Long.parseLong((String) o); } catch (Exception ignored) { }
        return def;
    }

    public MediaHub(Context c, Emit e) {
        ctx = c.getApplicationContext(); emit = e;
        am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
    }

    /** Não precisa de permissão nenhuma. */
    public boolean granted() { return true; }

    public void start() {
        if (started) return;
        started = true;
        try {
            IntentFilter f = new IntentFilter();
            for (String a : ACTIONS) f.addAction(a);
            ContextCompat.registerReceiver(ctx, rcv, f, ContextCompat.RECEIVER_EXPORTED);
        } catch (Exception ignored) { }
        // observa se algum app está tocando (sem ler nada privado)
        main.postDelayed(new Runnable() {
            @Override public void run() {
                boolean act = isPlaying();
                if (act != lastActive) { lastActive = act; if (!act && playingHint != null && playingHint) playingHint = false; push(); }
                main.postDelayed(this, 1500);
            }
        }, 1500);
    }

    private boolean isPlaying() {
        try { return am.isMusicActive(); } catch (Exception e) { return false; }
    }

    public JSObject state() {
        JSObject o = new JSObject();
        o.put("granted", true);
        boolean playing = isPlaying();
        o.put("playing", playing);
        o.put("active", playing || title != null);
        if (pkg != null) { o.put("package", pkg); o.put("app", appName(pkg)); }
        if (title != null) {
            o.put("title", title);
            if (artist != null) o.put("artist", artist);
            if (album != null) o.put("album", album);
            if (trackId != null) o.put("trackId", trackId);
            if (duration > 0) o.put("duration", duration);
            if (at > 0) { o.put("position", position); o.put("at", at); o.put("speed", playing ? 1 : 0); }
        }
        o.put("canSeek", false);
        return o;
    }

    private void push() { emit.send(state()); }

    /** Lembra o último app aberto pelo Vivalo, para mostrar "Tocando no …" mesmo sem nome da música. */
    public void hintApp(String p) { if (p != null && !p.isEmpty()) pkg = p; }

    private String appName(String p) {
        try {
            PackageManager pm = ctx.getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(p, 0);
            return pm.getApplicationLabel(ai).toString();
        } catch (Exception e) { return p; }
    }

    public void control(String action, long pos) {
        int code = "next".equals(action) ? KeyEvent.KEYCODE_MEDIA_NEXT : "prev".equals(action) ? KeyEvent.KEYCODE_MEDIA_PREVIOUS
            : "play".equals(action) ? KeyEvent.KEYCODE_MEDIA_PLAY : "pause".equals(action) ? KeyEvent.KEYCODE_MEDIA_PAUSE : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        if ("seek".equals(action)) return;
        try {
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
        } catch (Exception ignored) { }
        if ("next".equals(action) || "prev".equals(action)) { position = 0; at = System.currentTimeMillis(); }
        main.postDelayed(this::push, 500);
    }

    public boolean openApp(String p) {
        try {
            Intent i = ctx.getPackageManager().getLaunchIntentForPackage(p);
            if (i == null) return false;
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            hintApp(p);
            return true;
        } catch (Exception e) { return false; }
    }

    public boolean installed(String p) {
        try { ctx.getPackageManager().getPackageInfo(p, 0); return true; } catch (Exception e) { return false; }
    }

    public int[] volume() {
        return new int[]{ am.getStreamVolume(AudioManager.STREAM_MUSIC), am.getStreamMaxVolume(AudioManager.STREAM_MUSIC) };
    }
    public void setVolume(int v) { am.setStreamVolume(AudioManager.STREAM_MUSIC, v, 0); }
}
