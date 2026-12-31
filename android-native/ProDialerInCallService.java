package com.prodialer;

import android.app.ActivityOptions;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.telecom.Call;
import android.telecom.CallAudioState;
import android.telecom.InCallService;
import android.telecom.VideoProfile;
import androidx.core.app.NotificationCompat;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Production InCallService for ProDialer when selected as the Default Phone App.
 * Posts a high-priority CATEGORY_CALL notification with FullScreenIntent and
 * Answer/Decline/HangUp actions, tracks call state via Call.Callback, and bridges
 * real cellular call controls to ProDialerNativePlugin.
 */
public class ProDialerInCallService extends InCallService {

    public static final String CHANNEL_ID = "prodialer_call_ui_v3";
    public static final int CALL_NOTIFICATION_ID = 2001;
    public static final String EXTRA_FROM_INCALL = "prodialer_from_incall";
    private static final String ACTION_SHOW_CALL_UI = "com.prodialer.SHOW_INCOMING_CALL";

    public static final String ACTION_ANSWER = "com.prodialer.CALL_ACTION_ANSWER";
    public static final String ACTION_DECLINE = "com.prodialer.CALL_ACTION_DECLINE";
    public static final String ACTION_HANGUP = "com.prodialer.CALL_ACTION_HANGUP";

    public interface Listener {
        void onNativeCallStateChanged(CallSnapshot snapshot);
    }

    public static class CallSnapshot {
        public final boolean active;
        public final String callId;
        public final String phase; // ringing | connecting | active | ended
        public final String direction; // incoming | outgoing
        public final String number;
        public final String displayName;
        public final long ringStartedAt;
        public final long startedAt;
        public final boolean muted;
        public final boolean speaker;
        public final boolean bluetooth;
        public final boolean bluetoothAvailable;
        public final boolean hold;

        public CallSnapshot(
            boolean active,
            String callId,
            String phase,
            String direction,
            String number,
            String displayName,
            long ringStartedAt,
            long startedAt,
            boolean muted,
            boolean speaker,
            boolean bluetooth,
            boolean bluetoothAvailable,
            boolean hold
        ) {
            this.active = active;
            this.callId = callId;
            this.phase = phase;
            this.direction = direction;
            this.number = number;
            this.displayName = displayName;
            this.ringStartedAt = ringStartedAt;
            this.startedAt = startedAt;
            this.muted = muted;
            this.speaker = speaker;
            this.bluetooth = bluetooth;
            this.bluetoothAvailable = bluetoothAvailable;
            this.hold = hold;
        }
    }

    private static volatile ProDialerInCallService instance = null;
    private static volatile Listener listener = null;
    private static volatile Call primaryCall = null;
    private static volatile CallSnapshot latestSnapshot = null;

    private final Map<Call, Call.Callback> callbacks = new ConcurrentHashMap<>();
    private final Map<Call, String> callIds = new ConcurrentHashMap<>();
    private final Map<Call, Long> ringTimes = new ConcurrentHashMap<>();
    private final Map<Call, Long> startTimes = new ConcurrentHashMap<>();
    private final Map<Call, String> directions = new ConcurrentHashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private int callSeq = 1;

    public static void setListener(Listener l) {
        listener = l;
    }

    public static CallSnapshot getLatestSnapshot() {
        return latestSnapshot;
    }

    public static boolean hasActiveOrRingingCall() {
        Call c = primaryCall;
        if (c == null) return false;
        int st = getCallStateSafe(c);
        return st != Call.STATE_DISCONNECTED && st != Call.STATE_DISCONNECTING;
    }

