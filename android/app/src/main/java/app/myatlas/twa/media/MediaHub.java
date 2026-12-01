package app.myatlas.twa.media;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.view.KeyEvent;

import com.getcapacitor.JSObject;

import java.io.ByteArrayOutputStream;
import java.util.List;

/** Lê e controla o que está tocando no celular (Spotify, YouTube, YouTube Music, Deezer…). */
public class MediaHub {
    public interface Emit { void send(JSObject o); }
    private final Context ctx;
    private final Emit emit;
    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaController current;
    private String artKey = "";
    private String artData = null;
    private MediaSessionManager.OnActiveSessionsChangedListener sessionsListener;
    private final MediaController.Callback cb = new MediaController.Callback() {
        @Override public void onMetadataChanged(MediaMetadata m) { push(); }
        @Override public void onPlaybackStateChanged(PlaybackState s) { push(); }
        @Override public void onSessionDestroyed() { pick(); push(); }
    };

    public MediaHub(Context c, Emit e) { ctx = c.getApplicationContext(); emit = e; }

    public boolean granted() {
        String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        return flat != null && flat.contains(ctx.getPackageName());
    }

    private ComponentName cn() { return new ComponentName(ctx, MediaListener.class); }

    public void start() {
        if (!granted()) return;
        try {
            MediaSessionManager msm = (MediaSessionManager) ctx.getSystemService(Context.MEDIA_SESSION_SERVICE);
            if (sessionsListener == null) {
                sessionsListener = list -> main.post(() -> { pick(); push(); });
                msm.addOnActiveSessionsChangedListener(sessionsListener, cn(), main);
            }
            pick();
        } catch (Exception ignored) { }
    }

    private void pick() {
        try {
            MediaSessionManager msm = (MediaSessionManager) ctx.getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> list = msm.getActiveSessions(cn());
            MediaController best = null;
            for (MediaController m : list) {
                PlaybackState st = m.getPlaybackState();
                if (st != null && st.getState() == PlaybackState.STATE_PLAYING) { best = m; break; }
            }
            if (best == null && !list.isEmpty()) best = list.get(0);
            if (current != null && (best == null || !best.getSessionToken().equals(current.getSessionToken()))) {
                try { current.unregisterCallback(cb); } catch (Exception ignored) { }
            }
            if (best != null && (current == null || !best.getSessionToken().equals(current.getSessionToken()))) best.registerCallback(cb, main);
            current = best;
        } catch (Exception ignored) { current = null; }
    }

    public JSObject state() {
        JSObject o = new JSObject();
        o.put("granted", granted());
        if (current == null) { o.put("active", false); return o; }
        o.put("active", true);
        String pkg = current.getPackageName();
        o.put("package", pkg);
        o.put("app", appName(pkg));
        MediaMetadata m = current.getMetadata();
        if (m != null) {
            o.put("title", m.getString(MediaMetadata.METADATA_KEY_TITLE));
            String artist = m.getString(MediaMetadata.METADATA_KEY_ARTIST);
            if (artist == null) artist = m.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST);
            o.put("artist", artist);
            o.put("album", m.getString(MediaMetadata.METADATA_KEY_ALBUM));
            o.put("duration", m.getLong(MediaMetadata.METADATA_KEY_DURATION));
            String key = pkg + "|" + m.getString(MediaMetadata.METADATA_KEY_TITLE) + "|" + artist;
            if (!key.equals(artKey)) {
                artKey = key;
                artData = null;
                Bitmap b = m.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
                if (b == null) b = m.getBitmap(MediaMetadata.METADATA_KEY_ART);
                if (b == null) b = m.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
                if (b != null) {
                    try {
                        int max = 600;
                        float k = Math.min(1f, max / (float) Math.max(b.getWidth(), b.getHeight()));
                        Bitmap s = k < 1f ? Bitmap.createScaledBitmap(b, Math.round(b.getWidth() * k), Math.round(b.getHeight() * k), true) : b;
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        s.compress(Bitmap.CompressFormat.JPEG, 86, out);
                        artData = "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                    } catch (Exception ignored) { }
                }
            }
            if (artData != null) o.put("art", artData);
        }
        PlaybackState st = current.getPlaybackState();
        if (st != null) {
            boolean playing = st.getState() == PlaybackState.STATE_PLAYING;
            long pos = st.getPosition();
            if (playing && st.getLastPositionUpdateTime() > 0) pos += (long) ((SystemClock.elapsedRealtime() - st.getLastPositionUpdateTime()) * st.getPlaybackSpeed());
            o.put("playing", playing);
            o.put("position", Math.max(0, pos));
            o.put("speed", st.getPlaybackSpeed());
            o.put("canSeek", (st.getActions() & PlaybackState.ACTION_SEEK_TO) != 0);
            o.put("at", System.currentTimeMillis());
        }
        return o;
    }

    private void push() { emit.send(state()); }

    private String appName(String pkg) {
        try {
            PackageManager pm = ctx.getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return pm.getApplicationLabel(ai).toString();
        } catch (Exception e) { return pkg; }
    }

    public void control(String action, long pos) {
        if (current != null) {
            MediaController.TransportControls t = current.getTransportControls();
            switch (action) {
                case "play": t.play(); return;
                case "pause": t.pause(); return;
                case "toggle": { PlaybackState st = current.getPlaybackState(); if (st != null && st.getState() == PlaybackState.STATE_PLAYING) t.pause(); else t.play(); return; }
                case "next": t.skipToNext(); return;
                case "prev": t.skipToPrevious(); return;
                case "seek": t.seekTo(pos); return;
            }
        }
        // sem permissão: manda as teclas de mídia, que funcionam com qualquer app
        int code = "next".equals(action) ? KeyEvent.KEYCODE_MEDIA_NEXT : "prev".equals(action) ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : "play".equals(action) ? KeyEvent.KEYCODE_MEDIA_PLAY : "pause".equals(action) ? KeyEvent.KEYCODE_MEDIA_PAUSE : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, code));
        am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, code));
    }

    public boolean openApp(String pkg) {
        try {
            Intent i = ctx.getPackageManager().getLaunchIntentForPackage(pkg);
            if (i == null) return false;
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            return true;
        } catch (Exception e) { return false; }
    }

    public boolean installed(String pkg) {
        try { ctx.getPackageManager().getPackageInfo(pkg, 0); return true; } catch (Exception e) { return false; }
    }

    public int[] volume() {
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        return new int[]{ am.getStreamVolume(AudioManager.STREAM_MUSIC), am.getStreamMaxVolume(AudioManager.STREAM_MUSIC) };
    }
    public void setVolume(int v) {
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        am.setStreamVolume(AudioManager.STREAM_MUSIC, v, 0);
    }
}
