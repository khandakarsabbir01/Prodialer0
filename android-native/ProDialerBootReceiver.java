package com.prodialer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restarts the background SIP keep-alive service after device reboot or app update
 * when the user has enabled SIP accounts saved.
 */
public class ProDialerBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            if (ProDialerSipKeepAliveService.hasSavedAccounts(context)) {
                ProDialerSipKeepAliveService.syncServiceState(context, true);
            }
        }
    }
}