    public static boolean answerCurrentCall() {
        Call call = primaryCall;
        if (call == null) return false;
        try {
            call.answer(VideoProfile.STATE_AUDIO_ONLY);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean rejectCurrentCall() {
        Call call = primaryCall;
        if (call == null) return false;
        try {
            if (getCallStateSafe(call) == Call.STATE_RINGING) {
                call.reject(false, null);
            } else {
                call.disconnect();
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean hangupCurrentCall() {
        Call call = primaryCall;
        if (call == null) return false;
        try {
            if (getCallStateSafe(call) == Call.STATE_RINGING) {
                call.reject(false, null);
            } else {
                call.disconnect();
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean setCallMuted(boolean muted) {
        ProDialerInCallService svc = instance;
        if (svc == null) return false;
        try {
            svc.setMuted(muted);
            svc.emitSnapshot(primaryCall);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean setCallSpeaker(boolean speaker) {
        ProDialerInCallService svc = instance;
        if (svc == null) return false;
        try {
            int route = speaker
                ? CallAudioState.ROUTE_SPEAKER
                : CallAudioState.ROUTE_WIRED_OR_EARPIECE;
            svc.setAudioRoute(route);
            svc.emitSnapshot(primaryCall);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean setCallBluetooth(boolean enable) {
        ProDialerInCallService svc = instance;
        if (svc == null) return false;
        try {
            CallAudioState audio = svc.getCallAudioState();
            if (enable && audio != null
                && (audio.getSupportedRouteMask() & CallAudioState.ROUTE_BLUETOOTH) == 0) {
                return false;
            }
            int route = enable
                ? CallAudioState.ROUTE_BLUETOOTH
                : CallAudioState.ROUTE_WIRED_OR_EARPIECE;
            svc.setAudioRoute(route);
            svc.emitSnapshot(primaryCall);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean setCallHold(boolean hold) {
        Call call = primaryCall;
        if (call == null) return false;
        try {
            if (hold) {
                call.hold();
            } else {
                call.unhold();
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean playDtmf(String digit) {
        Call call = primaryCall;
        if (call == null || digit == null || digit.isEmpty()) return false;
        try {
            char ch = digit.charAt(0);
            call.playDtmfTone(ch);
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                try {
                    call.stopDtmfTone();
                } catch (Exception ignored) {
                }
            }, 180);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static int getCallStateSafe(Call call) {
        if (call == null) return Call.STATE_DISCONNECTED;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && call.getDetails() != null) {
                return call.getDetails().getState();
            }
            return call.getState();
        } catch (Exception e) {
            return Call.STATE_DISCONNECTED;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        ensureCallChannel();
    }

    @Override
    public void onDestroy() {
        if (instance == this) {
            instance = null;
        }
        cancelNotification();
        super.onDestroy();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        if (instance == this) {
            instance = null;
        }
        primaryCall = null;
        latestSnapshot = null;
        cancelNotification();
        return super.onUnbind(intent);
    }

    @Override
    public void onCallAdded(Call call) {
        super.onCallAdded(call);
        instance = this;
        if (call == null) return;

        primaryCall = call;
        String id = "natcall-" + (callSeq++);
        callIds.put(call, id);
        long now = System.currentTimeMillis();
        ringTimes.put(call, now);

        int state = getCallStateSafe(call);
        String dir = detectDirection(call, state);
        directions.put(call, dir);
        if (state == Call.STATE_ACTIVE) {
            startTimes.put(call, now);
        }

        Call.Callback cb = new Call.Callback() {
            @Override
            public void onStateChanged(Call c, int newState) {
                handleCallStateChange(c, newState);
            }

            @Override
            public void onDetailsChanged(Call c, Call.Details details) {
                updateNotificationAndEmit(c, getCallStateSafe(c));
            }
        };
        callbacks.put(call, cb);
        try {
            call.registerCallback(cb);
        } catch (Exception ignored) {
        }

        if (state == Call.STATE_RINGING) {
            MainActivity.wakeForIncomingCall(this);
        }
        updateNotificationAndEmit(call, state);

        // Bring ProDialer straight to the foreground full-screen for ringing & outgoing calls.
        if (state == Call.STATE_DIALING || state == Call.STATE_CONNECTING || state == Call.STATE_RINGING) {
            tryLaunchInCallActivity();
        }
    }

    @Override
    public void onCallRemoved(Call call) {
        super.onCallRemoved(call);
        if (call == null) return;

        Call.Callback cb = callbacks.remove(call);
        if (cb != null) {
            try {
                call.unregisterCallback(cb);
            } catch (Exception ignored) {
            }
        }

        String removedId = callIds.remove(call);
        Long ringAt = ringTimes.remove(call);
        Long startedAt = startTimes.remove(call);
        String dir = directions.remove(call);

        Call next = null;
        try {
            for (Call c : getCalls()) {
                if (c != null && c != call) {
                    next = c;
                    break;
                }
            }
        } catch (Exception ignored) {
        }

        primaryCall = next;

        if (next != null) {
            updateNotificationAndEmit(next, getCallStateSafe(next));
        } else {
            cancelNotification();
            CallSnapshot ended = new CallSnapshot(
                false,
                removedId != null ? removedId : "",
                "ended",
                dir != null ? dir : "incoming",
                "",
                "",
                ringAt != null ? ringAt : System.currentTimeMillis(),
                startedAt != null ? startedAt : 0L,
                false,
                false,
                false,
                false,
                false
            );
            latestSnapshot = null;
            notifyListener(ended);
        }
    }

    @Override
    public void onCallAudioStateChanged(CallAudioState audioState) {
        super.onCallAudioStateChanged(audioState);
        if (primaryCall != null) {
            emitSnapshot(primaryCall);
        }
    }

    private void handleCallStateChange(Call call, int newState) {
        if (newState == Call.STATE_ACTIVE && !startTimes.containsKey(call)) {
            startTimes.put(call, System.currentTimeMillis());
        }
        if (newState == Call.STATE_DISCONNECTED) {
            cancelNotification();
            String id = callIds.get(call);
            String dir = directions.get(call);
            Long ringAt = ringTimes.get(call);
            Long startedAt = startTimes.get(call);
            latestSnapshot = null;
            notifyListener(new CallSnapshot(
                false,
                id != null ? id : "",
                "ended",
                dir != null ? dir : "incoming",
                "",
                "",
                ringAt != null ? ringAt : System.currentTimeMillis(),
                startedAt != null ? startedAt : 0L,
                false,
                false,
                false,
                false,
                false
            ));
            return;
        }
        if (newState == Call.STATE_RINGING) {
            MainActivity.wakeForIncomingCall(this);
        }
        updateNotificationAndEmit(call, newState);
        if (newState == Call.STATE_RINGING) {
            tryLaunchInCallActivity();
        }
    }

    private String detectDirection(Call call, int state) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && call.getDetails() != null) {
                int callDir = call.getDetails().getCallDirection();
                if (callDir == Call.Details.DIRECTION_INCOMING) return "incoming";
                if (callDir == Call.Details.DIRECTION_OUTGOING) return "outgoing";
            }
        } catch (Exception ignored) {
        }
        return state == Call.STATE_RINGING ? "incoming" : "outgoing";
    }

    private String extractNumber(Call call) {
        try {
            if (call != null && call.getDetails() != null) {
                Uri handle = call.getDetails().getHandle();
                if (handle != null) {
                    String schemePart = handle.getSchemeSpecificPart();
                    if (schemePart != null && !schemePart.isEmpty()) {
                        return schemePart;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "";
    }

    private String extractDisplayName(Call call) {
        try {
            if (call != null && call.getDetails() != null) {
                CharSequence cn = call.getDetails().getCallerDisplayName();
                if (cn != null && cn.length() > 0) {
                    return cn.toString();
                }
            }
        } catch (Exception ignored) {
        }
        return "";
    }

    private void updateNotificationAndEmit(Call call, int state) {
        if (call == null) return;
        postCallNotification(call, state);
        emitSnapshot(call);
    }

    private void emitSnapshot(Call call) {
        if (call == null) return;
        int state = getCallStateSafe(call);
        if (state == Call.STATE_DISCONNECTED) return;

        String phase;
        boolean hold = false;
        if (state == Call.STATE_RINGING) {
            phase = "ringing";
        } else if (state == Call.STATE_ACTIVE) {
            phase = "active";
        } else if (state == Call.STATE_HOLDING) {
            phase = "active";
            hold = true;
        } else {
            phase = "connecting";
        }

        boolean muted = false;
        boolean speaker = false;
        boolean bluetooth = false;
        boolean bluetoothAvailable = false;
        try {
            CallAudioState audio = getCallAudioState();
            if (audio != null) {
                muted = audio.isMuted();
                speaker = (audio.getRoute() == CallAudioState.ROUTE_SPEAKER);
                bluetooth = (audio.getRoute() == CallAudioState.ROUTE_BLUETOOTH);
                bluetoothAvailable = (audio.getSupportedRouteMask() & CallAudioState.ROUTE_BLUETOOTH) != 0;
            }
        } catch (Exception ignored) {
        }

        String idRaw = callIds.get(call);
        String id = idRaw != null ? idRaw : "natcall-0";
        String dirRaw = directions.get(call);
        String dir = dirRaw != null ? dirRaw : detectDirection(call, state);
        Long ringAtRaw = ringTimes.get(call);
        long ringAt = ringAtRaw != null ? ringAtRaw : System.currentTimeMillis();
        Long startedAtRaw = startTimes.get(call);
        long startedAt = startedAtRaw != null ? startedAtRaw : 0L;

        CallSnapshot snap = new CallSnapshot(
            true,
            id,
            phase,
            dir,
            extractNumber(call),
            extractDisplayName(call),
            ringAt,
            startedAt,
            muted,
            speaker,
            bluetooth,
            bluetoothAvailable,
            hold
        );
        latestSnapshot = snap;
        notifyListener(snap);
    }

    private void notifyListener(CallSnapshot snap) {
        Listener l = listener;
        if (l == null) return;
        mainHandler.post(() -> {
            try {
                l.onNativeCallStateChanged(snap);
            } catch (Exception ignored) {
            }
        });
    }

    private Bundle buildBackgroundActivityOptions() {
        if (Build.VERSION.SDK_INT >= 34) {
            try {
                ActivityOptions opts = ActivityOptions.makeBasic();
                opts.setPendingIntentBackgroundActivityStartMode(
                    ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED
                );
                return opts.toBundle();
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    private Intent buildCallUiIntent() {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(ACTION_SHOW_CALL_UI);
        intent.putExtra(EXTRA_FROM_INCALL, true);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        return intent;
    }

    private void launchCallUiOnce() {
        try {
            MainActivity.wakeForIncomingCall(this);
            Intent intent = buildCallUiIntent();
            Bundle opts = buildBackgroundActivityOptions();
            if (opts != null) {
                startActivity(intent, opts);
            } else {
                startActivity(intent);
            }
            return;
        } catch (Exception ignored) {
        }
        try {
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            Bundle opts = buildBackgroundActivityOptions();
            PendingIntent pi = (opts != null)
                ? PendingIntent.getActivity(this, 3001, buildCallUiIntent(), piFlags, opts)
                : PendingIntent.getActivity(this, 3001, buildCallUiIntent(), piFlags);
            if (opts != null && Build.VERSION.SDK_INT >= 34) {
                pi.send(this, 0, null, null, null, null, opts);
            } else {
                pi.send();
            }
        } catch (Exception ignored) {
        }
    }

    private void tryLaunchInCallActivity() {
        launchCallUiOnce();
        mainHandler.postDelayed(() -> {
            Call c = primaryCall;
            if (c != null && getCallStateSafe(c) == Call.STATE_RINGING) {
                launchCallUiOnce();
            }
        }, 250L);
    }

    private void ensureCallChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            try {
                nm.deleteNotificationChannel("prodialer_call_ui_v1");
                nm.deleteNotificationChannel("prodialer_call_ui_v2");
            } catch (Exception ignored) {
            }
            NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
            if (existing != null) return;
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Incoming & Active Calls",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Full-screen incoming and active phone calls");
            // System Telecom handles ringtone audio so keep channel silent to avoid double-ringing.
            channel.setSound(null, null);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0L, 450L, 350L, 450L});
            channel.enableLights(true);
            channel.setBypassDnd(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(channel);
        } catch (Exception ignored) {
        }
    }

    private void postCallNotification(Call call, int state) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            ensureCallChannel();

            String number = extractNumber(call);
            String name = extractDisplayName(call);
            String title = !name.isEmpty() ? name : (!number.isEmpty() ? number : "Phone Call");
            String subtitle;
            boolean isRinging = (state == Call.STATE_RINGING);
            if (isRinging) {
                subtitle = !name.isEmpty() && !number.isEmpty() ? "Incoming call · " + number : "Incoming call";
            } else if (state == Call.STATE_ACTIVE) {
                subtitle = "Ongoing call";
            } else if (state == Call.STATE_HOLDING) {
                subtitle = "Call on hold";
            } else {
                subtitle = "Dialing...";
            }

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            int fullPiFlags = isRinging ? PendingIntent.FLAG_CANCEL_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
                fullPiFlags |= PendingIntent.FLAG_IMMUTABLE;
            }

            Bundle opts = buildBackgroundActivityOptions();
            Intent fullIntent = buildCallUiIntent();
            PendingIntent fullPi = (opts != null)
                ? PendingIntent.getActivity(this, isRinging ? 3011 : 3001, fullIntent, fullPiFlags, opts)
                : PendingIntent.getActivity(this, isRinging ? 3011 : 3001, fullIntent, fullPiFlags);

            PendingIntent declinePi = null;
            PendingIntent answerPi = null;
            PendingIntent hangupPi = null;
            if (isRinging) {
                Intent declineIntent = new Intent(this, ProDialerCallActionReceiver.class);
                declineIntent.setAction(ACTION_DECLINE);
                declinePi = PendingIntent.getBroadcast(this, 3002, declineIntent, piFlags);

                Intent answerIntent = new Intent(this, ProDialerCallActionReceiver.class);
                answerIntent.setAction(ACTION_ANSWER);
                answerPi = PendingIntent.getBroadcast(this, 3003, answerIntent, piFlags);
            } else {
                Intent hangupIntent = new Intent(this, ProDialerCallActionReceiver.class);
                hangupIntent.setAction(ACTION_HANGUP);
                hangupPi = PendingIntent.getBroadcast(this, 3004, hangupIntent, piFlags);
            }

            Notification notification = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    Person caller = new Person.Builder()
                        .setName(title)
                        .setImportant(true)
                        .build();
                    Notification.Style callStyle = isRinging
                        ? Notification.CallStyle.forIncomingCall(caller, declinePi, answerPi)
                        : Notification.CallStyle.forOngoingCall(caller, hangupPi);
                    Notification.Builder nb = new Notification.Builder(this, CHANNEL_ID)
                        .setSmallIcon(android.R.drawable.sym_call_incoming)
                        .setColor(Color.parseColor("#2563EB"))
                        .setContentTitle(title)
                        .setContentText(subtitle)
                        .setTicker(title)
                        .setCategory(Notification.CATEGORY_CALL)
                        .setVisibility(Notification.VISIBILITY_PUBLIC)
                        .setOngoing(true)
                        .setOnlyAlertOnce(!isRinging)
                        .setContentIntent(fullPi)
                        .setFullScreenIntent(fullPi, isRinging)
                        .setStyle(callStyle);
                    notification = nb.build();
                } catch (Exception ignored) {
                    notification = null;
                }
            }

            if (notification == null) {
                NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.sym_call_incoming)
                    .setColor(Color.parseColor("#2563EB"))
                    .setContentTitle(title)
                    .setContentText(subtitle)
                    .setTicker(title)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOngoing(true)
                    .setOnlyAlertOnce(!isRinging)
                    .setContentIntent(fullPi)
                    .setFullScreenIntent(fullPi, isRinging);
                if (isRinging) {
                    builder.addAction(0, "Decline", declinePi);
                    builder.addAction(0, "Answer", answerPi);
                } else {
                    builder.addAction(0, "Hang Up", hangupPi);
                }
                notification = builder.build();
            }

            if (isRinging) {
                notification.flags |= Notification.FLAG_INSISTENT;
            }
            nm.notify(CALL_NOTIFICATION_ID, notification);
        } catch (Exception ignored) {
        }
    }

    private void cancelNotification() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(CALL_NOTIFICATION_ID);
            }
        } catch (Exception ignored) {
        }
    }
}
