package com.prodialer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restarts the background SIP keep-alive service after device reboot or app update
 * when Start SIP on Boot & Background Service are enabled, and handles periodic
 * Doze-safe keep-alive wake-ups.
 */
public class ProDialerBootReceiver extends BroadcastReceiver {
    public static final String ACTION_SIP_KEEPALIVE = "com.prodialer.ACTION_SIP_KEEPALIVE";
    private static final String ACTION_QUICKBOOT_POWERON = "android.intent.action.QUICKBOOT_POWERON";
    private static final String ACTION_HTC_QUICKBOOT = "com.htc.intent.action.QUICKBOOT_POWERON";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        ProDialerSipKeepAliveService.ServiceOptions opts = ProDialerSipKeepAliveService.loadOptions(context);

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || ACTION_QUICKBOOT_POWERON.equals(action)
            || ACTION_HTC_QUICKBOOT.equals(action)) {
            boolean allowBoot = opts.backgroundServiceEnabled && (opts.startOnBoot || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action));
            if (allowBoot && ProDialerSipKeepAliveService.hasSavedAccounts(context)) {
                ProDialerSipKeepAliveService.syncServiceState(context, true);
                ProDialerSipKeepAliveService.scheduleKeepAliveAlarm(context, 45000L);
            }
        } else if (ACTION_SIP_KEEPALIVE.equals(action)) {
            if (!opts.backgroundServiceEnabled || !ProDialerSipKeepAliveService.hasSavedAccounts(context)) {
                ProDialerSipKeepAliveService.cancelKeepAliveAlarm(context);
                return;
            }
            ProDialerSipKeepAliveService.scheduleKeepAliveAlarm(context, 45000L);
            ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
            if (engine != null && ProDialerSipKeepAliveService.isServiceRunning()) {
                engine.updateOptions(opts);
                engine.onKeepAliveWake();
            } else {
                ProDialerSipKeepAliveService.syncServiceState(context, true);
            }
        }
    }
}
