package app.myatlas.twa.detox;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import app.myatlas.twa.MainActivity;

/** Tela de pausa que cobre um app bloqueado. */
public class BlockActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        String pkg = getIntent().getStringExtra("pkg");
        String rule = getIntent().getStringExtra("rule");
        String end = getIntent().getStringExtra("end");
        String unlock = getIntent().getStringExtra("unlock");
        String label = pkg;
        try { PackageManager pm = getPackageManager(); label = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString(); } catch (Exception ignored) {}

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(32), dp(32), dp(32), dp(32));
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xFF06281F, 0xFF000000});
        root.setBackground(bg);

        root.addView(app.myatlas.twa.Icons.view(this, "leaf", 64, 0xFFFFFFFF));
        root.addView(text("Pausa digital", 30, true, 0xFFFFFFFF));
        TextView sub = text(label + " está bloqueado agora" + (end != null && !end.isEmpty() ? " até " + end : "") + ".\nRegra: " + rule, 16, false, 0xB3FFFFFF);
        sub.setPadding(0, dp(10), 0, dp(28));
        root.addView(sub);

        Button home = button("Voltar ao início", true);
        home.setOnClickListener(v -> goHome());
        root.addView(home);
        if (!"never".equals(unlock)) {
            Button ask = button("Preciso usar agora…", false);
            ask.setOnClickListener(v -> {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("app.myatlas://action/detox/" + pkg), this, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(i);
                finish();
            });
            root.addView(ask);
        }
        setContentView(root);
    }

    void goHome() {
        Intent h = new Intent(Intent.ACTION_MAIN);
        h.addCategory(Intent.CATEGORY_HOME);
        h.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(h);
        finish();
    }
    @Override public void onBackPressed() { goHome(); }

    int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    TextView text(String s, int sp, boolean bold, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTextColor(color); t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    Button button(String s, boolean primary) {
        Button b = new Button(this);
        b.setText(s); b.setAllCaps(false); b.setTextSize(16);
        b.setTextColor(primary ? Color.BLACK : Color.WHITE);
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(28)); d.setColor(primary ? Color.WHITE : 0x26FFFFFF);
        b.setBackground(d);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(54));
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        return b;
    }
}
