package app.myatlas.twa.tv;

import android.app.PictureInPictureParams;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Rational;
import android.view.GestureDetector;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/** Player de TV: toca a lista do usuário (HLS, TS, DASH…), troca de canal deslizando, picture-in-picture e timer. */
@OptIn(markerClass = UnstableApi.class)
public class TvPlayerActivity extends AppCompatActivity {
    public static volatile String lastWatched;
    private ExoPlayer player;
    private PlayerView view;
    private JSONArray channels = new JSONArray();
    private int index = 0;
    private TextView badge, status;
    private ProgressBar spinner;
    private LinearLayout bar;
    private final Handler h = new Handler(Looper.getMainLooper());
    private int resize = 0;
    private long sleepAt = 0;
    private int retries = 0;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        view = new PlayerView(this);
        view.setUseController(true);
        view.setControllerShowTimeoutMs(2500);
        view.setShowNextButton(false);
        view.setShowPreviousButton(false);
        root.addView(view, new FrameLayout.LayoutParams(-1, -1));

        spinner = new ProgressBar(this);
        FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(dp(48), dp(48), Gravity.CENTER);
        root.addView(spinner, sp);

        badge = pill(17, true);
        FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START);
        bp.setMargins(dp(24), dp(20), dp(24), 0);
        root.addView(badge, bp);

        status = pill(13, false);
        FrameLayout.LayoutParams stp = new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER);
        root.addView(status, stp);
        status.setVisibility(View.GONE);

        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.addView(btnIcon("prev", v -> zap(-1)));
        bar.addView(btnIcon("next", v -> zap(1)));
        bar.addView(btn("⤢", v -> cycleResize()));
        bar.addView(btnIcon("moon", v -> cycleSleep()));
        if (Build.VERSION.SDK_INT >= 26) bar.addView(btn("⧉", v -> enterPip()));
        bar.addView(btnIcon("close", v -> finish()));
        FrameLayout.LayoutParams barp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END);
        barp.setMargins(0, dp(16), dp(20), 0);
        root.addView(bar, barp);
        setContentView(root);

        GestureDetector gd = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onFling(MotionEvent e1, @NonNull MotionEvent e2, float vx, float vy) {
                if (e1 == null) return false;
                float dy = e2.getY() - e1.getY(), dx = e2.getX() - e1.getX();
                if (Math.abs(dy) > dp(60) && Math.abs(dy) > Math.abs(dx)) { zap(dy < 0 ? 1 : -1); return true; }
                if (Math.abs(dx) > dp(80) && Math.abs(dx) > Math.abs(dy)) { zap(dx < 0 ? 1 : -1); return true; }
                return false;
            }
            @Override public boolean onSingleTapConfirmed(@NonNull MotionEvent e) { showChrome(); return false; }
        });
        view.setOnTouchListener((v, e) -> { gd.onTouchEvent(e); return false; });

        player = new ExoPlayer.Builder(this).build();
        view.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int s) {
                spinner.setVisibility(s == Player.STATE_BUFFERING ? View.VISIBLE : View.GONE);
                if (s == Player.STATE_READY) { retries = 0; status.setVisibility(View.GONE); }
            }
            @Override public void onPlayerError(@NonNull PlaybackException e) {
                if (retries < 2) { retries++; h.postDelayed(() -> play(), 1200); return; }
                status.setText("Este canal não abriu (" + e.getErrorCodeName().replace("ERROR_CODE_", "").toLowerCase() + ").\nDeslize para trocar de canal.");
                status.setVisibility(View.VISIBLE);
                spinner.setVisibility(View.GONE);
            }
        });
        load(getIntent());
        h.postDelayed(tick, 1000);
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); load(i); }

    private void load(Intent i) {
        try {
            String data = i.getStringExtra("channels");
            if (data != null) channels = new JSONArray(data);
            index = i.getIntExtra("index", 0);
        } catch (Exception ignored) { }
        play();
    }

    private void play() {
        if (channels.length() == 0) return;
        index = (index % channels.length() + channels.length()) % channels.length();
        JSONObject ch = channels.optJSONObject(index);
        if (ch == null) return;
        lastWatched = ch.optString("url");
        badge.setText((index + 1) + "  ·  " + ch.optString("name", "Canal"));
        showChrome();
        status.setVisibility(View.GONE);
        Map<String, String> headers = new HashMap<>();
        String ua = ch.optString("ua", "");
        String ref = ch.optString("referrer", "");
        if (!ref.isEmpty()) headers.put("Referer", ref);
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
            .setUserAgent(ua.isEmpty() ? "Mozilla/5.0 (Linux; Android) Vivalo/7 ExoPlayer" : ua)
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(12000).setReadTimeoutMs(15000)
            .setDefaultRequestProperties(headers);
        DefaultMediaSourceFactory f = new DefaultMediaSourceFactory(this).setDataSourceFactory(http);
        MediaItem.Builder mb = new MediaItem.Builder().setUri(Uri.parse(ch.optString("url")));
        String u = ch.optString("url").toLowerCase();
        if (u.contains(".m3u8") || u.contains("m3u8")) mb.setMimeType("application/x-mpegURL");
        else if (u.contains(".mpd")) mb.setMimeType("application/dash+xml");
        player.setMediaSource(f.createMediaSource(mb.build()));
        player.prepare();
        player.setPlayWhenReady(true);
    }

    private void zap(int d) { index += d; retries = 0; play(); }

    private void cycleResize() {
        resize = (resize + 1) % 3;
        int[] modes = { AspectRatioFrameLayout.RESIZE_MODE_FIT, AspectRatioFrameLayout.RESIZE_MODE_ZOOM, AspectRatioFrameLayout.RESIZE_MODE_FILL };
        view.setResizeMode(modes[resize]);
        flash(new String[]{ "Ajustar", "Preencher (corta)", "Esticar" }[resize]);
    }
    private void cycleSleep() {
        long[] opts = { 0, 30, 60, 90 };
        long cur = sleepAt == 0 ? 0 : Math.round((sleepAt - System.currentTimeMillis()) / 60000.0);
        int k = 0;
        for (int i = 0; i < opts.length; i++) if (opts[i] >= cur) { k = i; break; }
        long next = opts[(k + 1) % opts.length];
        sleepAt = next == 0 ? 0 : System.currentTimeMillis() + next * 60000;
        flash(next == 0 ? "Timer desligado" : "Desliga em " + next + " min");
    }
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (sleepAt > 0 && System.currentTimeMillis() >= sleepAt) { finish(); return; }
            h.postDelayed(this, 1000);
        }
    };
    private void flash(String t) {
        status.setText(t);
        status.setVisibility(View.VISIBLE);
        h.removeCallbacks(hideStatus);
        h.postDelayed(hideStatus, 1600);
    }
    private final Runnable hideStatus = () -> status.setVisibility(View.GONE);

    private void showChrome() {
        badge.setVisibility(View.VISIBLE);
        bar.setVisibility(View.VISIBLE);
        h.removeCallbacks(hideChrome);
        h.postDelayed(hideChrome, 3500);
    }
    private final Runnable hideChrome = () -> { badge.setVisibility(View.GONE); bar.setVisibility(View.GONE); };

    private void enterPip() {
        if (Build.VERSION.SDK_INT >= 26) {
            try { enterPictureInPictureMode(new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9)).build()); } catch (Exception ignored) { }
        }
    }
    @Override protected void onUserLeaveHint() { super.onUserLeaveHint(); if (player != null && player.isPlaying()) enterPip(); }
    @Override public void onPictureInPictureModeChanged(boolean pip, @NonNull Configuration c) {
        super.onPictureInPictureModeChanged(pip, c);
        view.setUseController(!pip);
        if (pip) hideChrome.run();
    }
    @Override protected void onStop() {
        super.onStop();
        if (Build.VERSION.SDK_INT >= 24 && !isInPictureInPictureMode() && player != null) player.pause();
    }
    @Override protected void onDestroy() { h.removeCallbacksAndMessages(null); if (player != null) player.release(); super.onDestroy(); }

    /* ── peças de interface ── */
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private TextView pill(int size, boolean bold) {
        TextView t = new TextView(this);
        t.setTextColor(Color.WHITE);
        t.setTextSize(size);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(14), dp(8), dp(14), dp(8));
        GradientDrawable g = new GradientDrawable();
        g.setColor(0x99000000);
        g.setCornerRadius(dp(18));
        t.setBackground(g);
        return t;
    }
    private TextView btn(String label, View.OnClickListener l) {
        TextView t = pill(18, false);
        t.setText(label);
        t.setOnClickListener(l);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(48), dp(48));
        p.setMargins(dp(6), 0, 0, 0);
        t.setLayoutParams(p);
        t.setPadding(0, 0, 0, 0);
        return t;
    }
    /** Botão redondo com ícone Vivalo (mesmo fundo dos botões de texto). */
    private View btnIcon(String icon, View.OnClickListener l) {
        TextView t = btn("", l);
        android.widget.FrameLayout f = new android.widget.FrameLayout(this);
        f.setLayoutParams(t.getLayoutParams());
        f.setBackground(t.getBackground());
        f.setOnClickListener(l);
        f.setClickable(true);
        android.widget.ImageView iv = app.myatlas.twa.Icons.view(this, icon, 22, 0xFFFFFFFF);
        android.widget.FrameLayout.LayoutParams lp = new android.widget.FrameLayout.LayoutParams(dp(22), dp(22));
        lp.gravity = Gravity.CENTER;
        f.addView(iv, lp);
        return f;
    }
    @SuppressWarnings("unused") private static ViewGroup.LayoutParams wrap() { return new ViewGroup.LayoutParams(-2, -2); }
}
