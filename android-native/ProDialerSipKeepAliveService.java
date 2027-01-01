package com.prodialer;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Persistent foreground service that keeps built-in SIP registrations and
 * NAT keep-alives running when ProDialer is in the background, swiped away,
 * or the screen is locked/off. Completely decoupled from Activity UI lifecycle.
 */
public class ProDialerSipKeepAliveService extends Service {

    private static final String TAG = "ProDialerSipSvc";
    private static final String PREFS_NAME = "prodialer_sip_prefs";
    private static final String KEY_ACCOUNTS_JSON = "accounts_json";
    private static final String KEY_BG_SERVICE = "opt_bg_service";
    private static final String KEY_AUTO_REG = "opt_auto_registration";
    private static final String KEY_AUTO_RECONNECT = "opt_auto_reconnect";
    private static final String KEY_START_ON_BOOT = "opt_start_on_boot";
    private static final String KEY_BG_CALL_NOTIF = "opt_bg_call_notification";
    private static final String KEY_LAST_REG_MS = "diag_last_reg_ms";
    private static final String KEY_LAST_ERROR = "diag_last_error";
    private static final String KEY_LAST_STATUS = "diag_last_status";
    private static final String CHANNEL_ID = "prodialer_sip_keepalive_v1";
    private static final int NOTIFICATION_ID = 2010;
    private static final int ALARM_REQUEST_CODE = 5011;
    private static final long KEEPALIVE_INTERVAL_MS = 45000L;

    private static volatile boolean serviceRunning = false;

    private WifiManager.WifiLock wifiLock = null;

    public static class ServiceOptions {
        public final boolean backgroundServiceEnabled;
        public final boolean autoRegistration;
        public final boolean autoReconnect;
        public final boolean startOnBoot;
        public final boolean backgroundCallNotification;

        public ServiceOptions(
            boolean backgroundServiceEnabled,
            boolean autoRegistration,
            boolean autoReconnect,
            boolean startOnBoot,
            boolean backgroundCallNotification
        ) {
            this.backgroundServiceEnabled = backgroundServiceEnabled;
            this.autoRegistration = autoRegistration;
            this.autoReconnect = autoReconnect;
            this.startOnBoot = startOnBoot;
            this.backgroundCallNotification = backgroundCallNotification;
        }
    }

    public static boolean isServiceRunning() {
        return serviceRunning;
    }

