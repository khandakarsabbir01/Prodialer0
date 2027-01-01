package com.prodialer;

import android.Manifest;
import android.app.Activity;
import android.app.role.RoleManager;
import android.content.ClipboardManager;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.ContentProviderOperation;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.CallLog;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.content.pm.ResolveInfo;
import android.telecom.PhoneAccount;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.telephony.SmsManager;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

@CapacitorPlugin(
    name = "ProDialerNative",
    permissions = {
        @Permission(
            alias = "contacts",
            strings = {
                Manifest.permission.READ_CONTACTS,
                Manifest.permission.WRITE_CONTACTS
            }
        ),
        @Permission(
            alias = "callLog",
            strings = {
                Manifest.permission.READ_CALL_LOG
            }
        ),
        @Permission(
            alias = "phone",
            strings = {
                Manifest.permission.CALL_PHONE,
                Manifest.permission.READ_PHONE_STATE
            }
        ),
        @Permission(
            alias = "sms",
            strings = {
                Manifest.permission.SEND_SMS,
                Manifest.permission.READ_SMS
            }
        ),
        @Permission(
            alias = "microphone",
            strings = {
                Manifest.permission.RECORD_AUDIO
            }
        ),
        @Permission(
            alias = "notifications",
            strings = {
                Manifest.permission.POST_NOTIFICATIONS
            }
        ),
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT
            }
        )
    }
)
public class ProDialerNativePlugin extends Plugin {
    private static final String SIP_CHANNEL_ID = "prodialer_sip_status";
    private static final int SIP_NOTIFICATION_ID = 1001;
    private final ExecutorService sipExecutor = Executors.newCachedThreadPool();
    private Ringtone activeRingtone = null;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable stopRingtoneRunnable = null;

    @Override
    public void load() {
        super.load();
        ProDialerInCallService.setListener(this::emitNativeCallSnapshot);
        Context ctx = getContext();
        if (ctx != null) {
            ProDialerSipEngine engine = ProDialerSipEngine.getInstance(ctx);
            engine.setListener(new ProDialerSipEngine.EngineListener() {
                @Override
                public void onSipRegistrationChanged(ProDialerSipEngine.RegistrationEvent event) {
                    JSObject obj = new JSObject();
                    obj.put("accountId", event.accountId);
                    obj.put("status", event.status);
                    obj.put("latencyMs", event.latencyMs);
                    obj.put("statusCode", event.statusCode);
                    if (event.error != null) obj.put("error", event.error);
                    notifyListeners("sipRegistrationState", obj, true);
                }

                @Override
                public void onSipCallStateChanged(ProDialerSipEngine.SipCallSnapshot snap) {
                    if (snap != null && !snap.active && getActivity() instanceof MainActivity) {
                        ((MainActivity) getActivity()).applyCallWakeFlags(null);
                    }
                    notifyListeners("nativeCallState", sipSnapshotToJs(snap), true);
                }
            });

            ProDialerUpdater updater = ProDialerUpdater.getInstance(ctx);
            updater.setProgressListener(payload -> {
                try {
                    notifyListeners("appUpdateProgress", JSObject.fromJSONObject(payload), true);
                } catch (Exception ignored) {
                }
            });
            updater.syncBackgroundJob(
                updater.isAutoCheckEnabled(),
                updater.isAutoDownloadWifiEnabled(),
                updater.isAllowMobileDataEnabled()
            );
        }
    }

    @Override
    protected void handleOnDestroy() {
        ProDialerInCallService.setListener(null);
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        if (engine != null) engine.setListener(null);
        Context ctx = getContext();
        if (ctx != null) {
            ProDialerUpdater.getInstance(ctx).setProgressListener(null);
        }
        super.handleOnDestroy();
    }

    private JSObject snapshotToJs(ProDialerInCallService.CallSnapshot snap) {
        JSObject obj = new JSObject();
        if (snap == null) {
            obj.put("active", false);
            obj.put("phase", "ended");
            return obj;
        }
        obj.put("active", snap.active);
        obj.put("callId", snap.callId != null ? snap.callId : "");
        obj.put("accountKind", "sim");
        obj.put("accountId", "sim-1");
        obj.put("accountLabel", "SIM Call");
        obj.put("phase", snap.phase != null ? snap.phase : "ended");
        obj.put("direction", snap.direction != null ? snap.direction : "incoming");
        obj.put("number", snap.number != null ? snap.number : "");
        obj.put("displayName", snap.displayName != null ? snap.displayName : "");
        obj.put("ringStartedAt", snap.ringStartedAt);
        obj.put("startedAt", snap.startedAt);
        obj.put("muted", snap.muted);
        obj.put("speaker", snap.speaker);
        obj.put("bluetooth", snap.bluetooth);
        obj.put("bluetoothAvailable", snap.bluetoothAvailable);
        obj.put("hold", snap.hold);
        return obj;
    }

    private JSObject sipSnapshotToJs(ProDialerSipEngine.SipCallSnapshot snap) {
        JSObject obj = new JSObject();
        if (snap == null) {
            obj.put("active", false);
            obj.put("phase", "ended");
            return obj;
        }
        obj.put("active", snap.active);
        obj.put("callId", snap.callId != null ? snap.callId : "");
        obj.put("accountKind", "sip");
        obj.put("accountId", snap.accountId != null ? snap.accountId : "");
        obj.put("accountLabel", snap.accountLabel != null ? snap.accountLabel : "SIP");
        obj.put("phase", snap.phase != null ? snap.phase : "ended");
        obj.put("direction", snap.direction != null ? snap.direction : "outgoing");
        obj.put("number", snap.number != null ? snap.number : "");
        obj.put("displayName", snap.displayName != null ? snap.displayName : "");
        obj.put("ringStartedAt", snap.ringStartedAt);
        obj.put("startedAt", snap.startedAt);
        obj.put("muted", snap.muted);
        obj.put("speaker", snap.speaker);
        obj.put("bluetooth", snap.bluetooth);
        obj.put("bluetoothAvailable", snap.bluetoothAvailable);
        obj.put("hold", snap.hold);
        if (snap.error != null && !snap.error.isEmpty()) {
            obj.put("error", snap.error);
        }
        obj.put("txPackets", snap.txPackets);
        obj.put("rxPackets", snap.rxPackets);
        obj.put("codec", snap.codec != null ? snap.codec : "");
        obj.put("natMode", snap.natMode != null ? snap.natMode : "local");
        obj.put("algDetected", snap.algDetected);
        obj.put("audioState", snap.audioState != null ? snap.audioState : "connecting");
        if (snap.failureReason != null && !snap.failureReason.isEmpty()) {
            obj.put("failureReason", snap.failureReason);
        }
        obj.put("audioRoute", snap.audioRoute != null ? snap.audioRoute : "earpiece");
        obj.put("rtpLocalEndpoint", snap.rtpLocalEndpoint != null ? snap.rtpLocalEndpoint : "");
        obj.put("rtpRemoteEndpoint", snap.rtpRemoteEndpoint != null ? snap.rtpRemoteEndpoint : "");
        obj.put("micReady", snap.micReady);
        obj.put("speakerReady", snap.speakerReady);
        return obj;
    }

