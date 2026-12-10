package app.myatlas.twa.widgets;

import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import app.myatlas.twa.R;

/** Fornece os cartões da pilha (dados enviados pelo app). */
public class StackWidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) { return new Factory(getApplicationContext()); }

    static class Factory implements RemoteViewsFactory {
        final Context c;
        JSONArray cards = new JSONArray();
        Factory(Context c) { this.c = c; }

        @Override public void onCreate() { load(); }
        @Override public void onDataSetChanged() { load(); }
        @Override public void onDestroy() { }
        void load() {
            JSONArray a = WidgetData.read(c).optJSONArray("stack");
            cards = a == null ? new JSONArray() : a;
        }
        @Override public int getCount() { return cards.length(); }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int i) { return i; }
        @Override public boolean hasStableIds() { return true; }

        @Override
        public RemoteViews getViewAt(int i) {
            JSONObject o = cards.optJSONObject(i);
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_stack_item);
            if (o == null) return v;
            v.setImageViewBitmap(R.id.bg, glass(color(o.optString("c1"), 0xFF34D399), color(o.optString("c2"), 0xFF0F766E)));
            v.setTextViewText(R.id.label, o.optString("label"));
            v.setTextViewText(R.id.title, o.optString("title"));
            v.setTextViewText(R.id.sub, o.optString("sub"));
            v.setTextViewText(R.id.line, o.optString("line"));
            int p = o.optInt("progress", -1);
            v.setViewVisibility(R.id.bar, p < 0 ? View.GONE : View.VISIBLE);
            if (p >= 0) v.setProgressBar(R.id.bar, 100, Math.max(0, Math.min(100, p)), false);
            v.setTextViewText(R.id.dots, dots(i, cards.length()));
            Intent fill = new Intent();
            fill.setData(Uri.parse("app.myatlas://action/" + o.optString("path", "open/home")));
            v.setOnClickFillInIntent(R.id.card, fill);
            return v;
        }

        static String dots(int i, int n) {
            StringBuilder b = new StringBuilder();
            for (int k = 0; k < n; k++) b.append(k == i ? "●" : "○").append(k < n - 1 ? "\n" : "");
            return b.toString();
        }

        static int color(String s, int def) { try { return Color.parseColor(s); } catch (Exception e) { return def; } }

        /** Fundo "vidro líquido": degradê translúcido, brilho no canto e borda clara. */
        static Bitmap glass(int c1, int c2) {
            int w = 420, h = 224;
            float r = 44;
            Bitmap bm = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(bm);
            RectF rect = new RectF(2, 2, w - 2, h - 2);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setShader(new LinearGradient(0, 0, w, h, (c1 & 0x00FFFFFF) | 0xE6000000, (c2 & 0x00FFFFFF) | 0xDD000000, Shader.TileMode.CLAMP));
            cv.drawRoundRect(rect, r, r, p);
            Paint hi = new Paint(Paint.ANTI_ALIAS_FLAG);
            hi.setShader(new RadialGradient(w * 0.18f, -h * 0.1f, w * 0.55f, 0x66FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
            cv.save();
            android.graphics.Path clip = new android.graphics.Path();
            clip.addRoundRect(rect, r, r, android.graphics.Path.Direction.CW);
            cv.clipPath(clip);
            cv.drawRect(0, 0, w, h, hi);
            Paint sheen = new Paint(Paint.ANTI_ALIAS_FLAG);
            sheen.setShader(new LinearGradient(0, 0, 0, h * 0.5f, 0x33FFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
            cv.drawRect(0, 0, w, h * 0.5f, sheen);
            cv.restore();
            Paint st = new Paint(Paint.ANTI_ALIAS_FLAG);
            st.setStyle(Paint.Style.STROKE);
            st.setStrokeWidth(3);
            st.setColor(0x80FFFFFF);
            cv.drawRoundRect(rect, r, r, st);
            return bm;
        }
    }
}