    public static void saveAccountsJson(Context ctx, String json) {
        if (ctx == null) return;
        try {
            SharedPreferences prefs = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_ACCOUNTS_JSON, json != null ? json : "[]").apply();
        } catch (Exception e) {
            Log.w(TAG, "saveAccountsJson failed: " + e.getMessage());
        }
    }

    public static void saveOptions(Context ctx, ServiceOptions opts) {
        if (ctx == null || opts == null) return;
        try {
            SharedPreferences prefs = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                .putBoolean(KEY_BG_SERVICE, opts.backgroundServiceEnabled)
                .putBoolean(KEY_AUTO_REG, opts.autoRegistration)
                .putBoolean(KEY_AUTO_RECONNECT, opts.autoReconnect)
                .putBoolean(KEY_START_ON_BOOT, opts.startOnBoot)
                .putBoolean(KEY_BG_CALL_NOTIF, opts.backgroundCallNotification)
                .apply();
        } catch (Exception e) {
            Log.w(TAG, "saveOptions failed: " + e.getMessage());
        }
    }

    public static ServiceOptions loadOptions(Context ctx) {
        if (ctx == null) {
            return new ServiceOptions(true, true, true, true, true);
        }
        try {
            SharedPreferences prefs = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            return new ServiceOptions(
                prefs.getBoolean(KEY_BG_SERVICE, true),
                prefs.getBoolean(KEY_AUTO_REG, true),
                prefs.getBoolean(KEY_AUTO_RECONNECT, true),
                prefs.getBoolean(KEY_START_ON_BOOT, true),
                prefs.getBoolean(KEY_BG_CALL_NOTIF, true)
            );
        } catch (Exception ignored) {
            return new ServiceOptions(true, true, true, true, true);
        }
    }

    public static void saveDiagnostic(Context ctx, String status, long lastRegMs, String lastError) {
        if (ctx == null) return;
        try {
            SharedPreferences prefs = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            SharedPreferences.Editor ed = prefs.edit();
            if (status != null) ed.putString(KEY_LAST_STATUS, status);
            if (lastRegMs > 0L) ed.putLong(KEY_LAST_REG_MS, lastRegMs);
            if (lastError != null) ed.putString(KEY_LAST_ERROR, lastError);
            else if ("registered".equals(status)) ed.putString(KEY_LAST_ERROR, "");
            ed.apply();
        } catch (Exception ignored) {
        }
    }

    public static long loadLastRegisteredMs(Context ctx) {
        if (ctx == null) return 0L;
        try {
            return ctx.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getLong(KEY_LAST_REG_MS, 0L);
        } catch (Exception ignored) {
            return 0L;
        }
    }

    public static String loadLastError(Context ctx) {
        if (ctx == null) return "";
        try {
            return ctx.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_LAST_ERROR, "");
        } catch (Exception ignored) {
            return "";
        }
    }

    public static String loadLastStatus(Context ctx) {
        if (ctx == null) return "stopped";
        try {
            return ctx.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_LAST_STATUS, "stopped");
        } catch (Exception ignored) {
            return "stopped";
        }
    }

    public static List<ProDialerSipEngine.SipAccountConfig> loadAccounts(Context ctx) {
        List<ProDialerSipEngine.SipAccountConfig> configs = new ArrayList<>();
        if (ctx == null) return configs;
        try {
            SharedPreferences prefs = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_ACCOUNTS_JSON, "[]");
            JSONArray arr = new JSONArray(raw != null ? raw : "[]");
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj == null) continue;
                if (!obj.optBoolean("enabled", true)) continue;
                String host = obj.optString("host", "").trim();
                String domain = obj.optString("domain", host).trim();
                if (host.isEmpty()) host = domain;
                String username = obj.optString("username", "").trim();
                if (host.isEmpty() || username.isEmpty()) continue;
                configs.add(new ProDialerSipEngine.SipAccountConfig(
                    obj.optString("id", ""),
                    obj.optString("name", "SIP"),
                    obj.optString("shortLabel", "SIP"),
                    host,
                    domain,
                    obj.optInt("port", 5060),
                    obj.optString("transport", "UDP"),
                    username,
                    obj.optString("authUsername", ""),
                    obj.optString("password", ""),
                    obj.optString("callMode", "both"),
                    obj.optString("stunServer", ""),
                    obj.optString("turnServer", ""),
                    obj.optString("turnUsername", ""),
                    obj.optString("turnPassword", "")
                ));
            }
        } catch (Exception e) {
            Log.w(TAG, "loadAccounts failed: " + e.getMessage());
        }
        return configs;
    }

    public static boolean hasSavedAccounts(Context ctx) {
        return !loadAccounts(ctx).isEmpty();
    }

    public static void syncServiceState(Context ctx, boolean shouldRun) {
        if (ctx == null) return;
        Context app = ctx.getApplicationContext();
        ServiceOptions opts = loadOptions(app);
        boolean effectiveRun = shouldRun && opts.backgroundServiceEnabled && hasSavedAccounts(app);
        Intent intent = new Intent(app, ProDialerSipKeepAliveService.class);
        try {
            if (effectiveRun) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    app.startForegroundService(intent);
                } else {
                    app.startService(intent);
                }
            } else {
                cancelKeepAliveAlarm(app);
                app.stopService(intent);
            }
        } catch (Exception e) {
            Log.w(TAG, "syncServiceState failed: " + e.getMessage());
        }
    }

    public static void scheduleKeepAliveAlarm(Context ctx, long delayMs) {
        if (ctx == null) return;
        try {
            Context app = ctx.getApplicationContext();
            ServiceOptions opts = loadOptions(app);
            if (!opts.backgroundServiceEnabled || !hasSavedAccounts(app)) {
                cancelKeepAliveAlarm(app);
                return;
            }
            AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(app, ProDialerBootReceiver.class);
            intent.setAction(ProDialerBootReceiver.ACTION_SIP_KEEPALIVE);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(app, ALARM_REQUEST_CODE, intent, flags);
            long triggerAt = SystemClock.elapsedRealtime() + Math.max(2000L, delayMs);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            } else {
                am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
            }
        } catch (Exception e) {
            Log.w(TAG, "scheduleKeepAliveAlarm failed: " + e.getMessage());
        }
    }

    public static void cancelKeepAliveAlarm(Context ctx) {
        if (ctx == null) return;
        try {
            Context app = ctx.getApplicationContext();
            AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(app, ProDialerBootReceiver.class);
            intent.setAction(ProDialerBootReceiver.ACTION_SIP_KEEPALIVE);
            int flags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(app, ALARM_REQUEST_CODE, intent, flags);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        serviceRunning = true;
        ensureChannel();
        acquireWifiLock();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ServiceOptions opts = loadOptions(this);
        List<ProDialerSipEngine.SipAccountConfig> configs = loadAccounts(this);
        if (!opts.backgroundServiceEnabled || configs.isEmpty()) {
            cancelKeepAliveAlarm(this);
            stopSelf();
            return START_NOT_STICKY;
        }

        // Schedule next Doze-safe wake alarm immediately so even an OS kill recovers cleanly
        scheduleKeepAliveAlarm(this, KEEPALIVE_INTERVAL_MS);
        startForegroundSafe(configs.size());
        serviceRunning = true;

        try {
            ProDialerSipEngine engine = ProDialerSipEngine.getInstance(this);
            engine.updateOptions(opts);
            engine.configureAccounts(configs);
        } catch (Exception e) {
            Log.w(TAG, "configureAccounts in service failed: " + e.getMessage());
            saveDiagnostic(this, "failed", 0L, e.getMessage() != null ? e.getMessage() : "Service startup error");
        }
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        ServiceOptions opts = loadOptions(this);
        if (opts.backgroundServiceEnabled && hasSavedAccounts(this)) {
            scheduleKeepAliveAlarm(this, 2500L);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        serviceRunning = false;
        releaseWifiLock();
        ServiceOptions opts = loadOptions(this);
        if (opts.backgroundServiceEnabled && hasSavedAccounts(this)) {
            scheduleKeepAliveAlarm(this, 5000L);
        } else {
            cancelKeepAliveAlarm(this);
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "SIP Background Service",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Keeps SIP accounts registered and ready for incoming calls");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        } catch (Exception ignored) {
        }
    }

    private void startForegroundSafe(int accountCount) {
        try {
            ensureChannel();
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(this, 5001, openIntent, piFlags);

            String text = accountCount == 1
                ? "1 SIP account listening for incoming calls"
                : accountCount + " SIP accounts listening for incoming calls";

            Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_phone_call)
                .setColor(Color.parseColor("#2563EB"))
                .setContentTitle("ProDialer SIP Ready")
                .setContentText(text)
                .setOngoing(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(pi)
                .build();

            if (Build.VERSION.SDK_INT >= 34) {
                // Use specialUse for persistent idle SIP listening; safely handle restricted OEMs
                try {
                    startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                    return;
                } catch (Exception e) {
                    Log.w(TAG, "specialUse FGS fallback: " + e.getMessage());
                }
            }
            startForeground(NOTIFICATION_ID, notif);
        } catch (Exception e) {
            Log.w(TAG, "startForegroundSafe failed: " + e.getMessage());
        }
    }

    @SuppressWarnings("deprecation")
    private void acquireWifiLock() {
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm == null) return;
            int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
            wifiLock = wm.createWifiLock(mode, "prodialer:sip_keepalive");
            wifiLock.setReferenceCounted(false);
            wifiLock.acquire();
        } catch (Exception ignored) {
        }
    }

    private void releaseWifiLock() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {
        }
        wifiLock = null;
    }
}