    private void emitNativeCallSnapshot(ProDialerInCallService.CallSnapshot snap) {
        if (snap != null && !snap.active && getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).applyCallWakeFlags(null);
        }
        notifyListeners("nativeCallState", snapshotToJs(snap), true);
    }

    private boolean hasPerm(String permission) {
        Context ctx = getContext();
        if (ctx == null) return false;
        return ContextCompat.checkSelfPermission(ctx, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasNotificationPerm() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true;
        return hasPerm(Manifest.permission.POST_NOTIFICATIONS);
    }

    private boolean isBatteryUnrestricted() {
        Context ctx = getContext();
        if (ctx == null) return false;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    private boolean canDrawOverlaysSafe() {
        Context ctx = getContext();
        if (ctx == null) return false;
        try {
            return Settings.canDrawOverlays(ctx);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isDefaultDialerInternal() {
        Context ctx = getContext();
        if (ctx == null) return false;
        TelecomManager tm = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
        if (tm == null) return false;
        try {
            String pkg = tm.getDefaultDialerPackage();
            return ctx.getPackageName().equals(pkg);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean canUseFullScreenIntentSafe() {
        Context ctx = getContext();
        if (ctx == null) return false;
        if (Build.VERSION.SDK_INT >= 34) {
            try {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                return nm != null && nm.canUseFullScreenIntent();
            } catch (Exception ignored) {
                return false;
            }
        }
        return true;
    }

    private JSObject buildStatusObject() {
        JSObject res = new JSObject();
        res.put("contacts", hasPerm(Manifest.permission.READ_CONTACTS));
        res.put("writeContacts", hasPerm(Manifest.permission.WRITE_CONTACTS));
        res.put("callLog", hasPerm(Manifest.permission.READ_CALL_LOG));
        res.put("phone", hasPerm(Manifest.permission.CALL_PHONE) && hasPerm(Manifest.permission.READ_PHONE_STATE));
        res.put("callPhone", hasPerm(Manifest.permission.CALL_PHONE));
        res.put("readPhoneState", hasPerm(Manifest.permission.READ_PHONE_STATE));
        res.put("sms", hasPerm(Manifest.permission.SEND_SMS));
        res.put("microphone", hasPerm(Manifest.permission.RECORD_AUDIO));
        res.put("notifications", hasNotificationPerm());
        res.put("batteryUnrestricted", isBatteryUnrestricted());
        res.put("overlayPopups", canDrawOverlaysSafe());
        res.put("fullScreenIntent", canUseFullScreenIntentSafe());
        res.put("isDefaultDialer", isDefaultDialerInternal());
        return res;
    }

    private String normalizeDigits(String value) {
        if (value == null) return "";
        return value.replaceAll("[^0-9+]", "");
    }

    private String toIsoUtc(long millis) {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date(millis));
    }

    private boolean tryStartActivity(Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void getDeviceInfo(PluginCall call) {
        String manufacturer = Build.MANUFACTURER != null ? Build.MANUFACTURER : "Android";
        String model = Build.MODEL != null ? Build.MODEL : "Phone";
        String lowerMfr = manufacturer.toLowerCase(Locale.US);
        boolean isMiui = lowerMfr.contains("xiaomi") || lowerMfr.contains("redmi") || lowerMfr.contains("poco");
        String osLabel;
        if (isMiui) {
            osLabel = "MIUI / HyperOS";
        } else if (lowerMfr.contains("oppo") || lowerMfr.contains("realme") || lowerMfr.contains("oneplus")) {
            osLabel = "ColorOS / OxygenOS";
        } else if (lowerMfr.contains("vivo") || lowerMfr.contains("iqoo")) {
            osLabel = "FuntouchOS / OriginOS";
        } else if (lowerMfr.contains("samsung")) {
            osLabel = "One UI";
        } else {
            osLabel = "Android " + Build.VERSION.RELEASE;
        }

        JSObject res = new JSObject();
        res.put("manufacturer", manufacturer);
        res.put("model", model);
        res.put("sdkInt", Build.VERSION.SDK_INT);
        res.put("isMiui", isMiui);
        res.put("osLabel", osLabel);
        call.resolve(res);
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void checkAndRequestPermissions(PluginCall call) {
        boolean coreGranted =
            hasPerm(Manifest.permission.READ_CONTACTS) &&
            hasPerm(Manifest.permission.WRITE_CONTACTS) &&
            hasPerm(Manifest.permission.READ_CALL_LOG) &&
            hasPerm(Manifest.permission.CALL_PHONE) &&
            hasPerm(Manifest.permission.READ_PHONE_STATE) &&
            hasPerm(Manifest.permission.SEND_SMS) &&
            hasPerm(Manifest.permission.RECORD_AUDIO);

        if (coreGranted) {
            if (!hasNotificationPerm() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                requestPermissionForAlias("notifications", call, "notificationsCallback");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                && !hasPerm(Manifest.permission.BLUETOOTH_CONNECT)) {
                requestPermissionForAlias("bluetooth", call, "bluetoothCallback");
                return;
            }
            call.resolve(buildStatusObject());
            return;
        }

        requestPermissionForAliases(
            new String[]{"contacts", "callLog", "phone", "sms", "microphone"},
            call,
            "permissionsCallback"
        );
    }

    @PermissionCallback
    private void permissionsCallback(PluginCall call) {
        if (!hasNotificationPerm() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAlias("notifications", call, "notificationsCallback");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && !hasPerm(Manifest.permission.BLUETOOTH_CONNECT)) {
            requestPermissionForAlias("bluetooth", call, "bluetoothCallback");
            return;
        }
        call.resolve(buildStatusObject());
    }

    @PermissionCallback
    private void notificationsCallback(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && !hasPerm(Manifest.permission.BLUETOOTH_CONNECT)) {
            requestPermissionForAlias("bluetooth", call, "bluetoothCallback");
            return;
        }
        call.resolve(buildStatusObject());
    }

    @PermissionCallback
    private void bluetoothCallback(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void requestBatteryOptimization(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        boolean opened = false;
        if (!isBatteryUnrestricted()) {
            Intent direct = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            direct.setData(Uri.parse("package:" + pkg));
            opened = tryStartActivity(direct);
            if (!opened) {
                opened = tryStartActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            }
            if (!opened) {
                Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appInfo.setData(Uri.fromParts("package", pkg, null));
                opened = tryStartActivity(appInfo);
            }
        }
        JSObject res = new JSObject();
        res.put("opened", opened);
        res.put("batteryUnrestricted", isBatteryUnrestricted());
        call.resolve(res);
    }

    @PluginMethod
    public void openAutostartSettings(PluginCall call) {
        String pkg = getContext().getPackageName();
        Intent[] candidates = new Intent[]{
            new Intent().setComponent(new ComponentName(
                "com.miui.securitycenter",
                "com.miui.permcenter.autostart.AutoStartManagementActivity"
            )),
            new Intent("miui.intent.action.OP_AUTO_START").addCategory(Intent.CATEGORY_DEFAULT),
            new Intent().setComponent(new ComponentName(
                "com.coloros.safecenter",
                "com.coloros.safecenter.permission.startup.StartupAppListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.oplus.safecenter",
                "com.oplus.safecenter.permission.startup.StartupAppListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.vivo.permissionmanager",
                "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.huawei.systemmanager",
                "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"
            )),
            new Intent().setComponent(new ComponentName(
                "com.oneplus.security",
                "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"
            ))
        };

        boolean opened = false;
        for (Intent candidate : candidates) {
            if (tryStartActivity(candidate)) {
                opened = true;
                break;
            }
        }

        if (!opened) {
            Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            appInfo.setData(Uri.fromParts("package", pkg, null));
            opened = tryStartActivity(appInfo);
        }

        JSObject res = new JSObject();
        res.put("opened", opened);
        call.resolve(res);
    }

    @PluginMethod
    public void openOverlayAndLockScreenSettings(PluginCall call) {
        String pkg = getContext().getPackageName();
        boolean opened = false;

        // Android 14+ (API 34+): Full-screen incoming call permission is required to pop up full-screen
        if (Build.VERSION.SDK_INT >= 34 && !canUseFullScreenIntentSafe()) {
            Intent fsi = new Intent(
                Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                Uri.parse("package:" + pkg)
            );
            opened = tryStartActivity(fsi);
        }

        // First try Xiaomi/MIUI/HyperOS permission editor (has Lock Screen & Background Pop-ups toggles)
        String mfr = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase(Locale.US) : "";
        if (!opened && !canDrawOverlaysSafe()) {
            Intent overlay = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + pkg)
            );
            opened = tryStartActivity(overlay);
        }

        if (!opened && (mfr.contains("xiaomi") || mfr.contains("redmi") || mfr.contains("poco"))) {
            Intent miui = new Intent("miui.intent.action.APP_PERM_EDITOR");
            miui.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity");
            miui.putExtra("extra_pkgname", pkg);
            opened = tryStartActivity(miui);
        }

        if (!opened) {
            Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            appInfo.setData(Uri.fromParts("package", pkg, null));
            opened = tryStartActivity(appInfo);
        }

        JSObject res = new JSObject();
        res.put("opened", opened);
        res.put("overlayPopups", canDrawOverlaysSafe());
        res.put("fullScreenIntent", canUseFullScreenIntentSafe());
        call.resolve(res);
    }

    @PluginMethod
    public void getDeviceContacts(PluginCall call) {
        if (!hasPerm(Manifest.permission.READ_CONTACTS)) {
            JSObject res = new JSObject();
            res.put("contacts", new JSArray());
            res.put("permissionDenied", true);
            call.resolve(res);
            return;
        }

        Context ctx = getContext();
        ContentResolver resolver = ctx.getContentResolver();
        JSArray list = new JSArray();
        Set<String> seenKeys = new HashSet<>();

        String[] projection = new String[]{
            ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.STARRED
        };

        Cursor cursor = null;
        try {
            cursor = resolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                projection,
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE NOCASE ASC"
            );

            if (cursor != null) {
                int idIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.CONTACT_ID);
                int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                int starIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.STARRED);

                int limit = 2000;
                while (cursor.moveToNext() && list.length() < limit) {
                    String rawNumber = numIdx >= 0 ? cursor.getString(numIdx) : null;
                    if (rawNumber == null || rawNumber.trim().isEmpty()) continue;

                    String contactId = idIdx >= 0 ? cursor.getString(idIdx) : String.valueOf(list.length());
                    String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                    if (name == null || name.trim().isEmpty()) {
                        name = rawNumber.trim();
                    }
                    int starred = starIdx >= 0 ? cursor.getInt(starIdx) : 0;

                    String norm = normalizeDigits(rawNumber);
                    String dedupeKey = name.trim().toLowerCase(Locale.US) + "|" + norm;
                    if (norm.isEmpty() || seenKeys.contains(dedupeKey)) continue;
                    seenKeys.add(dedupeKey);

                    JSObject item = new JSObject();
                    item.put("id", "dev-" + contactId + "-" + Math.abs(norm.hashCode()));
                    item.put("name", name.trim());
                    item.put("phone", rawNumber.trim());
                    item.put("favorite", starred == 1);
                    item.put("syncedFromDevice", true);
                    item.put("createdAt", toIsoUtc(System.currentTimeMillis()));
                    list.put(item);
                }
            }
        } catch (Exception e) {
            JSObject err = new JSObject();
            err.put("contacts", new JSArray());
            err.put("error", e.getMessage());
            call.resolve(err);
            return;
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }

        JSObject res = new JSObject();
        res.put("contacts", list);
        res.put("permissionDenied", false);
        call.resolve(res);
    }

    @PluginMethod
    public void addDeviceContact(PluginCall call) {
        if (!hasPerm(Manifest.permission.WRITE_CONTACTS)) {
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("permissionDenied", true);
            call.resolve(res);
            return;
        }

        String name = call.getString("name", "").trim();
        String phone = call.getString("phone", "").trim();
        String email = call.getString("email", "").trim();
        String company = call.getString("company", "").trim();

        if (name.isEmpty() || phone.isEmpty()) {
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("error", "Name and phone are required");
            call.resolve(res);
            return;
        }

        ArrayList<ContentProviderOperation> ops = new ArrayList<>();
        ops.add(ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
            .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, null)
            .withValue(ContactsContract.RawContacts.ACCOUNT_NAME, null)
            .build());

        ops.add(ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
            .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
            .withValue(ContactsContract.Data.MIMETYPE, ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE)
            .withValue(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, name)
            .build());

        ops.add(ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
            .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
            .withValue(ContactsContract.Data.MIMETYPE, ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE)
            .withValue(ContactsContract.CommonDataKinds.Phone.NUMBER, phone)
            .withValue(ContactsContract.CommonDataKinds.Phone.TYPE, ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE)
            .build());

        if (!email.isEmpty()) {
            ops.add(ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                .withValue(ContactsContract.Data.MIMETYPE, ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE)
                .withValue(ContactsContract.CommonDataKinds.Email.DATA, email)
                .withValue(ContactsContract.CommonDataKinds.Email.TYPE, ContactsContract.CommonDataKinds.Email.TYPE_WORK)
                .build());
        }

        if (!company.isEmpty()) {
            ops.add(ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                .withValue(ContactsContract.Data.MIMETYPE, ContactsContract.CommonDataKinds.Organization.CONTENT_ITEM_TYPE)
                .withValue(ContactsContract.CommonDataKinds.Organization.COMPANY, company)
                .withValue(ContactsContract.CommonDataKinds.Organization.TYPE, ContactsContract.CommonDataKinds.Organization.TYPE_WORK)
                .build());
        }

        try {
            getContext().getContentResolver().applyBatch(ContactsContract.AUTHORITY, ops);
            JSObject res = new JSObject();
            res.put("saved", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void getDeviceCallLog(PluginCall call) {
        if (!hasPerm(Manifest.permission.READ_CALL_LOG)) {
            JSObject res = new JSObject();
            res.put("records", new JSArray());
            res.put("permissionDenied", true);
            call.resolve(res);
            return;
        }

        Context ctx = getContext();
        ContentResolver resolver = ctx.getContentResolver();
        JSArray list = new JSArray();

        String[] projection = new String[]{
            CallLog.Calls._ID,
            CallLog.Calls.CACHED_NAME,
            CallLog.Calls.NUMBER,
            CallLog.Calls.TYPE,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION,
            CallLog.Calls.PHONE_ACCOUNT_ID
        };

        Cursor cursor = null;
        try {
            cursor = resolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                CallLog.Calls.DATE + " DESC"
            );

            if (cursor != null) {
                int idIdx = cursor.getColumnIndex(CallLog.Calls._ID);
                int nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME);
                int numIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER);
                int typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE);
                int dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE);
                int durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION);
                int accIdx = cursor.getColumnIndex(CallLog.Calls.PHONE_ACCOUNT_ID);

                // Load ALL call logs stored on the phone (no artificial cap)
                while (cursor.moveToNext()) {
                    String id = idIdx >= 0 ? cursor.getString(idIdx) : String.valueOf(list.length());
                    String number = numIdx >= 0 ? cursor.getString(numIdx) : "";
                    if (number == null || number.trim().isEmpty()) {
                        number = "Unknown";
                    }
                    String cachedName = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                    String callerName = (cachedName != null && !cachedName.trim().isEmpty())
                        ? cachedName.trim()
                        : number.trim();

                    int callTypeInt = typeIdx >= 0 ? cursor.getInt(typeIdx) : CallLog.Calls.INCOMING_TYPE;
                    String callType;
                    if (callTypeInt == CallLog.Calls.OUTGOING_TYPE) {
                        callType = "outgoing";
                    } else if (callTypeInt == CallLog.Calls.MISSED_TYPE) {
                        callType = "missed";
                    } else if (callTypeInt == CallLog.Calls.REJECTED_TYPE || callTypeInt == CallLog.Calls.BLOCKED_TYPE) {
                        callType = "rejected";
                    } else {
                        callType = "incoming";
                    }

                    long dateMs = dateIdx >= 0 ? cursor.getLong(dateIdx) : System.currentTimeMillis();
                    int durationSec = durIdx >= 0 ? cursor.getInt(durIdx) : 0;
                    String phoneAccountId = accIdx >= 0 ? cursor.getString(accIdx) : "";

                    String simId = "sim-1";
                    String simLabel = "SIM 1";
                    if (phoneAccountId != null && (phoneAccountId.endsWith("2") || phoneAccountId.toLowerCase(Locale.US).contains("sim2"))) {
                        simId = "sim-2";
                        simLabel = "SIM 2";
                    }

                    JSObject rec = new JSObject();
                    rec.put("id", "log-" + id);
                    rec.put("callerName", callerName);
                    rec.put("phoneNumber", number.trim());
                    rec.put("type", callType);
                    rec.put("timestamp", toIsoUtc(dateMs));
                    rec.put("durationSec", Math.max(0, durationSec));
                    rec.put("accountId", simId);
                    rec.put("accountLabel", simLabel);
                    rec.put("accountKind", "sim");
                    list.put(rec);
                }
            }
        } catch (Exception e) {
            JSObject err = new JSObject();
            err.put("records", new JSArray());
            err.put("error", e.getMessage());
            call.resolve(err);
            return;
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }

        JSObject res = new JSObject();
        res.put("records", list);
        res.put("permissionDenied", false);
        call.resolve(res);
    }

    @PluginMethod
    public void getSimCards(PluginCall call) {
        JSArray sims = new JSArray();
        if (!hasPerm(Manifest.permission.READ_PHONE_STATE)) {
            JSObject res = new JSObject();
            res.put("sims", sims);
            res.put("permissionDenied", true);
            call.resolve(res);
            return;
        }

        Context ctx = getContext();
        try {
            SubscriptionManager sm = (SubscriptionManager) ctx.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
            if (sm != null) {
                List<SubscriptionInfo> list = sm.getActiveSubscriptionInfoList();
                if (list != null) {
                    for (SubscriptionInfo info : list) {
                        int slot = info.getSimSlotIndex();
                        CharSequence carrierCs = info.getCarrierName();
                        CharSequence displayCs = info.getDisplayName();
                        String carrier = carrierCs != null && carrierCs.length() > 0
                            ? carrierCs.toString()
                            : (displayCs != null ? displayCs.toString() : "SIM " + (slot + 1));
                        String number = "";
                        try {
                            number = info.getNumber() != null ? info.getNumber() : "";
                        } catch (Exception ignored) {
                        }

                        JSObject sim = new JSObject();
                        sim.put("id", "sim-" + (slot + 1));
                        sim.put("slot", slot + 1);
                        sim.put("subscriptionId", info.getSubscriptionId());
                        sim.put("label", "SIM " + (slot + 1));
                        sim.put("carrier", carrier);
                        sim.put("number", number);
                        sim.put("signalStrength", 4);
                        sim.put("enabled", true);
                        sims.put(sim);
                    }
                }
            }
        } catch (Exception ignored) {
        }

        JSObject res = new JSObject();
        res.put("sims", sims);
        res.put("permissionDenied", false);
        call.resolve(res);
    }

    @PluginMethod
    public void placeCall(PluginCall call) {
        String rawNumber = call.getString("number", "").trim();
        int simSlot = call.getInt("simSlot", 1);
        if (rawNumber.isEmpty()) {
            JSObject res = new JSObject();
            res.put("placed", false);
            res.put("error", "Empty phone number");
            call.resolve(res);
            return;
        }

        Uri uri = Uri.parse("tel:" + Uri.encode(rawNumber));
        Context ctx = getContext();

        try {
            if (hasPerm(Manifest.permission.CALL_PHONE)) {
                boolean placedWithTelecom = false;
                if (hasPerm(Manifest.permission.READ_PHONE_STATE)) {
                    try {
                        TelecomManager tm = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
                        if (tm != null) {
                            List<PhoneAccountHandle> accounts = tm.getCallCapablePhoneAccounts();
                            int idx = simSlot - 1;
                            if (accounts != null && idx >= 0 && idx < accounts.size()) {
                                Bundle extras = new Bundle();
                                extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, accounts.get(idx));
                                tm.placeCall(uri, extras);
                                placedWithTelecom = true;
                            }
                        }
                    } catch (SecurityException ignored) {
                    }
                }

                if (!placedWithTelecom) {
                    Intent callIntent = new Intent(Intent.ACTION_CALL, uri);
                    callIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(callIntent);
                }

                JSObject res = new JSObject();
                res.put("placed", true);
                res.put("mode", "direct");
                call.resolve(res);
                return;
            }

            Intent dialIntent = new Intent(Intent.ACTION_DIAL, uri);
            dialIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(dialIntent);

            JSObject res = new JSObject();
            res.put("placed", true);
            res.put("mode", "dialer");
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("placed", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void sendSms(PluginCall call) {
        String number = call.getString("number", "").trim();
        String body = call.getString("body", "").trim();
        int simSlot = call.getInt("simSlot", 1);

        if (number.isEmpty() || body.isEmpty()) {
            JSObject res = new JSObject();
            res.put("sent", false);
            res.put("error", "Number and message body required");
            call.resolve(res);
            return;
        }

        Context ctx = getContext();
        try {
            if (hasPerm(Manifest.permission.SEND_SMS)) {
                SmsManager smsManager = null;
                if (hasPerm(Manifest.permission.READ_PHONE_STATE)) {
                    try {
                        SubscriptionManager sm = (SubscriptionManager) ctx.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
                        if (sm != null) {
                            List<SubscriptionInfo> list = sm.getActiveSubscriptionInfoList();
                            if (list != null) {
                                for (SubscriptionInfo info : list) {
                                    if (info.getSimSlotIndex() + 1 == simSlot) {
                                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                            smsManager = ctx.getSystemService(SmsManager.class)
                                                .createForSubscriptionId(info.getSubscriptionId());
                                        } else {
                                            smsManager = SmsManager.getSmsManagerForSubscriptionId(info.getSubscriptionId());
                                        }
                                        break;
                                    }
                                }
                            }
                        }
                    } catch (Exception ignored) {
                    }
                }

                if (smsManager == null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        smsManager = ctx.getSystemService(SmsManager.class);
                    } else {
                        smsManager = SmsManager.getDefault();
                    }
                }

                if (smsManager != null) {
                    ArrayList<String> parts = smsManager.divideMessage(body);
                    smsManager.sendMultipartTextMessage(number, null, parts, null, null);
                    JSObject res = new JSObject();
                    res.put("sent", true);
                    res.put("mode", "direct");
                    call.resolve(res);
                    return;
                }
            }

            Intent smsIntent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(number)));
            smsIntent.putExtra("sms_body", body);
            smsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(smsIntent);

            JSObject res = new JSObject();
            res.put("sent", true);
            res.put("mode", "composer");
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("sent", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openExternalApp(PluginCall call) {
        String url = call.getString("url", "").trim();
        String packageName = call.getString("packageName", "").trim();
        Context ctx = getContext();

        if (url.isEmpty()) {
            JSObject res = new JSObject();
            res.put("opened", false);
            call.resolve(res);
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (!packageName.isEmpty()) {
                intent.setPackage(packageName);
                try {
                    ctx.startActivity(intent);
                    JSObject res = new JSObject();
                    res.put("opened", true);
                    call.resolve(res);
                    return;
                } catch (Exception ignored) {
                    intent.setPackage(null);
                }
            }
            ctx.startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("opened", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", ctx.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("opened", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openDefaultDialerPrompt(PluginCall call) {
        Activity activity = getActivity();
        Context ctx = getContext();
        if (activity == null || ctx == null) {
            JSObject res = new JSObject();
            res.put("isDefaultDialer", false);
            res.put("opened", false);
            call.resolve(res);
            return;
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                RoleManager rm = (RoleManager) ctx.getSystemService(Context.ROLE_SERVICE);
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_DIALER)) {
                    if (!rm.isRoleHeld(RoleManager.ROLE_DIALER)) {
                        Intent intent = rm.createRequestRoleIntent(RoleManager.ROLE_DIALER);
                        activity.startActivityForResult(intent, 4201);
                    }
                    JSObject res = new JSObject();
                    res.put("isDefaultDialer", rm.isRoleHeld(RoleManager.ROLE_DIALER));
                    res.put("opened", true);
                    call.resolve(res);
                    return;
                }
            }
            Intent intent = new Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER);
            intent.putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, ctx.getPackageName());
            activity.startActivity(intent);
            JSObject res = new JSObject();
            res.put("isDefaultDialer", isDefaultDialerInternal());
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("isDefaultDialer", isDefaultDialerInternal());
            res.put("opened", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void getLaunchNumber(PluginCall call) {
        Activity activity = getActivity();
        String number = "";
        if (activity != null && activity.getIntent() != null) {
            Uri data = activity.getIntent().getData();
            if (data != null && "tel".equalsIgnoreCase(data.getScheme())) {
                number = data.getSchemeSpecificPart();
                if (number == null) number = "";
            }
        }
        JSObject res = new JSObject();
        res.put("number", number);
        call.resolve(res);
    }

    @PluginMethod
    public void setSystemBarsTheme(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", true));
        String colorHex = call.getString("backgroundColor", dark ? "#0C1424" : "#FFFFFF");
        int color;
        try {
            color = Color.parseColor(colorHex);
        } catch (Exception e) {
            color = dark ? Color.parseColor("#0C1424") : Color.WHITE;
        }
        final int finalColor = color;
        Activity activity = getActivity();
        if (activity instanceof MainActivity) {
            activity.runOnUiThread(() -> ((MainActivity) activity).applySystemBarAppearance(dark, finalColor));
        }
        JSObject res = new JSObject();
        res.put("applied", true);
        call.resolve(res);
    }

    private String buildSipOptionsPacket(String host, int port, String domain, String user, String transport, String localIp) {
        String safeDomain = (domain == null || domain.trim().isEmpty()) ? host : domain.trim();
        String safeUser = (user == null || user.trim().isEmpty()) ? "prodialer" : user.trim();
        String branch = "z9hG4bK" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String callId = UUID.randomUUID().toString().replace("-", "").substring(0, 16) + "@prodialer";
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String ip = (localIp == null || localIp.isEmpty()) ? "0.0.0.0" : localIp;
        return "OPTIONS sip:" + safeDomain + " SIP/2.0\r\n"
            + "Via: SIP/2.0/" + transport + " " + ip + ":5060;rport;branch=" + branch + "\r\n"
            + "Max-Forwards: 70\r\n"
            + "From: <sip:" + safeUser + "@" + safeDomain + ">;tag=" + tag + "\r\n"
            + "To: <sip:" + safeDomain + ">\r\n"
            + "Call-ID: " + callId + "\r\n"
            + "CSeq: 1 OPTIONS\r\n"
            + "Contact: <sip:" + safeUser + "@" + ip + ":5060;transport=" + transport.toLowerCase(Locale.US) + ">\r\n"
            + "User-Agent: ProDialer-Android/1.0\r\n"
            + "Accept: application/sdp\r\n"
            + "Content-Length: 0\r\n\r\n";
    }

    private int parseSipStatusCode(String firstLine) {
        if (firstLine == null || !firstLine.startsWith("SIP/2.0")) return 0;
        String[] parts = firstLine.trim().split("\\s+");
        if (parts.length >= 2) {
            try {
                return Integer.parseInt(parts[1]);
            } catch (Exception ignored) {
            }
        }
        return 0;
    }

    @PluginMethod
    public void checkSipServer(PluginCall call) {
        String host = call.getString("host", "").trim();
        String domain = call.getString("domain", host).trim();
        String username = call.getString("username", "prodialer").trim();
        String transport = call.getString("transport", "UDP").trim().toUpperCase(Locale.US);
        int port = call.getInt("port", "TLS".equals(transport) ? 5061 : 5060);

        if (host.isEmpty()) {
            JSObject res = new JSObject();
            res.put("reachable", false);
            res.put("sipResponded", false);
            res.put("status", "failed");
            res.put("error", "Missing server hostname");
            call.resolve(res);
            return;
        }

        sipExecutor.execute(() -> {
            long start = System.currentTimeMillis();
            JSObject res = new JSObject();
            try {
                InetAddress addr = InetAddress.getByName(host);
                int timeoutMs = 3500;

                if ("UDP".equals(transport)) {
                    DatagramSocket socket = null;
                    try {
                        socket = new DatagramSocket();
                        socket.setSoTimeout(timeoutMs);
                        String options = buildSipOptionsPacket(host, port, domain, username, "UDP", "0.0.0.0");
                        byte[] sendBuf = options.getBytes(StandardCharsets.UTF_8);
                        DatagramPacket sendPacket = new DatagramPacket(sendBuf, sendBuf.length, addr, port);
                        socket.send(sendPacket);

                        byte[] recvBuf = new byte[2048];
                        DatagramPacket recvPacket = new DatagramPacket(recvBuf, recvBuf.length);
                        socket.receive(recvPacket);
                        long latency = Math.max(1, System.currentTimeMillis() - start);
                        String reply = new String(recvPacket.getData(), 0, recvPacket.getLength(), StandardCharsets.UTF_8);
                        String firstLine = reply.split("\r?\n", 2)[0];
                        int code = parseSipStatusCode(firstLine);

                        res.put("reachable", true);
                        res.put("sipResponded", code > 0);
                        res.put("statusCode", code);
                        res.put("latencyMs", latency);
                        res.put("status", "registered");
                        res.put("error", JSONObject.NULL);
                    } finally {
                        if (socket != null) socket.close();
                    }
                } else if ("TLS".equals(transport)) {
                    Socket rawSocket = null;
                    SSLSocket sslSocket = null;
                    try {
                        rawSocket = new Socket();
                        rawSocket.connect(new InetSocketAddress(addr, port), timeoutMs);
                        rawSocket.setSoTimeout(timeoutMs);
                        SSLSocketFactory factory = (SSLSocketFactory) SSLSocketFactory.getDefault();
                        sslSocket = (SSLSocket) factory.createSocket(rawSocket, host, port, true);
                        sslSocket.startHandshake();
                        long latency = Math.max(1, System.currentTimeMillis() - start);

                        int code = 0;
                        try {
                            OutputStream os = sslSocket.getOutputStream();
                            String options = buildSipOptionsPacket(host, port, domain, username, "TLS", sslSocket.getLocalAddress().getHostAddress());
                            os.write(options.getBytes(StandardCharsets.UTF_8));
                            os.flush();
                            BufferedReader reader = new BufferedReader(new InputStreamReader(sslSocket.getInputStream(), StandardCharsets.UTF_8));
                            String firstLine = reader.readLine();
                            code = parseSipStatusCode(firstLine);
                        } catch (Exception ignored) {
                        }

                        res.put("reachable", true);
                        res.put("sipResponded", code > 0);
                        res.put("statusCode", code);
                        res.put("latencyMs", latency);
                        res.put("status", "registered");
                        res.put("error", JSONObject.NULL);
                    } finally {
                        if (sslSocket != null) {
                            try { sslSocket.close(); } catch (Exception ignored) {}
                        } else if (rawSocket != null) {
                            try { rawSocket.close(); } catch (Exception ignored) {}
                        }
                    }
                } else {
                    Socket socket = null;
                    try {
                        socket = new Socket();
                        socket.connect(new InetSocketAddress(addr, port), timeoutMs);
                        socket.setSoTimeout(timeoutMs);
                        long latency = Math.max(1, System.currentTimeMillis() - start);

                        int code = 0;
                        try {
                            OutputStream os = socket.getOutputStream();
                            String options = buildSipOptionsPacket(host, port, domain, username, "TCP", socket.getLocalAddress().getHostAddress());
                            os.write(options.getBytes(StandardCharsets.UTF_8));
                            os.flush();
                            BufferedReader reader = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
                            String firstLine = reader.readLine();
                            code = parseSipStatusCode(firstLine);
                        } catch (Exception ignored) {
                        }

                        res.put("reachable", true);
                        res.put("sipResponded", code > 0);
                        res.put("statusCode", code);
                        res.put("latencyMs", latency);
                        res.put("status", "registered");
                        res.put("error", JSONObject.NULL);
                    } finally {
                        if (socket != null) {
                            try { socket.close(); } catch (Exception ignored) {}
                        }
                    }
                }
            } catch (java.net.UnknownHostException e) {
                res.put("reachable", false);
                res.put("sipResponded", false);
                res.put("status", "failed");
                res.put("error", "Server down / Host not found");
            } catch (java.net.SocketTimeoutException e) {
                res.put("reachable", false);
                res.put("sipResponded", false);
                res.put("status", "failed");
                res.put("error", "Server down / Timed out");
            } catch (java.net.ConnectException e) {
                res.put("reachable", false);
                res.put("sipResponded", false);
                res.put("status", "failed");
                res.put("error", "Server down / Connection refused");
            } catch (Exception e) {
                String msg = e.getMessage() != null ? e.getMessage() : "Unreachable";
                res.put("reachable", false);
                res.put("sipResponded", false);
                res.put("status", "failed");
                res.put("error", "Server down: " + msg);
            }
            call.resolve(res);
        });
    }

    private String formatModeShort(String mode) {
        if ("incoming_only".equals(mode)) return "RX Only";
        if ("outgoing_only".equals(mode)) return "TX Only";
        return "Both";
    }

    @PluginMethod
    public void updateSipStatusNotification(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            call.resolve();
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                SIP_CHANNEL_ID,
                "SIP Server Status",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Shows which SIP servers are online, offline, or down in the notification shade.");
            channel.setShowBadge(false);
            channel.setSound(null, null);
            channel.enableVibration(false);
            nm.createNotificationChannel(channel);
        }

        JSArray accounts = call.getArray("accounts", new JSArray());
        List<String> onlineNames = new ArrayList<>();
        List<String> downNames = new ArrayList<>();
        StringBuilder details = new StringBuilder();
        int enabledCount = 0;

        try {
            for (int i = 0; i < accounts.length(); i++) {
                JSONObject obj = accounts.optJSONObject(i);
                if (obj == null || !obj.optBoolean("enabled", false)) continue;
                enabledCount++;
                String name = obj.optString("name", "SIP " + (i + 1));
                String status = obj.optString("status", "unregistered");
                String callMode = obj.optString("callMode", "both");
                int latency = obj.optInt("latencyMs", -1);
                String modeLabel = formatModeShort(callMode);

                if (details.length() > 0) details.append("\n");

                if ("registered".equals(status)) {
                    onlineNames.add(name + " (" + modeLabel + ")");
                    details.append("● ").append(name).append(" · Online · ").append(modeLabel);
                    if (latency > 0) details.append(" · ").append(latency).append("ms");
                } else if ("failed".equals(status)) {
                    downNames.add(name);
                    details.append("✖ ").append(name).append(" · Server Down · ").append(modeLabel);
                } else if ("connecting".equals(status) || "registering".equals(status)) {
                    details.append("◐ ").append(name).append(" · Checking... · ").append(modeLabel);
                } else {
                    details.append("○ ").append(name).append(" · Offline · ").append(modeLabel);
                }
            }
        } catch (Exception ignored) {
        }

        if (enabledCount == 0 || !hasNotificationPerm()) {
            nm.cancel(SIP_NOTIFICATION_ID);
            JSObject res = new JSObject();
            res.put("shown", false);
            call.resolve(res);
            return;
        }

        String title;
        if (!onlineNames.isEmpty() && !downNames.isEmpty()) {
            title = "ProDialer · " + onlineNames.size() + " Online · " + downNames.size() + " Down";
        } else if (!onlineNames.isEmpty()) {
            title = "ProDialer · " + onlineNames.size() + " SIP Online";
        } else if (!downNames.isEmpty()) {
            title = "ProDialer · " + downNames.size() + " SIP Server Down";
        } else {
            title = "ProDialer · SIP Offline";
        }

        String summary;
        if (!onlineNames.isEmpty()) {
            summary = "Online: " + String.join(", ", onlineNames);
        } else if (!downNames.isEmpty()) {
            summary = "Down: " + String.join(", ", downNames);
        } else {
            summary = "Tap to check SIP connections";
        }

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(ctx, 0, openIntent, piFlags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, SIP_CHANNEL_ID)
            .setSmallIcon(ctx.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(summary)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(details.toString()))
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setContentIntent(contentIntent);

        try {
            nm.notify(SIP_NOTIFICATION_ID, builder.build());
            JSObject res = new JSObject();
            res.put("shown", true);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("shown", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    private void stopActiveRingtoneInternal() {
        try {
            if (stopRingtoneRunnable != null) {
                mainHandler.removeCallbacks(stopRingtoneRunnable);
                stopRingtoneRunnable = null;
            }
            if (activeRingtone != null) {
                if (activeRingtone.isPlaying()) {
                    activeRingtone.stop();
                }
                activeRingtone = null;
            }
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void getDefaultRingtoneInfo(PluginCall call) {
        Context ctx = getContext();
        JSObject res = new JSObject();
        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            String title = "Phone Default";
            if (uri != null && ctx != null) {
                Ringtone r = RingtoneManager.getRingtone(ctx, uri);
                if (r != null) {
                    String t = r.getTitle(ctx);
                    if (t != null && !t.trim().isEmpty()) title = t.trim();
                }
            }
            res.put("uri", uri != null ? uri.toString() : "");
            res.put("title", title);
        } catch (Exception e) {
            res.put("uri", "");
            res.put("title", "Phone Default");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void pickSystemRingtone(PluginCall call) {
        try {
            String currentUriStr = call.getString("currentUri", "").trim();
            Uri existing = !currentUriStr.isEmpty()
                ? Uri.parse(currentUriStr)
                : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);

            Intent intent = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
            intent.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_RINGTONE);
            intent.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Choose Ringtone");
            intent.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
            intent.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
            intent.putExtra(RingtoneManager.EXTRA_RINGTONE_DEFAULT_URI, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
            if (existing != null) {
                intent.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, existing);
            }
            startActivityForResult(call, intent, "ringtonePickerCallback");
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("picked", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @ActivityCallback
    private void ringtonePickerCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject res = new JSObject();
        try {
            Intent data = result != null ? result.getData() : null;
            if (result != null && result.getResultCode() == Activity.RESULT_OK && data != null) {
                Uri pickedUri;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pickedUri = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri.class);
                } else {
                    pickedUri = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
                }
                if (pickedUri != null) {
                    String title = "Custom Ringtone";
                    Context ctx = getContext();
                    if (ctx != null) {
                        Ringtone r = RingtoneManager.getRingtone(ctx, pickedUri);
                        if (r != null) {
                            String t = r.getTitle(ctx);
                            if (t != null && !t.trim().isEmpty()) title = t.trim();
                        }
                    }
                    res.put("picked", true);
                    res.put("uri", pickedUri.toString());
                    res.put("title", title);
                    call.resolve(res);
                    return;
                }
            }
            res.put("picked", false);
            call.resolve(res);
        } catch (Exception e) {
            res.put("picked", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void playRingtone(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        String uriStr = call.getString("uri", "").trim();
        boolean loop = Boolean.TRUE.equals(call.getBoolean("loop", false));
        int previewMs = call.getInt("previewMs", 4000);

        mainHandler.post(() -> {
            stopActiveRingtoneInternal();
            try {
                Uri targetUri = !uriStr.isEmpty()
                    ? Uri.parse(uriStr)
                    : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                if (targetUri == null) {
                    call.resolve();
                    return;
                }
                Ringtone r = RingtoneManager.getRingtone(ctx, targetUri);
                if (r == null) {
                    r = RingtoneManager.getRingtone(ctx, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
                }
                if (r != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        r.setLooping(loop);
                        r.setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        );
                    }
                    activeRingtone = r;
                    r.play();
                    if (!loop && previewMs > 0) {
                        stopRingtoneRunnable = this::stopActiveRingtoneInternal;
                        mainHandler.postDelayed(stopRingtoneRunnable, previewMs);
                    }
                }
            } catch (Exception ignored) {
            }
            JSObject res = new JSObject();
            res.put("playing", activeRingtone != null);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void stopRingtone(PluginCall call) {
        mainHandler.post(() -> {
            stopActiveRingtoneInternal();
            JSObject res = new JSObject();
            res.put("stopped", true);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void readClipboard(PluginCall call) {
        mainHandler.post(() -> {
            JSObject res = new JSObject();
            String text = "";
            try {
                Context ctx = getContext();
                if (ctx != null) {
                    ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null && cm.hasPrimaryClip()) {
                        ClipData clip = cm.getPrimaryClip();
                        if (clip != null && clip.getItemCount() > 0) {
                            CharSequence cs = clip.getItemAt(0).coerceToText(ctx);
                            if (cs != null) text = cs.toString().trim();
                        }
                    }
                }
            } catch (Exception ignored) {
            }
            res.put("text", text);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void getDeviceCountryIso(PluginCall call) {
        JSObject res = new JSObject();
        String iso = "";
        try {
            Context ctx = getContext();
            if (ctx != null) {
                android.telephony.TelephonyManager tm =
                    (android.telephony.TelephonyManager) ctx.getSystemService(Context.TELEPHONY_SERVICE);
                if (tm != null) {
                    String net = tm.getNetworkCountryIso();
                    if (net != null && !net.trim().isEmpty()) iso = net.trim().toUpperCase(Locale.US);
                    if (iso.isEmpty()) {
                        String sim = tm.getSimCountryIso();
                        if (sim != null && !sim.trim().isEmpty()) iso = sim.trim().toUpperCase(Locale.US);
                    }
                }
            }
            if (iso.isEmpty()) {
                iso = Locale.getDefault().getCountry();
            }
        } catch (Exception ignored) {
        }
        res.put("iso", iso != null ? iso.toUpperCase(Locale.US) : "");
        call.resolve(res);
    }

    @PluginMethod
    public void registerSipAccounts(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("ok", false);
            call.resolve(res);
            return;
        }
        try {
            JSArray arr = call.getArray("accounts");
            List<ProDialerSipEngine.SipAccountConfig> configs = new ArrayList<>();
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    boolean enabled = obj.optBoolean("enabled", true);
                    if (!enabled) continue;
                    String host = obj.optString("host", "").trim();
                    String domain = obj.optString("domain", host).trim();
                    if (host.isEmpty()) host = domain;
                    configs.add(new ProDialerSipEngine.SipAccountConfig(
                        obj.optString("id", ""),
                        obj.optString("name", "SIP"),
                        obj.optString("shortLabel", "SIP"),
                        host,
                        domain,
                        obj.optInt("port", 5060),
                        obj.optString("transport", "UDP"),
                        obj.optString("username", ""),
                        obj.optString("authUsername", ""),
                        obj.optString("password", ""),
                        obj.optString("callMode", "both"),
                        obj.optString("stunServer", ""),
                        obj.optString("turnServer", ""),
                        obj.optString("turnUsername", ""),
                        obj.optString("turnPassword", "")
                    ));
                }
            }
            JSObject optsObj = call.getObject("options");
            ProDialerSipKeepAliveService.ServiceOptions prevOpts = ProDialerSipKeepAliveService.loadOptions(ctx);
            ProDialerSipKeepAliveService.ServiceOptions opts = new ProDialerSipKeepAliveService.ServiceOptions(
                optsObj != null ? optsObj.optBoolean("backgroundServiceEnabled", prevOpts.backgroundServiceEnabled) : prevOpts.backgroundServiceEnabled,
                optsObj != null ? optsObj.optBoolean("autoRegistration", prevOpts.autoRegistration) : prevOpts.autoRegistration,
                optsObj != null ? optsObj.optBoolean("autoReconnect", prevOpts.autoReconnect) : prevOpts.autoReconnect,
                optsObj != null ? optsObj.optBoolean("startOnBoot", prevOpts.startOnBoot) : prevOpts.startOnBoot,
                optsObj != null ? optsObj.optBoolean("backgroundCallNotification", prevOpts.backgroundCallNotification) : prevOpts.backgroundCallNotification
            );
            ProDialerSipKeepAliveService.saveOptions(ctx, opts);
            ProDialerSipKeepAliveService.saveAccountsJson(ctx, arr != null ? arr.toString() : "[]");

            ProDialerSipEngine engine = ProDialerSipEngine.getInstance(ctx);
            engine.updateOptions(opts);
            engine.configureAccounts(configs);
            ProDialerSipKeepAliveService.syncServiceState(ctx, opts.backgroundServiceEnabled && !configs.isEmpty());

            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("count", configs.size());
            res.put("serviceRunning", ProDialerSipKeepAliveService.isServiceRunning());
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void getSipRuntimeStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject res = new JSObject();
        if (ctx == null) {
            res.put("serviceRunning", false);
            res.put("status", "stopped");
            call.resolve(res);
            return;
        }
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        ProDialerSipKeepAliveService.ServiceOptions opts = ProDialerSipKeepAliveService.loadOptions(ctx);
        res.put("serviceRunning", ProDialerSipKeepAliveService.isServiceRunning());
        res.put("status", engine != null ? engine.getLastStatus() : ProDialerSipKeepAliveService.loadLastStatus(ctx));
        res.put("registeredCount", engine != null ? engine.getRegisteredCount() : 0);
        res.put("accountCount", engine != null ? engine.getSessionCount() : ProDialerSipKeepAliveService.loadAccounts(ctx).size());
        res.put("lastRegisteredAtMs", engine != null ? engine.getLastRegistrationAtMs() : ProDialerSipKeepAliveService.loadLastRegisteredMs(ctx));
        res.put("lastError", engine != null ? engine.getLastConnectionError() : ProDialerSipKeepAliveService.loadLastError(ctx));
        res.put("backgroundServiceEnabled", opts.backgroundServiceEnabled);
        res.put("autoRegistration", opts.autoRegistration);
        res.put("autoReconnect", opts.autoReconnect);
        res.put("startOnBoot", opts.startOnBoot);
        res.put("backgroundCallNotification", opts.backgroundCallNotification);
        res.put("batteryUnrestricted", isBatteryUnrestricted());
        res.put("notifications", hasNotificationPerm());
        res.put("fullScreenIntent", canUseFullScreenIntentSafe());
        call.resolve(res);
    }

    @PluginMethod
    public void forceReconnectSip(PluginCall call) {
        Context ctx = getContext();
        JSObject res = new JSObject();
        if (ctx == null) {
            res.put("ok", false);
            call.resolve(res);
            return;
        }
        try {
            ProDialerSipKeepAliveService.ServiceOptions opts = ProDialerSipKeepAliveService.loadOptions(ctx);
            ProDialerSipEngine engine = ProDialerSipEngine.getInstance(ctx);
            engine.updateOptions(opts);
            engine.forceReconnectAll();
            if (opts.backgroundServiceEnabled && ProDialerSipKeepAliveService.hasSavedAccounts(ctx)) {
                ProDialerSipKeepAliveService.syncServiceState(ctx, true);
            }
            res.put("ok", true);
        } catch (Exception e) {
            res.put("ok", false);
            res.put("error", e.getMessage());
        }
        call.resolve(res);
    }

    @PluginMethod
    public void getActiveNativeCall(PluginCall call) {
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        if (engine != null && engine.hasActiveCall()) {
            call.resolve(sipSnapshotToJs(engine.getLatestSnapshot()));
            return;
        }
        ProDialerInCallService.CallSnapshot snap = ProDialerInCallService.getLatestSnapshot();
        call.resolve(snapshotToJs(snap));
    }

    @PluginMethod
    public void answerNativeCall(PluginCall call) {
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.answerIncomingCall()
            : ProDialerInCallService.answerCurrentCall();
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void rejectNativeCall(PluginCall call) {
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.rejectIncomingCall()
            : ProDialerInCallService.rejectCurrentCall();
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void hangupNativeCall(PluginCall call) {
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.hangupCall()
            : ProDialerInCallService.hangupCurrentCall();
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void setNativeCallMuted(PluginCall call) {
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.setMuted(muted)
            : ProDialerInCallService.setCallMuted(muted);
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void setNativeCallSpeaker(PluginCall call) {
        boolean speaker = Boolean.TRUE.equals(call.getBoolean("speaker", false));
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.setSpeaker(speaker)
            : ProDialerInCallService.setCallSpeaker(speaker);
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void setNativeCallBluetooth(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok;
        if (engine != null && engine.hasActiveCall()) {
            ok = engine.setBluetooth(enable);
        } else {
            ok = ProDialerInCallService.setCallBluetooth(enable);
            if (!ok && getContext() != null) {
                ok = ProDialerSipEngine.applyAudioRoute(getContext(), enable ? "bluetooth" : "earpiece");
            }
        }
        JSObject res = new JSObject();
        res.put("ok", ok);
        res.put("available", getContext() != null && ProDialerSipEngine.isBluetoothHeadsetAvailable(getContext()));
        call.resolve(res);
    }

    @PluginMethod
    public void setNativeCallHold(PluginCall call) {
        boolean hold = Boolean.TRUE.equals(call.getBoolean("hold", false));
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.setHold(hold)
            : ProDialerInCallService.setCallHold(hold);
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    @PluginMethod
    public void sendNativeDtmf(PluginCall call) {
        String digit = call.getString("digit", "");
        ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
        boolean ok = (engine != null && engine.hasActiveCall())
            ? engine.sendDtmf(digit)
            : ProDialerInCallService.playDtmf(digit);
        JSObject res = new JSObject();
        res.put("ok", ok);
        call.resolve(res);
    }

    private boolean isSystemDialerOrSelfPackage(String pkg, String selfPkg) {
        if (pkg == null || pkg.isEmpty()) return true;
        if (pkg.equals(selfPkg)) return true;
        String lower = pkg.toLowerCase(Locale.US);
        return lower.equals("com.android.server.telecom")
            || lower.equals("com.android.phone")
            || lower.equals("com.android.dialer")
            || lower.equals("com.google.android.dialer")
            || lower.equals("com.android.incallui")
            || lower.equals("com.miui.phone")
            || lower.equals("com.samsung.android.incallui")
            || lower.equals("com.samsung.android.dialer")
            || lower.contains(".telecom")
            || lower.contains(".incallui");
    }

    private boolean hasTelecomSipAccount(Context ctx) {
        try {
            TelecomManager tm = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
            if (tm == null) return false;
            if (!hasPerm(Manifest.permission.READ_PHONE_STATE)) return false;
            List<PhoneAccountHandle> handles = tm.getCallCapablePhoneAccounts();
            if (handles == null) return false;
            for (PhoneAccountHandle handle : handles) {
                PhoneAccount acct = tm.getPhoneAccount(handle);
                if (acct != null && acct.supportsUriScheme(PhoneAccount.SCHEME_SIP)) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private boolean tryLaunchThirdPartySipIntent(Context ctx, String action, Uri sipUri) {
        try {
            PackageManager pm = ctx.getPackageManager();
            if (pm == null) return false;
            Intent probe = new Intent(action, sipUri);
            List<ResolveInfo> resolved = pm.queryIntentActivities(probe, 0);
            if (resolved == null || resolved.isEmpty()) return false;
            String selfPkg = ctx.getPackageName();
            for (ResolveInfo info : resolved) {
                if (info == null || info.activityInfo == null) continue;
                String pkg = info.activityInfo.packageName;
                if (isSystemDialerOrSelfPackage(pkg, selfPkg)) continue;
                Intent launch = new Intent(action, sipUri);
                launch.setComponent(new ComponentName(pkg, info.activityInfo.name));
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    ctx.startActivity(launch);
                    return true;
                } catch (Exception ignored) {
                    // Try next matching SIP app
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    @PluginMethod
    public void placeSipCall(PluginCall call) {
        String rawNumber = call.getString("number", "").trim();
        String host = call.getString("host", "").trim();
        String domain = call.getString("domain", "").trim();
        String username = call.getString("username", "").trim();
        String authUsername = call.getString("authUsername", "").trim();
        String password = call.getString("password", "");
        String accountId = call.getString("accountId", "sip-1").trim();
        String name = call.getString("name", "SIP").trim();
        String shortLabel = call.getString("shortLabel", "SIP").trim();
        String transport = call.getString("transport", "UDP").trim().toUpperCase(Locale.US);
        String callMode = call.getString("callMode", "both").trim();
        String stunServer = call.getString("stunServer", "").trim();
        String turnServer = call.getString("turnServer", "").trim();
        String turnUsername = call.getString("turnUsername", "").trim();
        String turnPassword = call.getString("turnPassword", "");
        int port = call.getInt("port", 5060);
        Context ctx = getContext();

        if (ctx == null || rawNumber.isEmpty()) {
            JSObject res = new JSObject();
            res.put("launched", false);
            res.put("error", "Missing phone number");
            call.resolve(res);
            return;
        }

        if (host.isEmpty()) host = domain;
        if (domain.isEmpty()) domain = host;

        // 1. Place call DIRECTLY using ProDialer's built-in SIP/RTP G.711 VoIP engine!
        if (!host.isEmpty() && !username.isEmpty()) {
            if (!hasPerm(Manifest.permission.RECORD_AUDIO)) {
                JSObject res = new JSObject();
                res.put("launched", false);
                res.put("error", "Microphone permission required for SIP calls");
                call.resolve(res);
                return;
            }
            if ("incoming_only".equals(callMode)) {
                JSObject res = new JSObject();
                res.put("launched", false);
                res.put("error", "This SIP account is set to Receive Only");
                call.resolve(res);
                return;
            }
            ProDialerSipEngine.SipAccountConfig cfg = new ProDialerSipEngine.SipAccountConfig(
                accountId,
                name,
                shortLabel,
                host,
                domain,
                port,
                transport,
                username,
                authUsername,
                password,
                callMode,
                stunServer,
                turnServer,
                turnUsername,
                turnPassword
            );
            boolean started = ProDialerSipEngine.getInstance(ctx).startOutgoingCall(cfg, rawNumber);
            JSObject res = new JSObject();
            res.put("launched", started);
            res.put("mode", "builtin_sip");
            if (!started) {
                res.put("error", "TLS".equals(transport)
                    ? "Built-in SIP calling supports UDP or TCP. Please change transport in SIP settings."
                    : "Could not start SIP call. Check server & credentials.");
            }
            call.resolve(res);
            return;
        }

        // 2. Fallback: hand off to a real third-party SIP app if account credentials are missing.
        String target = rawNumber.contains("@") || domain.isEmpty()
            ? rawNumber
            : rawNumber + "@" + domain;
        Uri sipUri = Uri.parse("sip:" + Uri.encode(target, "@.+:-_"));

        try {
            if (tryLaunchThirdPartySipIntent(ctx, Intent.ACTION_CALL, sipUri)
                || tryLaunchThirdPartySipIntent(ctx, Intent.ACTION_DIAL, sipUri)
                || tryLaunchThirdPartySipIntent(ctx, Intent.ACTION_VIEW, sipUri)) {
                JSObject res = new JSObject();
                res.put("launched", true);
                res.put("mode", "third_party_sip_app");
                call.resolve(res);
                return;
            }

            if (hasPerm(Manifest.permission.CALL_PHONE) && hasTelecomSipAccount(ctx)) {
                try {
                    Intent callIntent = new Intent(Intent.ACTION_CALL, sipUri);
                    callIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(callIntent);
                    JSObject res = new JSObject();
                    res.put("launched", true);
                    res.put("mode", "telecom_sip");
                    call.resolve(res);
                    return;
                } catch (Exception ignored) {
                }
            }

            JSObject res = new JSObject();
            res.put("launched", false);
            res.put("noHandler", true);
            res.put("error", "Add SIP server, username & password in Settings to call with ProDialer.");
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("launched", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void getNetworkInfo(PluginCall call) {
        JSObject res = new JSObject();
        res.put("connected", false);
        res.put("type", "none");
        res.put("metered", false);
        res.put("downlinkKbps", 0);
        res.put("uplinkKbps", 0);
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(res);
            return;
        }
        try {
            ConnectivityManager cm =
                (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                call.resolve(res);
                return;
            }
            Network active = cm.getActiveNetwork();
            if (active == null) {
                call.resolve(res);
                return;
            }
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            if (caps == null) {
                call.resolve(res);
                return;
            }
            boolean hasInternet =
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            boolean validated = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
            String type = "other";
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                type = "wifi";
            } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                type = "cellular";
            } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                type = "ethernet";
            } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                type = "vpn";
            }
            res.put("connected", hasInternet);
            res.put("validated", validated);
            res.put("type", type);
            res.put("metered", cm.isActiveNetworkMetered());
            res.put("downlinkKbps", caps.getLinkDownstreamBandwidthKbps());
            res.put("uplinkKbps", caps.getLinkUpstreamBandwidthKbps());
        } catch (Exception e) {
            res.put("error", e.getMessage());
        }
        call.resolve(res);
    }

    @PluginMethod
    public void getUpdateSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject());
            return;
        }
        try {
            JSONObject obj = ProDialerUpdater.getInstance(ctx).getUpdateSettings();
            call.resolve(JSObject.fromJSONObject(obj));
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void setUpdateSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject());
            return;
        }
        boolean autoCheck = Boolean.TRUE.equals(call.getBoolean("autoCheck", true));
        boolean autoDownloadWifi = Boolean.TRUE.equals(call.getBoolean("autoDownloadWifi", false));
        boolean allowMobileData = Boolean.TRUE.equals(call.getBoolean("allowMobileData", true));
        ProDialerUpdater updater = ProDialerUpdater.getInstance(ctx);
        updater.saveUpdateSettings(autoCheck, autoDownloadWifi, allowMobileData);
        try {
            call.resolve(JSObject.fromJSONObject(updater.getUpdateSettings()));
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("ok", true);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void checkForAppUpdate(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("error", "Context unavailable");
            call.resolve(res);
            return;
        }
        sipExecutor.execute(() -> {
            try {
                ProDialerUpdater updater = ProDialerUpdater.getInstance(ctx);
                ProDialerUpdater.ReleaseInfo info = updater.checkForUpdatesSync();
                JSObject js = JSObject.fromJSONObject(info.toJson());
                js.put("ok", true);
                js.put("offline", false);
                call.resolve(js);
            } catch (Exception e) {
                JSObject res = new JSObject();
                res.put("ok", false);
                res.put("updateAvailable", false);
                res.put("offline", !ProDialerUpdater.getInstance(ctx).isNetworkAvailable());
                res.put("error", e.getMessage() != null ? e.getMessage() : "Could not reach GitHub Releases.");
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void skipAppUpdateVersion(PluginCall call) {
        Context ctx = getContext();
        int versionCode = call.getInt("versionCode", 0);
        if (ctx != null && versionCode > 0) {
            ProDialerUpdater.getInstance(ctx).skipVersion(versionCode);
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void startAppUpdateDownload(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("error", "Context unavailable");
            call.resolve(res);
            return;
        }
        String url = call.getString("url", "").trim();
        String sha256 = call.getString("sha256", "").trim();
        long size = call.getLong("size", 0L);
        boolean resume = Boolean.TRUE.equals(call.getBoolean("resume", false));
        ProDialerUpdater.getInstance(ctx).startDownload(url, sha256, size, resume);
        JSObject res = new JSObject();
        res.put("started", true);
        call.resolve(res);
    }

    @PluginMethod
    public void pauseAppUpdateDownload(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            ProDialerUpdater.getInstance(ctx).pauseDownload();
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelAppUpdateDownload(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            ProDialerUpdater.getInstance(ctx).cancelDownload();
        }
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void installAppUpdate(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("error", "Context unavailable");
            call.resolve(res);
            return;
        }
        try {
            call.resolve(JSObject.fromJSONObject(ProDialerUpdater.getInstance(ctx).launchInstaller()));
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("error", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        boolean opened = ctx != null && ProDialerUpdater.getInstance(ctx).openInstallPermissionSettings();
        JSObject res = new JSObject();
        res.put("opened", opened);
        call.resolve(res);
    }
}
