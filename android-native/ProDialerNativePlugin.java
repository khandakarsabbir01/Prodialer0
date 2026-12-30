package com.prodialer;

import android.Manifest;
import android.app.Activity;
import android.app.role.RoleManager;
import android.content.ComponentName;
import android.content.ContentProviderOperation;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.CallLog;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telecom.PhoneAccountHandle;
import android.telecom.TelecomManager;
import android.telephony.SmsManager;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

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
        )
    }
)
public class ProDialerNativePlugin extends Plugin {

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
        call.resolve(buildStatusObject());
    }

    @PermissionCallback
    private void notificationsCallback(PluginCall call) {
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

        // First try Xiaomi/MIUI/HyperOS permission editor (has Lock Screen & Background Pop-ups toggles)
        String mfr = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase(Locale.US) : "";
        if (!canDrawOverlaysSafe()) {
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

                int limit = 500;
                while (cursor.moveToNext() && list.length() < limit) {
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
}
