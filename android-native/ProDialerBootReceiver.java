package com.prodialer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restarts the background SIP keep-alive service after device reboot or app update,
 * and handles periodic Doze-safe keepalive wake-ups when enabled SIP accounts exist.
 */
public class ProDialerBootReceiver extends BroadcastReceiver {
    public static final String ACTION_SIP_KEEPALIVE = "com.prodialer.ACTION_SIP_KEEPALIVE";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            if (ProDialerSipKeepAliveService.hasSavedAccounts(context)) {
                ProDialerSipKeepAliveService.syncServiceState(context, true);
                ProDialerSipKeepAliveService.scheduleKeepAliveAlarm(context, 45000L);
            }
        } else if (ACTION_SIP_KEEPALIVE.equals(action)) {
            if (!ProDialerSipKeepAliveService.hasSavedAccounts(context)) {
                ProDialerSipKeepAliveService.cancelKeepAliveAlarm(context);
                return;
            }
            ProDialerSipKeepAliveService.scheduleKeepAliveAlarm(context, 45000L);
            ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
            if (engine != null) {
                engine.onKeepAliveWake();
            } else {
                ProDialerSipKeepAliveService.syncServiceState(context, true);
            }
        }
    }
}
