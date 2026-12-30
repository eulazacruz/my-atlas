package app.myatlas.twa;

import android.content.Context;
import android.graphics.PorterDuff;
import android.util.TypedValue;
import android.widget.ImageView;
import android.widget.LinearLayout;

/** Ícones Vivalo (VectorDrawables vv_*) para as telas nativas, no lugar de emojis. */
public final class Icons {
    private Icons() {}
    /** id do drawable vv_<nome> (nome em camelCase, como em lib/icons), ou 0. */
    public static int id(Context c, String name) {
        if (name == null || name.isEmpty()) return 0;
        String n = "vv_" + name.replaceAll("([A-Z])", "_$1").toLowerCase();
        return c.getResources().getIdentifier(n, "drawable", c.getPackageName());
    }
    private static final java.util.regex.Pattern EMO = java.util.regex.Pattern.compile(
        "(?:[\\x{1F000}-\\x{1FAFF}\\x{2600}-\\x{27BF}\\x{2B00}-\\x{2BFF}\\x{2300}-\\x{23FF}][\\x{FE0F}\\x{200D}\\x{1F3FB}-\\x{1F3FF}]*)+");
    /** Tira emojis de um texto (notificações usam a fonte do sistema). */
    public static String strip(String s) {
        if (s == null) return null;
        return EMO.matcher(s).replaceAll("").replaceAll("\\s{2,}", " ").trim();
    }
    public static ImageView view(Context c, String name, int sizeDp, int color) {
        ImageView v = new ImageView(c);
        int id = id(c, name);
        if (id != 0) v.setImageResource(id);
        v.setColorFilter(color, PorterDuff.Mode.SRC_IN);
        int px = (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, sizeDp, c.getResources().getDisplayMetrics());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(px, px);
        lp.gravity = android.view.Gravity.CENTER_HORIZONTAL;
        v.setLayoutParams(lp);
        return v;
    }
}
