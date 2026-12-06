package app.myatlas.twa.detox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Religa o detox depois de reiniciar o celular ou atualizar o app. */
public class DetoxBoot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { DetoxService.start(c); }
}
