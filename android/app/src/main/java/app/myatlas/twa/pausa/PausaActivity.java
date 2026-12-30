package app.myatlas.twa.pausa;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONObject;

/** Tela da Pausa com Deus: sem X e sem voltar. Só libera depois do tempo mínimo de leitura e do "Li a passagem". */
public class PausaActivity extends Activity {
    public static volatile boolean visible = false;
    final Handler h = new Handler(Looper.getMainLooper());
    String date; int slot; String ref = "";
    long start; int minSec;
    Button done; TextView timer; ProgressBar bar; LinearLayout col;
    boolean finished = false;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        try {
            if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
            else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            build();
        } catch (Exception e) {
            PausaStore.release(this, "falha ao abrir a tela: " + e.getClass().getSimpleName());
            finish();
        }
    }

    void build() {
        JSONObject p = PausaStore.pending(this);
        if (p == null) { finish(); return; }
        date = p.optString("date", PausaStore.today());
        slot = p.optInt("slot", 0);
        JSONObject v = PausaStore.verse(this, date);
        if (v == null) {
            PausaStore.release(this, "versículo do dia não estava salvo no aparelho");
            Toast.makeText(this, "Não foi possível carregar o versículo. O celular foi liberado.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        ref = v.optString("ref");
        minSec = PausaStore.minSec(this);
        start = PausaStore.shownAt(this);

        FrameLayout root = new FrameLayout(this);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xFF2A1F0E, 0xFF0B0A08}));
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(28), dp(56), dp(28), dp(36));
        sv.addView(col);
        root.addView(sv);

        col.addView(app.myatlas.twa.Icons.view(this, "pray", 46, 0xFFFFFFFF));
        TextView kicker = text(slot == 9 ? "TESTE · PAUSA COM DEUS" : "PAUSA COM DEUS", 12, true, 0x99F5D9A8, Gravity.CENTER);
        kicker.setLetterSpacing(0.18f);
        kicker.setPadding(0, dp(10), 0, dp(22));
        col.addView(kicker);
        col.addView(text(ref, 24, true, 0xFFFFFFFF, Gravity.CENTER));
        TextView body = text(v.optString("text"), 20, false, 0xF2FFFFFF, Gravity.START);
        body.setTypeface(Typeface.SERIF);
        body.setLineSpacing(dp(4), 1f);
        body.setPadding(0, dp(18), 0, dp(18));
        col.addView(body);
        String refl = v.optString("refl", "");
        if (!refl.isEmpty()) {
            TextView r = text(refl, 15, false, 0xB3FFFFFF, Gravity.START);
            r.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.ITALIC));
            r.setPadding(dp(14), dp(12), dp(14), dp(12));
            GradientDrawable rb = new GradientDrawable(); rb.setCornerRadius(dp(16)); rb.setColor(0x14FFFFFF);
            r.setBackground(rb);
            col.addView(r);
        }
        View spacer = new View(this);
        col.addView(spacer, new LinearLayout.LayoutParams(1, 0, 1f));

        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(6));
        blp.topMargin = dp(28);
        col.addView(bar, blp);
        timer = text("", 13, false, 0x99FFFFFF, Gravity.CENTER);
        timer.setPadding(0, dp(8), 0, 0);
        col.addView(timer);

        done = new Button(this);
        done.setText("Li a passagem"); done.setAllCaps(false); done.setTextSize(17);
        done.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(56));
        lp.topMargin = dp(14);
        col.addView(done, lp);
        done.setOnClickListener(x -> complete());

        Button sos = new Button(this);
        sos.setText("Emergência / fazer uma ligação"); sos.setAllCaps(false); sos.setTextSize(13);
        sos.setTextColor(0x99FFFFFF); sos.setBackgroundColor(Color.TRANSPARENT);
        sos.setOnClickListener(x -> {
            PausaStore.pauseFor(this, 3 * 60_000L);   // 3 minutos livres para ligar
            try { Intent i = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:")); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); } catch (Exception ignored) {}
        });
        col.addView(sos);

        setContentView(root);
        h.post(tickR);
    }

    final Runnable tickR = new Runnable() { @Override public void run() { tick(); if (!finished) h.postDelayed(this, 250); } };

    void tick() {
        if (done == null) return;
        long el = System.currentTimeMillis() - start;
        long total = minSec * 1000L;
        boolean ok = el >= total;
        bar.setProgress((int) Math.min(1000, el * 1000 / Math.max(1, total)));
        long left = Math.max(0, (total - el + 999) / 1000);
        timer.setText(ok ? "Pronto. Quando terminar, confirme abaixo." : "Leia com calma · " + left + " s");
        done.setEnabled(ok);
        GradientDrawable d = new GradientDrawable(); d.setCornerRadius(dp(28)); d.setColor(ok ? 0xFFF5D9A8 : 0x26FFFFFF);
        done.setBackground(d);
        done.setTextColor(ok ? 0xFF1B1408 : 0x66FFFFFF);
    }

    void complete() {
        if (finished || System.currentTimeMillis() - start < minSec * 1000L) return;
        finished = true;
        PausaStore.record(this, date, slot, ref, "lida", null);
        PausaStore.clearPending(this);
        PausaService.stop(this);
        PausaReceiver.cancelNotif(this);
        col.removeAllViews();
        col.setGravity(Gravity.CENTER);
        View top = new View(this); col.addView(top, new LinearLayout.LayoutParams(1, 0, 1f));
        col.addView(app.myatlas.twa.Icons.view(this, "pray", 64, 0xFFFFFFFF));
        TextView t = text("Amém! Leitura registrada", 24, true, 0xFFFFFFFF, Gravity.CENTER);
        t.setPadding(0, dp(14), 0, 0);
        col.addView(t);
        View bot = new View(this); col.addView(bot, new LinearLayout.LayoutParams(1, 0, 1f));
        h.postDelayed(this::finish, 1600);
    }

    @Override protected void onResume() { super.onResume(); visible = true; PausaStore.resetLaunch(this); }
    @Override protected void onPause() { visible = false; super.onPause(); }
    @Override protected void onDestroy() { visible = false; h.removeCallbacksAndMessages(null); super.onDestroy(); }
    @Override public void onBackPressed() {
        if (finished) { finish(); return; }
        Toast.makeText(this, "Termine a leitura para liberar", Toast.LENGTH_SHORT).show();
    }

    int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    TextView text(String s, int sp, boolean bold, int color, int gravity) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTextColor(color); t.setGravity(gravity);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLayoutParams(new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return t;
    }
}
