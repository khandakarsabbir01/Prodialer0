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
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.NoiseSuppressor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Process;
import android.util.Log;
import androidx.core.app.NotificationCompat;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Self-contained pure-Java SIP (RFC 3261 + RFC 2617 MD5 Digest Auth) and
 * full-duplex RTP G.711 (PCMU/PCMA) VoIP engine for ProDialer Android APK.
 *
 * Supports:
 *  - UDP (default 5060) and TCP SIP signaling
 *  - Outgoing INVITE, incoming INVITE, CANCEL, BYE, ACK, re-REGISTER & NAT keepalive
 *  - G.711 u-law (PT=0) and A-law (PT=8) audio at 8000 Hz mono (20 ms frames)
 *  - RFC 2833 DTMF (PT=101)
 *  - Real AudioManager Bluetooth SCO / Communication Device, Speaker, and Earpiece routing
 *  - Echo cancellation & noise suppression when supported by the device
 */
public class ProDialerSipEngine {

    private static final String TAG = "ProDialerSIP";
    public static final String ACTION_SIP_ANSWER = "com.prodialer.SIP_ACTION_ANSWER";
    public static final String ACTION_SIP_DECLINE = "com.prodialer.SIP_ACTION_DECLINE";
    public static final String ACTION_SIP_HANGUP = "com.prodialer.SIP_ACTION_HANGUP";
    private static final int SIP_CALL_NOTIFICATION_ID = 2002;
    private static final String SIP_CALL_CHANNEL_ID = "prodialer_call_ui_v3";
    private static final String ACTION_SHOW_SIP_CALL_UI = "com.prodialer.SHOW_SIP_CALL";

    public static class SipAccountConfig {
        public final String id;
        public final String name;
        public final String shortLabel;
        public final String host;
        public final String domain;
        public final int port;
        public final String transport; // UDP | TCP | TLS
        public final String username;
        public final String authUsername;
        public final String password;
        public final String callMode; // both | incoming_only | outgoing_only
        public final String stunServer;
        public final String turnServer;
        public final String turnUsername;
        public final String turnPassword;

        public SipAccountConfig(
            String id,
            String name,
            String shortLabel,
            String host,
            String domain,
            int port,
            String transport,
            String username,
            String authUsername,
            String password,
            String callMode
        ) {
            this(id, name, shortLabel, host, domain, port, transport, username, authUsername, password, callMode, "", "", "", "");
        }

        public SipAccountConfig(
            String id,
            String name,
            String shortLabel,
            String host,
            String domain,
            int port,
            String transport,
            String username,
            String authUsername,
            String password,
            String callMode,
            String stunServer,
            String turnServer,
            String turnUsername,
            String turnPassword
        ) {
            this.id = id != null ? id : "";
            this.name = name != null && !name.isEmpty() ? name : "SIP";
            this.shortLabel = shortLabel != null && !shortLabel.isEmpty() ? shortLabel : "SIP";
            this.host = host != null ? host.trim() : "";
            this.domain = domain != null && !domain.trim().isEmpty() ? domain.trim() : this.host;
            this.port = port > 0 && port <= 65535 ? port : 5060;
            this.transport = transport != null ? transport.trim().toUpperCase(Locale.US) : "UDP";
            this.username = username != null ? username.trim() : "";
            this.authUsername = (authUsername != null && !authUsername.trim().isEmpty())
                ? authUsername.trim()
                : this.username;
            this.password = password != null ? password : "";
            this.callMode = callMode != null && !callMode.isEmpty() ? callMode : "both";
            this.stunServer = stunServer != null ? stunServer.trim() : "";
            this.turnServer = turnServer != null ? turnServer.trim() : "";
            this.turnUsername = turnUsername != null ? turnUsername.trim() : "";
            this.turnPassword = turnPassword != null ? turnPassword : "";
        }
    }

    public static class RegistrationEvent {
        public final String accountId;
        public final String status; // registered | failed | registering
        public final int latencyMs;
        public final int statusCode;
        public final String error;

        public RegistrationEvent(String accountId, String status, int latencyMs, int statusCode, String error) {
            this.accountId = accountId;
            this.status = status;
            this.latencyMs = latencyMs;
            this.statusCode = statusCode;
            this.error = error;
        }
    }

    public static class SipCallSnapshot {
        public final boolean active;
        public final String callId;
        public final String accountId;
        public final String accountLabel;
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
        public final String error;
        public final long txPackets;
        public final long rxPackets;
        public final String codec;
        public final String natMode;
        public final boolean algDetected;
        public final String audioState;
        public final String failureReason;
        public final String audioRoute;
        public final String rtpLocalEndpoint;
        public final String rtpRemoteEndpoint;
        public final boolean micReady;
        public final boolean speakerReady;

        public SipCallSnapshot(
            boolean active,
            String callId,
            String accountId,
            String accountLabel,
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
            boolean hold,
            String error,
            long txPackets,
            long rxPackets,
            String codec,
            String natMode,
            boolean algDetected,
            String audioState,
            String failureReason,
            String audioRoute,
            String rtpLocalEndpoint,
            String rtpRemoteEndpoint,
            boolean micReady,
            boolean speakerReady
        ) {
            this.active = active;
            this.callId = callId;
            this.accountId = accountId;
            this.accountLabel = accountLabel;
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
            this.error = error;
            this.txPackets = txPackets;
            this.rxPackets = rxPackets;
            this.codec = codec != null ? codec : "";
            this.natMode = natMode != null ? natMode : "local";
            this.algDetected = algDetected;
            this.audioState = audioState != null ? audioState : "connecting";
            this.failureReason = failureReason;
            this.audioRoute = audioRoute != null ? audioRoute : "earpiece";
            this.rtpLocalEndpoint = rtpLocalEndpoint != null ? rtpLocalEndpoint : "";
            this.rtpRemoteEndpoint = rtpRemoteEndpoint != null ? rtpRemoteEndpoint : "";
            this.micReady = micReady;
            this.speakerReady = speakerReady;
        }
    }

    public interface EngineListener {
        void onSipRegistrationChanged(RegistrationEvent event);
        void onSipCallStateChanged(SipCallSnapshot snapshot);
    }

    private static volatile ProDialerSipEngine singleton = null;

    public static ProDialerSipEngine getInstance(Context ctx) {
        if (singleton == null) {
            synchronized (ProDialerSipEngine.class) {
                if (singleton == null) {
                    singleton = new ProDialerSipEngine(ctx.getApplicationContext());
                }
            }
        }
        return singleton;
    }

    public static ProDialerSipEngine peekInstance() {
        return singleton;
    }

    private final Context appContext;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor();
    private final SecureRandom random = new SecureRandom();

    private volatile EngineListener listener = null;
    private final Map<String, SipAccountSession> sessions = new ConcurrentHashMap<>();
    private final Map<String, SipAccountConfig> accountConfigs = new ConcurrentHashMap<>();

    private volatile ActiveSipCall activeCall = null;
    private volatile SipCallSnapshot latestSnapshot = null;
    private RtpMediaEngine mediaEngine = null;
    private AudioFocusRequest audioFocusRequest = null;
    private volatile Ringtone incomingRingtone = null;
    private volatile ToneGenerator ringbackTone = null;
    private PowerManager.WakeLock incomingWakeLock = null;
    private PowerManager.WakeLock maintWakeLock = null;
    private ConnectivityManager.NetworkCallback networkCallback = null;
    private volatile boolean networkResetPending = false;
    private volatile boolean autoRegistrationEnabled = true;
    private volatile boolean autoReconnectEnabled = true;
    private volatile boolean backgroundCallNotificationEnabled = true;
    private volatile long lastRegistrationAtMs = 0L;
    private volatile String lastConnectionError = "";
    private volatile String lastStatus = "stopped";
    private final Map<String, Long> recentlyEndedCallIds = new ConcurrentHashMap<>();

    private ProDialerSipEngine(Context context) {
        this.appContext = context.getApplicationContext();
        updateOptions(ProDialerSipKeepAliveService.loadOptions(this.appContext));
        this.lastRegistrationAtMs = ProDialerSipKeepAliveService.loadLastRegisteredMs(this.appContext);
        this.lastConnectionError = ProDialerSipKeepAliveService.loadLastError(this.appContext);
        this.lastStatus = ProDialerSipKeepAliveService.loadLastStatus(this.appContext);
        ensureCallChannel();
        registerNetworkCallback();
        scheduler.scheduleAtFixedRate(this::tickMaintenance, 15, 15, TimeUnit.SECONDS);
        scheduler.scheduleAtFixedRate(this::tickCallTelemetry, 2, 2, TimeUnit.SECONDS);
    }

    public void updateOptions(ProDialerSipKeepAliveService.ServiceOptions opts) {
        if (opts == null) return;
        this.autoRegistrationEnabled = opts.autoRegistration;
        this.autoReconnectEnabled = opts.autoReconnect;
        this.backgroundCallNotificationEnabled = opts.backgroundCallNotification;
    }

    public String getLastStatus() {
        int reg = getRegisteredCount();
        if (reg > 0) return "registered";
        if (sessions.isEmpty()) return "stopped";
        return lastStatus != null ? lastStatus : "connecting";
    }

    public long getLastRegistrationAtMs() {
        return lastRegistrationAtMs;
    }

    public String getLastConnectionError() {
        return lastConnectionError != null ? lastConnectionError : "";
    }

    public int getRegisteredCount() {
        int c = 0;
        for (SipAccountSession s : sessions.values()) {
            if (s.registered) c++;
        }
        return c;
    }

    public int getSessionCount() {
        return sessions.size();
    }

    public void forceReconnectAll() {
        executor.execute(() -> {
            acquireMaintWakeLock(5000L);
            for (SipAccountSession s : sessions.values()) {
                s.onNetworkChanged();
            }
        });
    }

    private void registerNetworkCallback() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return;
            NetworkRequest req = new NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build();
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    scheduleNetworkRecovery();
                }

                @Override
                public void onLost(Network network) {
                    for (SipAccountSession s : sessions.values()) {
                        s.markNetworkLost();
                    }
                }

                @Override
                public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                    // Trigger gently only if any session is unregistered
                    boolean anyUnreg = false;
                    for (SipAccountSession s : sessions.values()) {
                        if (!s.registered) {
                            anyUnreg = true;
                            break;
                        }
                    }
                    if (anyUnreg) {
                        scheduleNetworkRecovery();
                    }
                }
            };
            cm.registerNetworkCallback(req, networkCallback);
        } catch (Exception e) {
            Log.w(TAG, "registerNetworkCallback failed: " + e.getMessage());
        }
    }

    private void scheduleNetworkRecovery() {
        if (!autoReconnectEnabled || networkResetPending) return;
        networkResetPending = true;
        scheduler.schedule(() -> {
            networkResetPending = false;
            if (!autoReconnectEnabled) return;
            try {
                acquireMaintWakeLock(5000L);
                for (SipAccountSession s : sessions.values()) {
                    s.onNetworkChanged();
                }
            } catch (Exception ignored) {
            }
        }, 1200L, TimeUnit.MILLISECONDS);
    }

    public void onKeepAliveWake() {
        acquireMaintWakeLock(5000L);
        executor.execute(this::tickMaintenance);
    }

    private void acquireMaintWakeLock(long timeoutMs) {
        try {
            PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            if (maintWakeLock == null) {
                maintWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "prodialer:sip_maint");
                maintWakeLock.setReferenceCounted(false);
            }
            maintWakeLock.acquire(timeoutMs);
        } catch (Exception ignored) {
        }
    }

    private void tickCallTelemetry() {
        ActiveSipCall call = activeCall;
        if (call != null && "active".equals(call.phase)) {
            emitCallSnapshot(call, null);
        }
    }

    public void setListener(EngineListener l) {
        this.listener = l;
    }

    public boolean hasActiveCall() {
        return activeCall != null;
    }

    public SipCallSnapshot getLatestSnapshot() {
        return activeCall != null ? latestSnapshot : null;
    }

    public void shutdown() {
        try {
            if (networkCallback != null) {
                try {
                    ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
                    if (cm != null) cm.unregisterNetworkCallback(networkCallback);
                } catch (Exception ignored) {
                }
                networkCallback = null;
            }
            stopIncomingRingtone();
            stopOutgoingRingback();
            releaseIncomingWakeLock();
            hangupCall();
            for (SipAccountSession s : sessions.values()) {
                s.close();
            }
            sessions.clear();
        } catch (Exception ignored) {
        }
    }

    public void configureAccounts(List<SipAccountConfig> configs) {
        Map<String, SipAccountConfig> next = new HashMap<>();
        if (configs != null) {
            for (SipAccountConfig c : configs) {
                if (c != null && !c.id.isEmpty() && !c.host.isEmpty() && !c.username.isEmpty()) {
                    next.put(c.id, c);
                }
            }
        }

        // Remove sessions that are no longer enabled/present — NEVER kill a session with an active call!
        ActiveSipCall currentCall = activeCall;
        for (String existingId : sessions.keySet()) {
            if (!next.containsKey(existingId)) {
                SipAccountSession existing = sessions.get(existingId);
                if (currentCall != null && currentCall.session == existing) {
                    Log.w(TAG, "Skipping removal of SIP session " + existingId + " while call is active");
                    continue;
                }
                SipAccountSession removed = sessions.remove(existingId);
                accountConfigs.remove(existingId);
                if (removed != null) removed.close();
            }
        }

        for (SipAccountConfig cfg : next.values()) {
            SipAccountConfig prev = accountConfigs.get(cfg.id);
            accountConfigs.put(cfg.id, cfg);
            SipAccountSession session = sessions.get(cfg.id);
            boolean changed = prev == null
                || !prev.host.equals(cfg.host)
                || !prev.domain.equals(cfg.domain)
                || prev.port != cfg.port
                || !prev.transport.equals(cfg.transport)
                || !prev.username.equals(cfg.username)
                || !prev.authUsername.equals(cfg.authUsername)
                || !prev.password.equals(cfg.password)
                || !prev.stunServer.equals(cfg.stunServer);

            boolean callOnSession = (currentCall != null && currentCall.session == session);
            if (session == null || (changed && !callOnSession)) {
                if (session != null) session.close();
                SipAccountSession created = new SipAccountSession(cfg);
                sessions.put(cfg.id, created);
                created.start();
            } else {
                session.updateConfig(cfg);
                long refreshMs = Math.max(45000L, Math.min(240000L, session.regExpiresSec * 750L));
                if (!callOnSession && (!session.registered || (System.currentTimeMillis() - session.lastRegisterAt) > refreshMs)) {
                    session.triggerRegister();
                }
            }
        }
    }

    private void tickMaintenance() {
        long now = System.currentTimeMillis();
        ActiveSipCall currentCall = activeCall;
        // Watchdog: clear stale ringing/connecting calls if a UDP CANCEL was lost so future calls never get 486 Busy
        if (currentCall != null) {
            long ageMs = now - currentCall.ringStartedAt;
            if (("ringing".equals(currentCall.phase) && ageMs > 75000L)
                || ("connecting".equals(currentCall.phase) && ageMs > 90000L)) {
                Log.w(TAG, "Cleaning up stale SIP call " + currentCall.callId + " (phase=" + currentCall.phase + ", ageMs=" + ageMs + ")");
                cleanupCall(currentCall, "Call timed out");
                currentCall = activeCall;
            }
        }
        // Prune expired entries from recentlyEndedCallIds (> 30s)
        for (Map.Entry<String, Long> entry : recentlyEndedCallIds.entrySet()) {
            if (now - entry.getValue() > 30000L) {
                recentlyEndedCallIds.remove(entry.getKey());
            }
        }
        for (SipAccountSession s : sessions.values()) {
            try {
                s.ensureReadLoopRunning();
                s.sendKeepalive();
                // Avoid churning REGISTER mid-call unless registration is actually missing
                boolean callOnSession = (currentCall != null && currentCall.session == s);
                // Cap refresh at 50s so carrier CGNAT UDP pinholes stay continuously open
                long refreshMs = Math.max(30000L, Math.min(50000L, s.regExpiresSec * 700L));
                boolean needReconnect = !s.registered && autoReconnectEnabled;
                boolean needRefresh = s.registered && autoRegistrationEnabled && !callOnSession && (now - s.lastRegisterAt) > refreshMs;
                if (needReconnect || needRefresh) {
                    s.triggerRegister();
                }
            } catch (Exception ignored) {
            }
        }
    }

    public boolean startOutgoingCall(SipAccountConfig cfg, String rawNumber) {
        String number = sanitizeSipUser(rawNumber);
        if (cfg == null || cfg.host.isEmpty() || cfg.username.isEmpty() || number.isEmpty()) {
            return false;
        }
        if ("incoming_only".equals(cfg.callMode)) {
            return false;
        }
        if ("TLS".equals(cfg.transport)) {
            emitCallEndedWithError(cfg, number, "TLS SIP calling is not yet supported in built-in engine. Switch transport to UDP or TCP.");
            return false;
        }
        if (activeCall != null) {
            hangupCall();
        }

        SipAccountSession session = sessions.get(cfg.id);
        if (session == null) {
            accountConfigs.put(cfg.id, cfg);
            session = new SipAccountSession(cfg);
            sessions.put(cfg.id, session);
            session.start();
        }

        final SipAccountSession activeSession = session;
        executor.execute(() -> {
            try {
                // Ensure socket is opened & resolved
                activeSession.ensureReady();
                DatagramSocket rtpSock = allocateLocalRtpSocket();
                int localRtpPort = rtpSock != null ? rtpSock.getLocalPort() : 0;
                String callId = UUID.randomUUID().toString() + "@" + activeSession.getLocalIp();
                String fromTag = randomHex(8);

                ActiveSipCall call = new ActiveSipCall(
                    activeSession,
                    callId,
                    "outgoing",
                    number,
                    "",
                    fromTag,
                    null,
                    localRtpPort,
                    rtpSock
                );
                activeCall = call;
                call.phase = "connecting";
                call.ringStartedAt = System.currentTimeMillis();
                // Discover NAT-mapped public RTP endpoint via RFC 5389 STUN directly on call's RTP socket
                discoverStunForCall(call);
                postCallNotification(call);
                emitCallSnapshot(call, null);

                // Start INVITE
                activeSession.sendInvite(call, null, false, null, false);
            } catch (Exception e) {
                emitCallEndedWithError(cfg, number, e.getMessage() != null ? e.getMessage() : "SIP call failed");
            }
        });
        return true;
    }

    public boolean answerIncomingCall() {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        synchronized (call) {
            if (!"ringing".equals(call.phase) || call.answerInFlight || call.userAnswered || call.rejectInFlight) {
                return false;
            }
            call.answerInFlight = true;
            call.userAnswered = true;
        }
        stopIncomingRingtone();
        releaseIncomingWakeLock();
        executor.execute(() -> {
            try {
                if (activeCall != call || call.rejectInFlight || !"ringing".equals(call.phase)) {
                    return;
                }
                if (call.toTag == null || call.toTag.isEmpty()) {
                    call.toTag = randomHex(8);
                }
                if (call.stunPublicIp == null || call.stunPublicIp.isEmpty()) {
                    discoverStunForCall(call);
                }
                evaluateNatAndAlg(call);
                synchronized (call) {
                    if (activeCall != call || call.rejectInFlight || !"ringing".equals(call.phase)) {
                        return;
                    }
                    call.session.send200OkForInvite(call);
                    call.phase = "active";
                    call.startedAt = System.currentTimeMillis();
                    call.answerInFlight = false;
                }
                startMedia(call);
                postCallNotification(call);
                emitCallSnapshot(call, null);
            } catch (Exception e) {
                call.answerInFlight = false;
                cleanupCall(call, "Failed to answer: " + e.getMessage());
            }
        });
        return true;
    }

    public boolean rejectIncomingCall() {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        synchronized (call) {
            if (call.rejectInFlight) return false;
            call.rejectInFlight = true;
        }
        stopIncomingRingtone();
        stopOutgoingRingback();
        releaseIncomingWakeLock();
        executor.execute(() -> {
            try {
                if ("ringing".equals(call.phase)) {
                    call.session.sendSimpleResponseForInvite(call, 486, "Busy Here");
                } else {
                    hangupInternal(call);
                }
            } catch (Exception ignored) {
            }
            cleanupCall(call, null);
        });
        return true;
    }

    public boolean hangupCall() {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        stopIncomingRingtone();
        stopOutgoingRingback();
        releaseIncomingWakeLock();
        executor.execute(() -> {
            try {
                hangupInternal(call);
            } catch (Exception ignored) {
            }
            cleanupCall(call, null);
        });
        return true;
    }

    private void hangupInternal(ActiveSipCall call) {
        if (call == null) return;
        try {
            if ("ringing".equals(call.phase) && "incoming".equals(call.direction)) {
                call.session.sendSimpleResponseForInvite(call, 486, "Busy Here");
            } else if ("connecting".equals(call.phase) && "outgoing".equals(call.direction)) {
                call.session.sendCancel(call);
            } else {
                call.session.sendBye(call);
            }
        } catch (Exception ignored) {
        }
    }

    public boolean setMuted(boolean muted) {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        call.muted = muted;
        if (mediaEngine != null) mediaEngine.setMuted(muted);
        emitCallSnapshot(call, null);
        return true;
    }

    public boolean setHold(boolean hold) {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        call.hold = hold;
        if (mediaEngine != null) {
            mediaEngine.setHold(hold);
        }
        if ("active".equals(call.phase)) {
            executor.execute(() -> {
                try {
                    call.session.sendReInvite(call, hold ? "sendonly" : "sendrecv", null, false);
                } catch (Exception e) {
                    Log.w(TAG, "Hold/Resume re-INVITE failed: " + e.getMessage());
                }
                if (!hold) {
                    applyAudioRoute(appContext, call.bluetooth ? "bluetooth" : (call.speaker ? "speaker" : "earpiece"));
                    if (mediaEngine != null && mediaEngine.isRunning()) {
                        mediaEngine.sendNatPunchBurst();
                    }
                }
            });
        }
        postCallNotification(call);
        emitCallSnapshot(call, null);
        return true;
    }

    public boolean setSpeaker(boolean speaker) {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        call.speaker = speaker;
        if (speaker) call.bluetooth = false;
        applyAudioRoute(appContext, speaker ? "speaker" : "earpiece");
        emitCallSnapshot(call, null);
        return true;
    }

    public boolean setBluetooth(boolean enable) {
        ActiveSipCall call = activeCall;
        if (call == null) return false;
        boolean ok = applyAudioRoute(appContext, enable ? "bluetooth" : "earpiece");
        call.bluetooth = enable && ok;
        if (call.bluetooth) call.speaker = false;
        emitCallSnapshot(call, null);
        return ok;
    }

    public boolean sendDtmf(String digit) {
        ActiveSipCall call = activeCall;
        if (call == null || mediaEngine == null || digit == null || digit.isEmpty()) return false;
        mediaEngine.sendDtmf(digit.charAt(0));
        return true;
    }

    public static boolean isBluetoothHeadsetAvailable(Context ctx) {
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                    int t = dev.getType();
                    if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        || t == AudioDeviceInfo.TYPE_BLE_HEADSET
                        || t == AudioDeviceInfo.TYPE_BLE_SPEAKER) {
                        return true;
                    }
                }
                // Do NOT fall back to A2DP-only devices on API 31+ (causes silent SCO routing)
                return false;
            }
            AudioDeviceInfo[] outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
            for (AudioDeviceInfo dev : outputs) {
                if (dev.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    @SuppressWarnings("deprecation")
    public static boolean applyAudioRoute(Context ctx, String route) {
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return false;
            if (am.getMode() != AudioManager.MODE_IN_COMMUNICATION) {
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
            }
            try {
                am.setMicrophoneMute(false);
            } catch (Exception ignored) {
            }

            if ("bluetooth".equals(route)) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    AudioDeviceInfo target = null;
                    for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                            || t == AudioDeviceInfo.TYPE_BLE_HEADSET
                            || t == AudioDeviceInfo.TYPE_BLE_SPEAKER) {
                            target = dev;
                            break;
                        }
                    }
                    if (target != null) {
                        am.setSpeakerphoneOn(false);
                        return am.setCommunicationDevice(target);
                    }
                    return false;
                }
                if (am.isBluetoothScoAvailableOffCall()) {
                    am.setSpeakerphoneOn(false);
                    am.startBluetoothSco();
                    am.setBluetoothScoOn(true);
                    return true;
                }
                return false;
            } else if ("speaker".equals(route)) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    AudioDeviceInfo speakerDev = null;
                    for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                        if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            speakerDev = dev;
                            break;
                        }
                    }
                    if (speakerDev != null) {
                        am.setCommunicationDevice(speakerDev);
                    }
                } else {
                    try {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    } catch (Exception ignored) {
                    }
                }
                am.setSpeakerphoneOn(true);
                return true;
            } else {
                // Earpiece or wired headset (explicitly prefer wired headset / earpiece on API 31+)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    AudioDeviceInfo preferred = null;
                    AudioDeviceInfo earpiece = null;
                    for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                            || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            preferred = dev;
                            break;
                        }
                        if (t == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                            earpiece = dev;
                        }
                    }
                    AudioDeviceInfo chosen = preferred != null ? preferred : earpiece;
                    if (chosen != null) {
                        am.setCommunicationDevice(chosen);
                    } else {
                        am.clearCommunicationDevice();
                    }
                } else {
                    try {
                        am.stopBluetoothSco();
                        am.setBluetoothScoOn(false);
                    } catch (Exception ignored) {
                    }
                }
                am.setSpeakerphoneOn(false);
                return true;
            }
        } catch (Exception e) {
            Log.w(TAG, "applyAudioRoute failed: " + e.getMessage());
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private void requestVoiceAudioFocus() {
        try {
            AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setWillPauseWhenDucked(false)
                    .build();
                am.requestAudioFocus(audioFocusRequest);
            } else {
                am.requestAudioFocus(
                    null,
                    AudioManager.STREAM_VOICE_CALL,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                );
            }
        } catch (Exception e) {
            Log.w(TAG, "requestVoiceAudioFocus failed: " + e.getMessage());
        }
    }

    @SuppressWarnings("deprecation")
    private void abandonVoiceAudioFocus() {
        try {
            AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest != null) {
                    am.abandonAudioFocusRequest(audioFocusRequest);
                    audioFocusRequest = null;
                }
            } else {
                am.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private void restoreAudioMode() {
        try {
            abandonVoiceAudioFocus();
            AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                am.clearCommunicationDevice();
            } else {
                try {
                    am.stopBluetoothSco();
                    am.setBluetoothScoOn(false);
                } catch (Exception ignored) {
                }
            }
            am.setSpeakerphoneOn(false);
            am.setMode(AudioManager.MODE_NORMAL);
        } catch (Exception ignored) {
        }
    }

    private synchronized void startMedia(ActiveSipCall call) {
        if (call == null) return;
        if (call.codecMismatch) {
            Log.w(TAG, "startMedia aborted: codec mismatch (" + call.offeredCodecs + ")");
            emitCallSnapshot(call, call.failureReason);
            return;
        }
        if (call.remoteRtpIp == null || call.remoteRtpIp.isEmpty() || call.remoteRtpPort <= 0) {
            Log.w(TAG, "startMedia skipped: remote RTP missing");
            return;
        }
        evaluateNatAndAlg(call);
        if (mediaEngine != null && mediaEngine.isRunning()) {
            mediaEngine.updateRemote(call.remoteRtpIp, call.remoteRtpPort, call.payloadType);
            // Re-punch NAT hole whenever remote SDP updates (e.g. 183 -> 200 OK or re-INVITE)
            mediaEngine.sendNatPunchBurst();
            if ("active".equals(call.phase)) {
                applyAudioRoute(appContext, call.bluetooth ? "bluetooth" : (call.speaker ? "speaker" : "earpiece"));
            }
            return;
        }
        stopMedia();
        try {
            requestVoiceAudioFocus();
            AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                try {
                    am.setMicrophoneMute(false);
                } catch (Exception ignored) {
                }
                // Auto-route to Bluetooth SCO/BLE headset ONLY if genuinely available as communication device
                if (isBluetoothHeadsetAvailable(appContext)) {
                    boolean btOk = applyAudioRoute(appContext, "bluetooth");
                    call.bluetooth = btOk;
                    call.speaker = !btOk && call.speaker;
                    if (!btOk) {
                        applyAudioRoute(appContext, call.speaker ? "speaker" : "earpiece");
                    }
                } else {
                    call.bluetooth = false;
                    applyAudioRoute(appContext, call.speaker ? "speaker" : "earpiece");
                }
            }
            DatagramSocket existingSock = call.rtpSocket;
            call.rtpSocket = null;
            mediaEngine = new RtpMediaEngine(
                existingSock,
                call.localRtpPort,
                call.remoteRtpIp,
                call.remoteRtpPort,
                call.payloadType,
                call.dtmfPayloadType
            );
            mediaEngine.setMuted(call.muted);
            mediaEngine.setHold(call.hold);
            mediaEngine.start();
            Log.d(TAG, "RTP started local=" + call.localRtpPort
                + " -> remote=" + call.remoteRtpIp + ":" + call.remoteRtpPort
                + " pt=" + call.payloadType);
        } catch (Exception e) {
            Log.e(TAG, "startMedia failed: " + e.getMessage(), e);
            mediaEngine = null;
        }
    }

    private synchronized void stopMedia() {
        if (mediaEngine != null) {
            try {
                mediaEngine.stop();
            } catch (Exception ignored) {
            }
            mediaEngine = null;
        }
        restoreAudioMode();
    }

    private SipCallSnapshot buildSnapshot(ActiveSipCall call, boolean active, String errorOverride) {
        RtpMediaEngine eng = this.mediaEngine;
        long tx = eng != null ? eng.getTxPackets() : call.lastTxPackets;
        long rx = eng != null ? eng.getRxPackets() : call.lastRxPackets;
        boolean micReady = eng != null ? eng.isMicReady() : call.lastMicReady;
        boolean speakerReady = eng != null ? eng.isSpeakerReady() : call.lastSpeakerReady;
        String codec = (call.payloadType == 8) ? "PCMA" : "PCMU";
        String audioRoute = call.bluetooth ? "bluetooth" : (call.speaker ? "speaker" : "earpiece");
        String localIp = (call.stunPublicIp != null && !call.stunPublicIp.isEmpty())
            ? call.stunPublicIp
            : call.session.getLocalIp();
        int localPort = (call.stunPublicPort > 0) ? call.stunPublicPort : call.localRtpPort;
        String localEp = localIp + ":" + localPort;
        String remoteEp = (call.remoteRtpIp != null && !call.remoteRtpIp.isEmpty() && call.remoteRtpPort > 0)
            ? (eng != null ? eng.getRemoteEndpoint() : (call.remoteRtpIp + ":" + call.remoteRtpPort))
            : "";

        long activeMs = (call.startedAt > 0L) ? Math.max(0L, System.currentTimeMillis() - call.startedAt) : 0L;
        String audioState;
        String failure = (errorOverride != null && !errorOverride.isEmpty()) ? errorOverride : call.failureReason;

        if (call.codecMismatch) {
            audioState = "codec_error";
            if (failure == null || failure.isEmpty()) {
                failure = "Codec mismatch: offered [" + call.offeredCodecs + "], need PCMU/PCMA";
            }
        } else if (call.hold || "sendonly".equals(call.remoteMediaDirection) || "inactive".equals(call.remoteMediaDirection)) {
            audioState = "hold";
        } else if (!"active".equals(call.phase) && active) {
            audioState = "connecting";
        } else if (eng == null && active && (call.remoteRtpIp == null || call.remoteRtpIp.isEmpty() || call.remoteRtpPort <= 0)) {
            audioState = "no_audio";
            if (failure == null || failure.isEmpty()) {
                failure = "Remote SDP missing RTP (sdp=" + call.lastRemoteSdpLen
                    + "B, ip=" + (call.remoteRtpIp == null || call.remoteRtpIp.isEmpty() ? "none" : call.remoteRtpIp)
                    + ", port=" + call.remoteRtpPort
                    + (call.lastSdpConnSnippet != null && !call.lastSdpConnSnippet.isEmpty() ? ", " + call.lastSdpConnSnippet : "")
                    + ")";
            }
        } else if (eng != null && !speakerReady) {
            audioState = "speaker_error";
            if (failure == null || failure.isEmpty()) failure = "Audio playback unavailable";
        } else if (tx > 0 && rx > 0) {
            audioState = call.muted ? "muted" : "two_way";
            if (call.algDetected && (failure == null || failure.isEmpty())) {
                failure = "SIP ALG warning (audio flowing)";
            }
        } else if (tx > 0 && rx == 0) {
            if (activeMs >= 4000L || !active) {
                audioState = "tx_only";
                if (failure == null || failure.isEmpty()) {
                    if (call.usedSdpIpFallback) {
                        failure = "No incoming RTP (SDP IP fallback->" + call.remoteRtpIp
                            + (call.lastSdpConnSnippet != null && !call.lastSdpConnSnippet.isEmpty() ? ", " + call.lastSdpConnSnippet : "")
                            + ")";
                    } else {
                        failure = call.algDetected
                            ? "No incoming RTP (SIP ALG / NAT detected)"
                            : "No incoming RTP (NAT / Firewall / UDP port blocked)";
                    }
                }
            } else {
                audioState = "connecting";
            }
        } else if (rx > 0 && tx == 0) {
            if (activeMs >= 4000L || !active) {
                audioState = "rx_only";
                if (failure == null || failure.isEmpty()) {
                    failure = !micReady ? "Microphone capture unavailable" : "No outgoing RTP";
                }
            } else {
                audioState = "connecting";
            }
        } else {
            if (activeMs >= 4000L || (!active && call.startedAt > 0L)) {
                audioState = "no_audio";
                if (failure == null || failure.isEmpty()) {
                    if (!micReady) failure = "Microphone unavailable & no incoming RTP";
                    else if (call.algDetected) failure = "No RTP audio (SIP ALG / NAT mismatch)";
                    else failure = "No RTP audio (check NAT / Firewall / Codec)";
                }
            } else {
                audioState = "connecting";
            }
        }

        // Cache latest stats so cleanupCall keeps accurate ended numbers even after stopMedia()
        call.lastTxPackets = tx;
        call.lastRxPackets = rx;
        call.lastMicReady = micReady;
        call.lastSpeakerReady = speakerReady;

        return new SipCallSnapshot(
            active,
            call.callId,
            call.session.config.id,
            call.session.config.shortLabel,
            active ? call.phase : "ended",
            call.direction,
            call.remoteNumber,
            call.remoteDisplayName,
            call.ringStartedAt,
            call.startedAt,
            active && call.muted,
            active && call.speaker,
            active && call.bluetooth,
            isBluetoothHeadsetAvailable(appContext),
            active && call.hold,
            errorOverride,
            tx,
            rx,
            codec,
            call.natMode,
            call.algDetected,
            audioState,
            failure,
            audioRoute,
            localEp,
            remoteEp,
            micReady,
            speakerReady
        );
    }

    private void cleanupCall(ActiveSipCall call, String error) {
        if (call == null) return;
        stopIncomingRingtone();
        stopOutgoingRingback();
        releaseIncomingWakeLock();
        // Capture final RTP telemetry BEFORE shutting down mediaEngine
        SipCallSnapshot ended = buildSnapshot(call, false, error);
        if (activeCall == call) {
            activeCall = null;
        }
        if (call.callId != null && !call.callId.isEmpty()) {
            recentlyEndedCallIds.put(call.callId, System.currentTimeMillis());
        }
        if (call.rtpSocket != null) {
            try {
                call.rtpSocket.close();
            } catch (Exception ignored) {
            }
            call.rtpSocket = null;
        }
        stopMedia();
        cancelNotification();
        latestSnapshot = null;
        emitToListener(ended);
    }

    private void emitCallEndedWithError(SipAccountConfig cfg, String number, String error) {
        SipCallSnapshot ended = new SipCallSnapshot(
            false,
            "siperr-" + System.currentTimeMillis(),
            cfg.id,
            cfg.shortLabel,
            "ended",
            "outgoing",
            number,
            "",
            System.currentTimeMillis(),
            0L,
            false,
            false,
            false,
            isBluetoothHeadsetAvailable(appContext),
            false,
            error,
            0L,
            0L,
            "",
            "local",
            false,
            "no_audio",
            error,
            "earpiece",
            "",
            "",
            false,
            false
        );
        emitToListener(ended);
    }

    private void emitCallSnapshot(ActiveSipCall call, String error) {
        if (call == null) return;
        SipCallSnapshot snap = buildSnapshot(call, true, error);
        latestSnapshot = snap;
        emitToListener(snap);
    }

    private void emitToListener(SipCallSnapshot snap) {
        EngineListener l = listener;
        if (l == null) return;
        mainHandler.post(() -> {
            try {
                l.onSipCallStateChanged(snap);
            } catch (Exception ignored) {
            }
        });
    }

    private void emitRegEvent(RegistrationEvent ev) {
        if (ev != null) {
            this.lastStatus = ev.status != null ? ev.status : "failed";
            if ("registered".equals(ev.status)) {
                long now = System.currentTimeMillis();
                this.lastRegistrationAtMs = now;
                this.lastConnectionError = "";
                ProDialerSipKeepAliveService.saveDiagnostic(appContext, "registered", now, "");
            } else if ("failed".equals(ev.status)) {
                String err = ev.error != null ? ev.error : "Registration failed";
                this.lastConnectionError = err;
                ProDialerSipKeepAliveService.saveDiagnostic(appContext, "failed", 0L, err);
            }
        }
        EngineListener l = listener;
        if (l == null) return;
        mainHandler.post(() -> {
            try {
                l.onSipRegistrationChanged(ev);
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

    private void ensureCallChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            try {
                nm.deleteNotificationChannel("prodialer_call_ui_v1");
                nm.deleteNotificationChannel("prodialer_call_ui_v2");
            } catch (Exception ignored) {
            }
            if (nm.getNotificationChannel(SIP_CALL_CHANNEL_ID) != null) return;
            NotificationChannel ch = new NotificationChannel(
                SIP_CALL_CHANNEL_ID,
                "Incoming & Active Calls",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Full-screen incoming and active phone calls");
            ch.setSound(null, null);
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0L, 450L, 350L, 450L});
            ch.enableLights(true);
            ch.setBypassDnd(true);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        } catch (Exception ignored) {
        }
    }

    private Intent buildSipCallUiIntent() {
        Intent intent = new Intent(appContext, MainActivity.class);
        intent.setAction(ACTION_SHOW_SIP_CALL_UI);
        intent.putExtra(ProDialerInCallService.EXTRA_FROM_INCALL, true);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT |
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        return intent;
    }

    private void postCallNotification(ActiveSipCall call) {
        if (!backgroundCallNotificationEnabled && "incoming".equals(call.direction) && "ringing".equals(call.phase)) {
            return;
        }
        try {
            NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            ensureCallChannel();

            String title = !call.remoteDisplayName.isEmpty()
                ? call.remoteDisplayName
                : (!call.remoteNumber.isEmpty() ? call.remoteNumber : "SIP Call");
            boolean isRinging = "ringing".equals(call.phase);
            String subtitle;
            if (isRinging) {
                subtitle = "Incoming SIP call · " + call.session.config.shortLabel;
            } else if ("active".equals(call.phase)) {
                subtitle = call.hold ? "SIP call on hold" : "Ongoing SIP call · " + call.session.config.shortLabel;
            } else {
                subtitle = "Calling via " + call.session.config.shortLabel + "...";
            }

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            int fullPiFlags = isRinging ? PendingIntent.FLAG_CANCEL_CURRENT : PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
                fullPiFlags |= PendingIntent.FLAG_IMMUTABLE;
            }

            Bundle opts = buildBackgroundActivityOptions();
            Intent fullIntent = buildSipCallUiIntent();
            PendingIntent fullPi = (opts != null)
                ? PendingIntent.getActivity(appContext, isRinging ? 4011 : 4001, fullIntent, fullPiFlags, opts)
                : PendingIntent.getActivity(appContext, isRinging ? 4011 : 4001, fullIntent, fullPiFlags);

            PendingIntent declinePi = null;
            PendingIntent answerPi = null;
            PendingIntent hangupPi = null;
            if (isRinging) {
                Intent dec = new Intent(appContext, ProDialerCallActionReceiver.class);
                dec.setAction(ACTION_SIP_DECLINE);
                declinePi = PendingIntent.getBroadcast(appContext, 4002, dec, piFlags);
                Intent ans = new Intent(appContext, ProDialerCallActionReceiver.class);
                ans.setAction(ACTION_SIP_ANSWER);
                answerPi = PendingIntent.getBroadcast(appContext, 4003, ans, piFlags);
            } else {
                Intent hup = new Intent(appContext, ProDialerCallActionReceiver.class);
                hup.setAction(ACTION_SIP_HANGUP);
                hangupPi = PendingIntent.getBroadcast(appContext, 4004, hup, piFlags);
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
                    Notification.Builder nb = new Notification.Builder(appContext, SIP_CALL_CHANNEL_ID)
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
                NotificationCompat.Builder b = new NotificationCompat.Builder(appContext, SIP_CALL_CHANNEL_ID)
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
                    b.addAction(0, "Decline", declinePi);
                    b.addAction(0, "Answer", answerPi);
                } else {
                    b.addAction(0, "Hang Up", hangupPi);
                }
                notification = b.build();
            }

            if (isRinging) {
                notification.flags |= Notification.FLAG_INSISTENT;
            }
            nm.notify(SIP_CALL_NOTIFICATION_ID, notification);
        } catch (Exception ignored) {
        }
    }

    private void cancelNotification() {
        try {
            NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(SIP_CALL_NOTIFICATION_ID);
        } catch (Exception ignored) {
        }
    }

    private void bringActivityToFrontOnce() {
        try {
            MainActivity.wakeForIncomingCall(appContext);
            Intent open = buildSipCallUiIntent();
            Bundle opts = buildBackgroundActivityOptions();
            if (opts != null) {
                appContext.startActivity(open, opts);
            } else {
                appContext.startActivity(open);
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
                ? PendingIntent.getActivity(appContext, 4011, buildSipCallUiIntent(), piFlags, opts)
                : PendingIntent.getActivity(appContext, 4011, buildSipCallUiIntent(), piFlags);
            if (opts != null && Build.VERSION.SDK_INT >= 34) {
                pi.send(appContext, 0, null, null, null, null, opts);
            } else {
                pi.send();
            }
        } catch (Exception ignored) {
        }
    }

    private void acquireIncomingWakeLock() {
        try {
            PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            if (incomingWakeLock == null) {
                incomingWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "prodialer:sip_incoming");
                incomingWakeLock.setReferenceCounted(false);
            }
            incomingWakeLock.acquire(60000L);
        } catch (Exception ignored) {
        }
    }

    private void releaseIncomingWakeLock() {
        try {
            if (incomingWakeLock != null && incomingWakeLock.isHeld()) {
                incomingWakeLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    private void startIncomingRingtone() {
        mainHandler.post(() -> {
            try {
                stopIncomingRingtone();
                Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                if (uri == null) return;
                Ringtone rt = RingtoneManager.getRingtone(appContext, uri);
                if (rt == null) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    rt.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    );
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    rt.setLooping(true);
                }
                rt.play();
                incomingRingtone = rt;
            } catch (Exception e) {
                Log.w(TAG, "startIncomingRingtone failed: " + e.getMessage());
            }
        });
    }

    private void stopIncomingRingtone() {
        mainHandler.post(() -> {
            try {
                Ringtone rt = incomingRingtone;
                incomingRingtone = null;
                if (rt != null && rt.isPlaying()) {
                    rt.stop();
                }
            } catch (Exception ignored) {
            }
        });
    }

    private void startOutgoingRingback() {
        try {
            if (ringbackTone != null) return;
            ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_VOICE_CALL, 55);
            tg.startTone(ToneGenerator.TONE_SUP_RINGTONE);
            ringbackTone = tg;
        } catch (Exception ignored) {
        }
    }

    private void stopOutgoingRingback() {
        try {
            ToneGenerator tg = ringbackTone;
            ringbackTone = null;
            if (tg != null) {
                tg.stopTone();
                tg.release();
            }
        } catch (Exception ignored) {
        }
    }

    private void tryBringActivityToFront() {
        if (!backgroundCallNotificationEnabled) return;
        bringActivityToFrontOnce();
        mainHandler.postDelayed(() -> {
            ActiveSipCall c = activeCall;
            if (c != null && "ringing".equals(c.phase)) {
                bringActivityToFrontOnce();
            }
        }, 250L);
        mainHandler.postDelayed(() -> {
            ActiveSipCall c = activeCall;
            if (c != null && "ringing".equals(c.phase)) {
                bringActivityToFrontOnce();
            }
        }, 700L);
    }

    private DatagramSocket allocateLocalRtpSocket() {
        for (int i = 0; i < 12; i++) {
            int candidate = 10000 + (random.nextInt(15000) * 2);
            try {
                DatagramSocket s = new DatagramSocket(candidate);
                s.setReuseAddress(true);
                return s;
            } catch (Exception ignored) {
            }
        }
        try {
            DatagramSocket s = new DatagramSocket(0);
            s.setReuseAddress(true);
            return s;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String sanitizeSipUser(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        if (trimmed.toLowerCase(Locale.US).startsWith("sip:")) {
            trimmed = trimmed.substring(4);
        }
        int at = trimmed.indexOf('@');
        if (at > 0) trimmed = trimmed.substring(0, at);
        return trimmed.replaceAll("[^0-9A-Za-z+*#._-]", "");
    }

    private String randomHex(int bytes) {
        byte[] buf = new byte[bytes];
        random.nextBytes(buf);
        StringBuilder sb = new StringBuilder(bytes * 2);
        for (byte b : buf) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }

    private static String md5Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] dig = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(32);
            for (byte b : dig) {
                sb.append(String.format(Locale.US, "%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    private static String getLocalIpForTarget(InetAddress target, int port) {
        if (target != null) {
            DatagramSocket probe = null;
            try {
                probe = new DatagramSocket();
                probe.connect(target, port > 0 ? port : 5060);
                InetAddress local = probe.getLocalAddress();
                if (local instanceof Inet4Address && !local.isLoopbackAddress() && !local.isAnyLocalAddress()) {
                    String addr = local.getHostAddress();
                    if (addr != null && !addr.startsWith("0.") && !addr.startsWith("169.254.")) {
                        return addr;
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (probe != null) {
                    try {
                        probe.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        return getDeviceLocalIp();
    }

    private static String getDeviceLocalIp() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface ni = ifaces.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress addr : Collections.list(ni.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String host = addr.getHostAddress();
                        if (host != null && !host.startsWith("169.254.")) {
                            return host;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "127.0.0.1";
    }

    private static boolean isPrivateIpv4(String ip) {
        if (ip == null || ip.isEmpty()) return true;
        if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("127.") || ip.startsWith("169.254.") || ip.startsWith("0.")) {
            return true;
        }
        if (ip.startsWith("172.")) {
            try {
                int second = Integer.parseInt(ip.split("\\.")[1]);
                return second >= 16 && second <= 31;
            } catch (Exception ignored) {
            }
        }
        return false;
    }

    private static class StunResult {
        final String publicIp;
        final int publicPort;
        final String serverUsed;

        StunResult(String publicIp, int publicPort, String serverUsed) {
            this.publicIp = publicIp;
            this.publicPort = publicPort;
            this.serverUsed = serverUsed;
        }
    }

    /**
     * Pure-Java RFC 5389 STUN Binding client running DIRECTLY on the call's RTP UDP socket
     * so SDP advertises the exact NAT-mapped public IP:port.
     */
    private StunResult discoverStunMappedAddress(DatagramSocket sock, String configuredStun) {
        if (sock == null || sock.isClosed()) return null;
        List<String> candidates = new ArrayList<>();
        if (configuredStun != null && !configuredStun.trim().isEmpty()) {
            candidates.add(configuredStun.trim());
        }
        if (candidates.isEmpty()) {
            candidates.add("stun.l.google.com:19302");
        }
        if (!candidates.get(0).toLowerCase(Locale.US).contains("cloudflare.com")) {
            candidates.add("stun.cloudflare.com:3478");
        } else {
            candidates.add("stun.l.google.com:19302");
        }

        int prevTimeout = 0;
        try {
            prevTimeout = sock.getSoTimeout();
            sock.setSoTimeout(1200);
        } catch (Exception ignored) {
        }

        try {
            for (String raw : candidates) {
                String cleaned = raw.replaceFirst("(?i)^stuns?:", "").trim();
                int port = 3478;
                String host = cleaned;
                int colon = cleaned.lastIndexOf(':');
                if (colon > 0 && colon < cleaned.length() - 1) {
                    host = cleaned.substring(0, colon).trim();
                    try {
                        port = Integer.parseInt(cleaned.substring(colon + 1).trim());
                    } catch (Exception ignored) {
                        port = 3478;
                    }
                } else if (cleaned.toLowerCase(Locale.US).contains("google.com")) {
                    port = 19302;
                }
                if (host.isEmpty()) continue;

                try {
                    InetAddress stunAddr = null;
                    InetAddress[] all = InetAddress.getAllByName(host);
                    for (InetAddress a : all) {
                        if (a instanceof Inet4Address) {
                            stunAddr = a;
                            break;
                        }
                    }
                    if (stunAddr == null && all.length > 0) {
                        stunAddr = all[0];
                    }
                    if (stunAddr == null) continue;
                    byte[] txId = new byte[12];
                    random.nextBytes(txId);

                    byte[] req = new byte[20];
                    // Message Type: Binding Request (0x0001)
                    req[0] = 0x00;
                    req[1] = 0x01;
                    // Message Length: 0
                    req[2] = 0x00;
                    req[3] = 0x00;
                    // Magic Cookie: 0x2112A442
                    req[4] = 0x21;
                    req[5] = 0x12;
                    req[6] = (byte) 0xA4;
                    req[7] = 0x42;
                    System.arraycopy(txId, 0, req, 8, 12);

                    sock.send(new DatagramPacket(req, req.length, stunAddr, port));

                    byte[] respBuf = new byte[512];
                    long deadline = System.currentTimeMillis() + 1200L;
                    while (System.currentTimeMillis() < deadline) {
                        DatagramPacket resp = new DatagramPacket(respBuf, respBuf.length);
                        sock.receive(resp);
                        int len = resp.getLength();
                        if (len < 20) continue;
                        // Binding Success Response = 0x0101
                        if (respBuf[0] != 0x01 || respBuf[1] != 0x01) continue;
                        if (respBuf[4] != 0x21 || respBuf[5] != 0x12 || respBuf[6] != (byte) 0xA4 || respBuf[7] != 0x42) continue;
                        boolean txMatch = true;
                        for (int i = 0; i < 12; i++) {
                            if (respBuf[8 + i] != txId[i]) {
                                txMatch = false;
                                break;
                            }
                        }
                        if (!txMatch) continue;

                        int msgLen = ((respBuf[2] & 0xFF) << 8) | (respBuf[3] & 0xFF);
                        int end = Math.min(len, 20 + msgLen);
                        int pos = 20;
                        String mappedIp = null;
                        int mappedPort = 0;
                        while (pos + 4 <= end) {
                            int attrType = ((respBuf[pos] & 0xFF) << 8) | (respBuf[pos + 1] & 0xFF);
                            int attrLen = ((respBuf[pos + 2] & 0xFF) << 8) | (respBuf[pos + 3] & 0xFF);
                            pos += 4;
                            if (pos + attrLen > end) break;
                            if (attrType == 0x0020 && attrLen >= 8 && respBuf[pos + 1] == 0x01) {
                                // XOR-MAPPED-ADDRESS (IPv4)
                                int rawPort = ((respBuf[pos + 2] & 0xFF) << 8) | (respBuf[pos + 3] & 0xFF);
                                mappedPort = rawPort ^ 0x2112;
                                int b0 = (respBuf[pos + 4] & 0xFF) ^ 0x21;
                                int b1 = (respBuf[pos + 5] & 0xFF) ^ 0x12;
                                int b2 = (respBuf[pos + 6] & 0xFF) ^ 0xA4;
                                int b3 = (respBuf[pos + 7] & 0xFF) ^ 0x42;
                                mappedIp = b0 + "." + b1 + "." + b2 + "." + b3;
                                break;
                            } else if (attrType == 0x0001 && attrLen >= 8 && respBuf[pos + 1] == 0x01 && mappedIp == null) {
                                // MAPPED-ADDRESS fallback
                                mappedPort = ((respBuf[pos + 2] & 0xFF) << 8) | (respBuf[pos + 3] & 0xFF);
                                mappedIp = (respBuf[pos + 4] & 0xFF) + "." + (respBuf[pos + 5] & 0xFF)
                                    + "." + (respBuf[pos + 6] & 0xFF) + "." + (respBuf[pos + 7] & 0xFF);
                            }
                            pos += attrLen;
                            int rem = attrLen % 4;
                            if (rem != 0) pos += (4 - rem);
                        }
                        if (mappedIp != null && mappedPort > 0) {
                            Log.d(TAG, "STUN OK via " + host + ":" + port + " -> " + mappedIp + ":" + mappedPort);
                            return new StunResult(mappedIp, mappedPort, host + ":" + port);
                        }
                    }
                } catch (Exception e) {
                    Log.w(TAG, "STUN attempt failed (" + host + ":" + port + "): " + e.getMessage());
                }
            }
        } finally {
            try {
                sock.setSoTimeout(prevTimeout);
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    private void discoverStunForCall(ActiveSipCall call) {
        if (call == null || call.rtpSocket == null || call.rtpSocket.isClosed()) return;
        StunResult res = discoverStunMappedAddress(call.rtpSocket, call.session.config.stunServer);
        if (res != null) {
            call.stunPublicIp = res.publicIp;
            call.stunPublicPort = res.publicPort;
            call.natMode = "stun";
        } else if (call.session.publicIp != null && !call.session.publicIp.isEmpty()) {
            call.natMode = "via_rport";
        } else {
            call.natMode = "local";
        }
        evaluateNatAndAlg(call);
    }

    private static void evaluateNatAndAlg(ActiveSipCall call) {
        if (call == null) return;
        boolean alg = false;
        String viaIp = call.session.publicIp;
        if (call.stunPublicIp != null && !call.stunPublicIp.isEmpty()
            && viaIp != null && !viaIp.isEmpty()
            && !isPrivateIpv4(call.stunPublicIp) && !isPrivateIpv4(viaIp)
            && !call.stunPublicIp.equals(viaIp)) {
            alg = true;
            Log.w(TAG, "SIP ALG suspected: STUN IP " + call.stunPublicIp + " != Via received IP " + viaIp);
        }
        InetAddress srv = call.session.serverAddr;
        if (srv != null && !isPrivateIpv4(srv.getHostAddress())
            && call.remoteRtpIp != null && !call.remoteRtpIp.isEmpty()
            && isPrivateIpv4(call.remoteRtpIp)) {
            alg = true;
            Log.w(TAG, "Private remote RTP IP " + call.remoteRtpIp + " behind public SIP server " + srv.getHostAddress());
        }
        call.algDetected = alg;
    }

    // =========================================================================
    // Active SIP Call State
    // =========================================================================
    private static class ActiveSipCall {
        final SipAccountSession session;
        final String callId;
        final String direction;
        final String remoteNumber;
        final String remoteDisplayName;
        final String fromTag;
        volatile String toTag;
        volatile String remoteUri;
        volatile String contactTarget;
        volatile String incomingVia;
        volatile List<String> incomingViaLines = new ArrayList<>();
        volatile List<String> recordRoutes = new ArrayList<>();
        volatile String incomingFrom;
        volatile String incomingTo;
        volatile int incomingCSeq = 1;
        volatile int inviteCSeq = 1;
        volatile String inviteBranch = "";
        volatile String remoteRtpIp = "";
        volatile int remoteRtpPort = 0;
        volatile int payloadType = 0; // 0 = PCMU, 8 = PCMA
        volatile int dtmfPayloadType = 101;
        volatile String remoteMediaDirection = "sendrecv";
        volatile String offeredCodecs = "";
        volatile boolean codecMismatch = false;
        final int localRtpPort;
        volatile DatagramSocket rtpSocket;
        volatile String stunPublicIp = "";
        volatile int stunPublicPort = 0;
        volatile String natMode = "local";
        volatile boolean algDetected = false;
        final long sdpSessionId = System.currentTimeMillis() / 1000L;
        volatile long sdpVersion = 1L;
        volatile boolean inviteAuthRetried = false;
        volatile boolean reInviteAuthRetried = false;
        volatile boolean reInviteInFlight = false;
        volatile boolean ackSent = false;
        volatile boolean userAnswered = false;
        volatile boolean answerInFlight = false;
        volatile boolean rejectInFlight = false;

        volatile String phase = "connecting";
        volatile long ringStartedAt = System.currentTimeMillis();
        volatile long startedAt = 0L;
        volatile boolean muted = false;
        volatile boolean speaker = false;
        volatile boolean bluetooth = false;
        volatile boolean hold = false;
        volatile String failureReason = null;
        volatile long lastTxPackets = 0L;
        volatile long lastRxPackets = 0L;
        volatile int lastRemoteSdpLen = 0;
        volatile String lastSdpConnSnippet = "";
        volatile boolean usedSdpIpFallback = false;
        volatile boolean lastMicReady = true;
        volatile boolean lastSpeakerReady = true;

        ActiveSipCall(
            SipAccountSession session,
            String callId,
            String direction,
            String remoteNumber,
            String remoteDisplayName,
            String fromTag,
            String toTag,
            int localRtpPort,
            DatagramSocket rtpSocket
        ) {
            this.session = session;
            this.callId = callId;
            this.direction = direction;
            this.remoteNumber = remoteNumber;
            this.remoteDisplayName = remoteDisplayName != null ? remoteDisplayName : "";
            this.fromTag = fromTag;
            this.toTag = toTag;
            this.localRtpPort = localRtpPort;
            this.rtpSocket = rtpSocket;
            this.remoteUri = "sip:" + remoteNumber + "@" + session.config.domain;
            this.contactTarget = this.remoteUri;
        }
    }

    // =========================================================================
    // Per-Account SIP Signaling Session (UDP / TCP)
    // =========================================================================
    private class SipAccountSession {
        volatile SipAccountConfig config;
        private volatile boolean running = false;
        private volatile boolean readLoopRunning = false;
        private volatile boolean registered = false;
        private volatile boolean registerInFlight = false;
        private volatile int regExpiresSec = 60;
        private volatile long lastRegisterAt = 0L;
        private volatile long registerStartMs = 0L;
        private volatile int lastRegisterCSeq = 0;
        private volatile InetAddress serverAddr = null;
        private volatile String localIp = "127.0.0.1";
        private volatile int localPort = 5060;
        private volatile String publicIp = null;
        private volatile int publicPort = 0;

        private DatagramSocket udpSocket = null;
        private Socket tcpSocket = null;
        private OutputStream tcpOut = null;

        private int cseq = 10;
        private final String regCallId = UUID.randomUUID().toString();
        private final String regFromTag = randomHex(8);
        private volatile boolean regAuthRetried = false;
        private volatile String lastSentContactIp = "";
        private volatile int lastSentContactPort = 0;
        private volatile long lastNatRefreshAt = 0L;
        private final Object sendLock = new Object();

        SipAccountSession(SipAccountConfig config) {
            this.config = config;
        }

        void updateConfig(SipAccountConfig cfg) {
            this.config = cfg;
        }

        String getLocalIp() {
            return publicIp != null && !publicIp.isEmpty() ? publicIp : localIp;
        }

        int getContactPort() {
            return publicPort > 0 ? publicPort : localPort;
        }

        void start() {
            if (running) {
                ensureReadLoopRunning();
                return;
            }
            running = true;
            ensureReadLoopRunning();
        }

        synchronized void ensureReadLoopRunning() {
            if (!running || readLoopRunning) return;
            readLoopRunning = true;
            executor.execute(() -> {
                try {
                    while (running) {
                        try {
                            ensureReady();
                            if (!registered) {
                                triggerRegister();
                            }
                            if ("TCP".equals(config.transport)) {
                                readTcpLoop();
                            } else {
                                readUdpLoop();
                            }
                        } catch (Exception e) {
                            if (!running) break;
                            registered = false;
                            resetSockets();
                            emitRegEvent(new RegistrationEvent(
                                config.id,
                                "failed",
                                0,
                                0,
                                e.getMessage() != null ? e.getMessage() : "Connection error"
                            ));
                            try {
                                Thread.sleep(3000L);
                            } catch (InterruptedException ignored) {
                                break;
                            }
                        }
                    }
                } finally {
                    readLoopRunning = false;
                }
            });
        }

        void markNetworkLost() {
            if (!running) return;
            registered = false;
            publicIp = null;
            publicPort = 0;
        }

        void onNetworkChanged() {
            if (!running) return;
            ActiveSipCall cur = activeCall;
            if (cur != null && cur.session == this && "active".equals(cur.phase)) {
                return; // Avoid dropping an active call during brief capability updates
            }
            Log.d(TAG, "Network changed for SIP " + config.shortLabel + " — resetting socket & re-registering");
            registered = false;
            serverAddr = null;
            publicIp = null;
            publicPort = 0;
            lastSentContactIp = "";
            lastSentContactPort = 0;
            resetSockets();
            ensureReadLoopRunning();
            triggerRegister();
        }

        private synchronized void resetSockets() {
            try {
                if (udpSocket != null) udpSocket.close();
            } catch (Exception ignored) {
            }
            try {
                if (tcpSocket != null) tcpSocket.close();
            } catch (Exception ignored) {
            }
            udpSocket = null;
            tcpSocket = null;
            tcpOut = null;
        }

        synchronized void ensureReady() throws IOException {
            if ("TLS".equals(config.transport)) {
                throw new IOException("TLS calling requires UDP or TCP in built-in engine");
            }
            if (serverAddr == null) {
                serverAddr = InetAddress.getByName(config.host);
            }
            if ("TCP".equals(config.transport)) {
                if (tcpSocket == null || tcpSocket.isClosed() || !tcpSocket.isConnected()) {
                    tcpSocket = new Socket();
                    tcpSocket.connect(new InetSocketAddress(serverAddr, config.port), 6000);
                    tcpSocket.setSoTimeout(30000);
                    tcpOut = tcpSocket.getOutputStream();
                    localIp = tcpSocket.getLocalAddress() != null
                        ? tcpSocket.getLocalAddress().getHostAddress()
                        : getLocalIpForTarget(serverAddr, config.port);
                    if (localIp == null || localIp.startsWith("0.") || localIp.equals("127.0.0.1")) {
                        localIp = getLocalIpForTarget(serverAddr, config.port);
                    }
                    localPort = tcpSocket.getLocalPort();
                }
            } else {
                if (udpSocket == null || udpSocket.isClosed()) {
                    udpSocket = new DatagramSocket();
                    udpSocket.setSoTimeout(5000);
                    localIp = getLocalIpForTarget(serverAddr, config.port);
                    localPort = udpSocket.getLocalPort();
                }
            }
        }

        void close() {
            running = false;
            registered = false;
            try {
                if (udpSocket != null) udpSocket.close();
            } catch (Exception ignored) {
            }
            try {
                if (tcpSocket != null) tcpSocket.close();
            } catch (Exception ignored) {
            }
            udpSocket = null;
            tcpSocket = null;
            tcpOut = null;
        }

        void sendKeepalive() {
            if (!running) return;
            try {
                byte[] crlf = "\r\n\r\n".getBytes(StandardCharsets.US_ASCII);
                sendRaw(crlf);
            } catch (Exception e) {
                Log.w(TAG, "Keepalive failed for " + config.shortLabel + ": " + e.getMessage());
                registered = false;
                resetSockets();
                ensureReadLoopRunning();
            }
        }

        void sendRaw(byte[] data) throws IOException {
            synchronized (sendLock) {
                ensureReady();
                if ("TCP".equals(config.transport)) {
                    tcpOut.write(data);
                    tcpOut.flush();
                } else {
                    DatagramPacket pkt = new DatagramPacket(data, data.length, serverAddr, config.port);
                    udpSocket.send(pkt);
                }
            }
        }

        void triggerRegister() {
            if (!running) return;
            long now = System.currentTimeMillis();
            if (registerInFlight && (now - registerStartMs) < 8000L) {
                return; // Prevent duplicate concurrent REGISTER bursts
            }
            registerInFlight = true;
            executor.execute(() -> {
                try {
                    regAuthRetried = false;
                    registerStartMs = System.currentTimeMillis();
                    sendRegister(null, false);
                } catch (Exception e) {
                    registerInFlight = false;
                    emitRegEvent(new RegistrationEvent(
                        config.id,
                        "failed",
                        0,
                        0,
                        e.getMessage() != null ? e.getMessage() : "Register failed"
                    ));
                }
            });
        }

        private void sendRegister(String authHeader, boolean proxyAuth) throws IOException {
            int seq = ++cseq;
            lastRegisterCSeq = seq;
            String branch = "z9hG4bK" + randomHex(8);
            String transport = "TCP".equals(config.transport) ? "TCP" : "UDP";
            String reqUri = "sip:" + config.domain;
            String aor = "sip:" + config.username + "@" + config.domain;
            String contactIp = getLocalIp();
            int contactPort = getContactPort();
            lastSentContactIp = contactIp;
            lastSentContactPort = contactPort;
            String contact = "<sip:" + config.username + "@" + contactIp + ":" + contactPort
                + ";transport=" + transport.toLowerCase(Locale.US) + ">";

            StringBuilder sb = new StringBuilder();
            sb.append("REGISTER ").append(reqUri).append(" SIP/2.0\r\n");
            sb.append("Via: SIP/2.0/").append(transport).append(" ")
              .append(getLocalIp()).append(":").append(getContactPort())
              .append(";rport;branch=").append(branch).append("\r\n");
            sb.append("Max-Forwards: 70\r\n");
            sb.append("From: <").append(aor).append(">;tag=").append(regFromTag).append("\r\n");
            sb.append("To: <").append(aor).append(">\r\n");
            sb.append("Call-ID: ").append(regCallId).append("\r\n");
            sb.append("CSeq: ").append(seq).append(" REGISTER\r\n");
            sb.append("Contact: ").append(contact).append(";expires=").append(regExpiresSec).append("\r\n");
            sb.append("Expires: ").append(regExpiresSec).append("\r\n");
            sb.append("User-Agent: ProDialer/1.0\r\n");
            sb.append("Allow: INVITE, ACK, CANCEL, BYE, OPTIONS\r\n");
            if (authHeader != null && !authHeader.isEmpty()) {
                sb.append(proxyAuth ? "Proxy-Authorization: " : "Authorization: ")
                  .append(authHeader).append("\r\n");
            }
            sb.append("Content-Length: 0\r\n\r\n");
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        private String buildLocalSdp(ActiveSipCall call, boolean isAnswer, String dirAttr) {
            String ip = (call.stunPublicIp != null && !call.stunPublicIp.isEmpty())
                ? call.stunPublicIp
                : getLocalIp();
            int rtpPort = (call.stunPublicPort > 0) ? call.stunPublicPort : call.localRtpPort;
            long ver = call.sdpVersion++;
            String dir = (dirAttr != null && !dirAttr.isEmpty()) ? dirAttr : "sendrecv";
            StringBuilder sdp = new StringBuilder();
            sdp.append("v=0\r\n");
            sdp.append("o=").append(config.username).append(" ").append(call.sdpSessionId).append(" ").append(ver)
               .append(" IN IP4 ").append(ip).append("\r\n");
            sdp.append("s=ProDialer\r\n");
            sdp.append("c=IN IP4 ").append(ip).append("\r\n");
            sdp.append("t=0 0\r\n");
            if (isAnswer) {
                int pt = (call.payloadType == 8) ? 8 : 0;
                int dtmfPt = call.dtmfPayloadType > 0 ? call.dtmfPayloadType : 101;
                sdp.append("m=audio ").append(rtpPort).append(" RTP/AVP ").append(pt).append(" ").append(dtmfPt).append("\r\n");
                if (pt == 8) {
                    sdp.append("a=rtpmap:8 PCMA/8000\r\n");
                } else {
                    sdp.append("a=rtpmap:0 PCMU/8000\r\n");
                }
                sdp.append("a=rtpmap:").append(dtmfPt).append(" telephone-event/8000\r\n");
                sdp.append("a=fmtp:").append(dtmfPt).append(" 0-16\r\n");
            } else {
                String order = (call.payloadType == 8) ? "8 0 101" : "0 8 101";
                sdp.append("m=audio ").append(rtpPort).append(" RTP/AVP ").append(order).append("\r\n");
                sdp.append("a=rtpmap:0 PCMU/8000\r\n");
                sdp.append("a=rtpmap:8 PCMA/8000\r\n");
                sdp.append("a=rtpmap:101 telephone-event/8000\r\n");
                sdp.append("a=fmtp:101 0-16\r\n");
            }
            sdp.append("a=ptime:20\r\n");
            sdp.append("a=").append(dir).append("\r\n");
            return sdp.toString();
        }

        private void appendRouteHeaders(StringBuilder sb, ActiveSipCall call) {
            if (call == null || call.recordRoutes == null || call.recordRoutes.isEmpty()) return;
            for (String rr : call.recordRoutes) {
                if (rr != null && !rr.trim().isEmpty()) {
                    sb.append("Route: ").append(rr.trim()).append("\r\n");
                }
            }
        }

        private void appendViaHeaders(StringBuilder sb, ActiveSipCall call) {
            if (call != null && call.incomingViaLines != null && !call.incomingViaLines.isEmpty()) {
                for (String v : call.incomingViaLines) {
                    sb.append("Via: ").append(v).append("\r\n");
                }
            } else if (call != null && call.incomingVia != null) {
                sb.append("Via: ").append(call.incomingVia).append("\r\n");
            }
        }

        void sendInvite(ActiveSipCall call, String authHeader, boolean proxyAuth, String dirAttr, boolean inDialog) throws IOException {
            int seq = ++cseq;
            call.inviteCSeq = seq;
            call.inviteBranch = "z9hG4bK" + randomHex(8);
            call.reInviteInFlight = inDialog;
            String transport = "TCP".equals(config.transport) ? "TCP" : "UDP";
            String fromHeader;
            String toHeader;
            String reqUri;
            if (inDialog && "incoming".equals(call.direction)) {
                reqUri = call.contactTarget != null && !call.contactTarget.isEmpty() ? call.contactTarget : call.remoteUri;
                fromHeader = addTagIfMissing(call.incomingTo, call.toTag);
                toHeader = call.incomingFrom;
            } else {
                String fromAor = "sip:" + config.username + "@" + config.domain;
                reqUri = inDialog && call.contactTarget != null && !call.contactTarget.isEmpty() ? call.contactTarget : call.remoteUri;
                fromHeader = "\"" + config.username + "\" <" + fromAor + ">;tag=" + call.fromTag;
                toHeader = "<" + call.remoteUri + ">"
                    + (inDialog && call.toTag != null && !call.toTag.isEmpty() ? ";tag=" + call.toTag : "");
            }
            String contact = "<sip:" + config.username + "@" + getLocalIp() + ":" + getContactPort()
                + ";transport=" + transport.toLowerCase(Locale.US) + ">";
            String sdp = buildLocalSdp(call, false, dirAttr != null ? dirAttr : "sendrecv");
            byte[] sdpBytes = sdp.getBytes(StandardCharsets.UTF_8);

            StringBuilder sb = new StringBuilder();
            sb.append("INVITE ").append(reqUri).append(" SIP/2.0\r\n");
            sb.append("Via: SIP/2.0/").append(transport).append(" ")
              .append(getLocalIp()).append(":").append(getContactPort())
              .append(";rport;branch=").append(call.inviteBranch).append("\r\n");
            if (inDialog) {
                appendRouteHeaders(sb, call);
            }
            sb.append("Max-Forwards: 70\r\n");
            sb.append("From: ").append(fromHeader).append("\r\n");
            sb.append("To: ").append(toHeader).append("\r\n");
            sb.append("Call-ID: ").append(call.callId).append("\r\n");
            sb.append("CSeq: ").append(seq).append(" INVITE\r\n");
            sb.append("Contact: ").append(contact).append("\r\n");
            sb.append("User-Agent: ProDialer/1.0\r\n");
            sb.append("Allow: INVITE, ACK, CANCEL, BYE, OPTIONS\r\n");
            if (authHeader != null && !authHeader.isEmpty()) {
                sb.append(proxyAuth ? "Proxy-Authorization: " : "Authorization: ")
                  .append(authHeader).append("\r\n");
            }
            sb.append("Content-Type: application/sdp\r\n");
            sb.append("Content-Length: ").append(sdpBytes.length).append("\r\n\r\n");
            sb.append(sdp);
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        void sendReInvite(ActiveSipCall call, String dirAttr, String authHeader, boolean proxyAuth) throws IOException {
            if (call == null) return;
            if (authHeader == null) call.reInviteAuthRetried = false;
            sendInvite(call, authHeader, proxyAuth, dirAttr, true);
        }

        private void sendAck(ActiveSipCall call, int ackCSeq, String ackBranch, boolean is2xx) throws IOException {
            String transport = "TCP".equals(config.transport) ? "TCP" : "UDP";
            String reqUri = is2xx && call.contactTarget != null && !call.contactTarget.isEmpty()
                ? call.contactTarget : call.remoteUri;
            String fromHeader;
            String toHeader;
            if (is2xx && "incoming".equals(call.direction)) {
                fromHeader = addTagIfMissing(call.incomingTo, call.toTag);
                toHeader = call.incomingFrom;
            } else {
                String fromAor = "sip:" + config.username + "@" + config.domain;
                fromHeader = "\"" + config.username + "\" <" + fromAor + ">;tag=" + call.fromTag;
                toHeader = "<" + call.remoteUri + ">"
                    + (call.toTag != null && !call.toTag.isEmpty() ? ";tag=" + call.toTag : "");
            }
            String branch = is2xx ? ("z9hG4bK" + randomHex(8)) : ackBranch;

            StringBuilder sb = new StringBuilder();
            sb.append("ACK ").append(reqUri).append(" SIP/2.0\r\n");
            sb.append("Via: SIP/2.0/").append(transport).append(" ")
              .append(getLocalIp()).append(":").append(getContactPort())
              .append(";rport;branch=").append(branch).append("\r\n");
            if (is2xx) {
                appendRouteHeaders(sb, call);
            }
            sb.append("Max-Forwards: 70\r\n");
            sb.append("From: ").append(fromHeader).append("\r\n");
            sb.append("To: ").append(toHeader).append("\r\n");
            sb.append("Call-ID: ").append(call.callId).append("\r\n");
            sb.append("CSeq: ").append(ackCSeq).append(" ACK\r\n");
            sb.append("User-Agent: ProDialer/1.0\r\n");
            sb.append("Content-Length: 0\r\n\r\n");
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        void sendCancel(ActiveSipCall call) throws IOException {
            String transport = "TCP".equals(config.transport) ? "TCP" : "UDP";
            String fromAor = "sip:" + config.username + "@" + config.domain;
            StringBuilder sb = new StringBuilder();
            sb.append("CANCEL ").append(call.remoteUri).append(" SIP/2.0\r\n");
            sb.append("Via: SIP/2.0/").append(transport).append(" ")
              .append(getLocalIp()).append(":").append(getContactPort())
              .append(";rport;branch=").append(call.inviteBranch).append("\r\n");
            sb.append("Max-Forwards: 70\r\n");
            sb.append("From: \"").append(config.username).append("\" <").append(fromAor).append(">;tag=").append(call.fromTag).append("\r\n");
            sb.append("To: <").append(call.remoteUri).append(">\r\n");
            sb.append("Call-ID: ").append(call.callId).append("\r\n");
            sb.append("CSeq: ").append(call.inviteCSeq).append(" CANCEL\r\n");
            sb.append("User-Agent: ProDialer/1.0\r\n");
            sb.append("Content-Length: 0\r\n\r\n");
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        void sendBye(ActiveSipCall call) throws IOException {
            String transport = "TCP".equals(config.transport) ? "TCP" : "UDP";
            int seq = ++cseq;
            String branch = "z9hG4bK" + randomHex(8);
            String reqUri = call.contactTarget != null && !call.contactTarget.isEmpty() ? call.contactTarget : call.remoteUri;
            String fromHeader;
            String toHeader;
            if ("incoming".equals(call.direction)) {
                fromHeader = addTagIfMissing(call.incomingTo, call.toTag);
                toHeader = call.incomingFrom;
            } else {
                String fromAor = "sip:" + config.username + "@" + config.domain;
                fromHeader = "<" + fromAor + ">;tag=" + call.fromTag;
                toHeader = "<" + call.remoteUri + ">"
                    + (call.toTag != null && !call.toTag.isEmpty() ? ";tag=" + call.toTag : "");
            }

            StringBuilder sb = new StringBuilder();
            sb.append("BYE ").append(reqUri).append(" SIP/2.0\r\n");
            sb.append("Via: SIP/2.0/").append(transport).append(" ")
              .append(getLocalIp()).append(":").append(getContactPort())
              .append(";rport;branch=").append(branch).append("\r\n");
            appendRouteHeaders(sb, call);
            sb.append("Max-Forwards: 70\r\n");
            sb.append("From: ").append(fromHeader).append("\r\n");
            sb.append("To: ").append(toHeader).append("\r\n");
            sb.append("Call-ID: ").append(call.callId).append("\r\n");
            sb.append("CSeq: ").append(seq).append(" BYE\r\n");
            sb.append("User-Agent: ProDialer/1.0\r\n");
            sb.append("Content-Length: 0\r\n\r\n");
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        void send200OkForInvite(ActiveSipCall call) throws IOException {
            send200OkForInvite(call, call.hold ? "sendonly" : "sendrecv");
        }

        void send200OkForInvite(ActiveSipCall call, String dirAttr) throws IOException {
            // Protocol-level hard lock: NEVER send 200 OK for an incoming INVITE
            // until the user explicitly taps the Answer button.
            if ("incoming".equals(call.direction) && !call.userAnswered && !"active".equals(call.phase)) {
                Log.w(TAG, "Blocked premature 200 OK for incoming call " + call.callId + " (phase=" + call.phase + ")");
                return;
            }
            if (call.rejectInFlight) {
                return;
            }
            String transport = "TCP".equals(config.transport) ? "TCP" : "UDP";
            String contact = "<sip:" + config.username + "@" + getLocalIp() + ":" + getContactPort()
                + ";transport=" + transport.toLowerCase(Locale.US) + ">";
            String sdp = buildLocalSdp(call, true, dirAttr);
            byte[] sdpBytes = sdp.getBytes(StandardCharsets.UTF_8);

            StringBuilder sb = new StringBuilder();
            sb.append("SIP/2.0 200 OK\r\n");
            appendViaHeaders(sb, call);
            if ("incoming".equals(call.direction)) {
                for (String rr : call.recordRoutes) {
                    sb.append("Record-Route: ").append(rr).append("\r\n");
                }
            }
            if (call.incomingFrom != null) sb.append("From: ").append(call.incomingFrom).append("\r\n");
            sb.append("To: ").append(addTagIfMissing(call.incomingTo, call.toTag)).append("\r\n");
            sb.append("Call-ID: ").append(call.callId).append("\r\n");
            sb.append("CSeq: ").append(call.incomingCSeq).append(" INVITE\r\n");
            sb.append("Contact: ").append(contact).append("\r\n");
            sb.append("Content-Type: application/sdp\r\n");
            sb.append("Content-Length: ").append(sdpBytes.length).append("\r\n\r\n");
            sb.append(sdp);
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        void sendSimpleResponseForInvite(ActiveSipCall call, int code, String reason) throws IOException {
            StringBuilder sb = new StringBuilder();
            sb.append("SIP/2.0 ").append(code).append(" ").append(reason).append("\r\n");
            appendViaHeaders(sb, call);
            if (call.incomingFrom != null) sb.append("From: ").append(call.incomingFrom).append("\r\n");
            sb.append("To: ").append(addTagIfMissing(call.incomingTo, call.toTag)).append("\r\n");
            sb.append("Call-ID: ").append(call.callId).append("\r\n");
            sb.append("CSeq: ").append(call.incomingCSeq).append(" INVITE\r\n");
            sb.append("Content-Length: 0\r\n\r\n");
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        private void sendSimpleResponse(Map<String, String> headers, List<String> viaLines, String method, int code, String reason) throws IOException {
            StringBuilder sb = new StringBuilder();
            sb.append("SIP/2.0 ").append(code).append(" ").append(reason).append("\r\n");
            if (viaLines != null && !viaLines.isEmpty()) {
                for (String v : viaLines) sb.append("Via: ").append(v).append("\r\n");
            } else {
                String via = headers.get("via");
                if (via != null) sb.append("Via: ").append(via).append("\r\n");
            }
            String from = headers.get("from");
            String to = headers.get("to");
            String cid = headers.get("call-id");
            String cs = headers.get("cseq");
            if (from != null) sb.append("From: ").append(from).append("\r\n");
            if (to != null) sb.append("To: ").append(to).append("\r\n");
            if (cid != null) sb.append("Call-ID: ").append(cid).append("\r\n");
            if (cs != null) sb.append("CSeq: ").append(cs).append("\r\n");
            sb.append("Content-Length: 0\r\n\r\n");
            sendRaw(sb.toString().getBytes(StandardCharsets.UTF_8));
        }

        private void readUdpLoop() {
            byte[] buf = new byte[16384];
            int consecutiveErrors = 0;
            while (running) {
                try {
                    DatagramSocket sock = udpSocket;
                    if (sock == null || sock.isClosed()) {
                        ensureReady();
                        sock = udpSocket;
                        consecutiveErrors = 0;
                    }
                    if (sock == null || sock.isClosed()) {
                        Thread.sleep(1000L);
                        continue;
                    }
                    DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                    sock.receive(pkt);
                    consecutiveErrors = 0;
                    String msg = new String(pkt.getData(), pkt.getOffset(), pkt.getLength(), StandardCharsets.UTF_8);
                    if (msg.trim().isEmpty()) continue;
                    handleSipMessage(msg);
                } catch (SocketTimeoutException ignored) {
                    consecutiveErrors = 0;
                } catch (Exception e) {
                    if (!running) break;
                    consecutiveErrors++;
                    Log.w(TAG, "UDP read error (#" + consecutiveErrors + "): " + e.getMessage());
                    if (consecutiveErrors >= 2 || udpSocket == null || udpSocket.isClosed()) {
                        registered = false;
                        resetSockets();
                        try {
                            Thread.sleep(1500L);
                        } catch (InterruptedException ignored) {
                            break;
                        }
                        if (running) {
                            try {
                                ensureReady();
                                triggerRegister();
                            } catch (Exception ignored) {
                            }
                        }
                        consecutiveErrors = 0;
                    }
                }
            }
        }

        private void readTcpLoop() {
            while (running) {
                try {
                    ensureReady();
                    InputStream in = tcpSocket.getInputStream();
                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    byte[] chunk = new byte[4096];
                    while (running) {
                        int n = in.read(chunk);
                        if (n < 0) break;
                        buffer.write(chunk, 0, n);
                        while (true) {
                            String all = buffer.toString("UTF-8");
                            int headerEnd = all.indexOf("\r\n\r\n");
                            if (headerEnd < 0) break;
                            String headerPart = all.substring(0, headerEnd);
                            int contentLen = parseContentLength(headerPart);
                            int totalHeaderBytes = headerPart.getBytes(StandardCharsets.UTF_8).length + 4;
                            byte[] allBytes = buffer.toByteArray();
                            if (allBytes.length < totalHeaderBytes + contentLen) break;
                            String fullMsg = new String(allBytes, 0, totalHeaderBytes + contentLen, StandardCharsets.UTF_8);
                            buffer.reset();
                            if (allBytes.length > totalHeaderBytes + contentLen) {
                                buffer.write(allBytes, totalHeaderBytes + contentLen, allBytes.length - (totalHeaderBytes + contentLen));
                            }
                            if (!fullMsg.trim().isEmpty()) {
                                handleSipMessage(fullMsg);
                            }
                        }
                    }
                } catch (Exception e) {
                    if (!running) break;
                    Log.w(TAG, "TCP read error, reconnecting: " + e.getMessage());
                }
                if (!running) break;
                registered = false;
                try {
                    if (tcpSocket != null) tcpSocket.close();
                } catch (Exception ignored) {
                }
                tcpSocket = null;
                tcpOut = null;
                try {
                    Thread.sleep(3000L);
                } catch (InterruptedException ignored) {
                    break;
                }
                if (running) triggerRegister();
            }
        }

        private void handleSipMessage(String raw) {
            int splitIdx = raw.indexOf("\r\n\r\n");
            int sepLen = 4;
            if (splitIdx < 0) {
                splitIdx = raw.indexOf("\n\n");
                sepLen = 2;
            }
            String headerBlock = splitIdx >= 0 ? raw.substring(0, splitIdx) : raw;
            String body = splitIdx >= 0 ? raw.substring(splitIdx + sepLen) : "";
            String[] lines = headerBlock.split("\\r?\\n");
            if (lines.length == 0) return;
            String startLine = lines[0].trim();

            Map<String, String> headers = new HashMap<>();
            List<String> viaLines = new ArrayList<>();
            List<String> recordRoutes = new ArrayList<>();
            for (int i = 1; i < lines.length; i++) {
                int colon = lines[i].indexOf(':');
                if (colon <= 0) continue;
                String k = lines[i].substring(0, colon).trim().toLowerCase(Locale.US);
                String v = lines[i].substring(colon + 1).trim();
                // Compact header normalization
                if ("v".equals(k)) k = "via";
                else if ("f".equals(k)) k = "from";
                else if ("t".equals(k)) k = "to";
                else if ("i".equals(k)) k = "call-id";
                else if ("m".equals(k)) k = "contact";
                else if ("l".equals(k)) k = "content-length";
                else if ("c".equals(k)) k = "content-type";
                if ("via".equals(k)) viaLines.add(v);
                if ("record-route".equals(k)) recordRoutes.add(v);
                if (!headers.containsKey(k)) {
                    headers.put(k, v);
                }
            }

            // Learn NAT-mapped address from Via received/rport
            learnPublicAddressFromVia(headers.get("via"));

            if (startLine.startsWith("SIP/2.0 ")) {
                handleResponse(startLine, headers, recordRoutes, body);
            } else {
                handleRequest(startLine, headers, viaLines, recordRoutes, body);
            }
        }

        private void learnPublicAddressFromVia(String via) {
            if (via == null) return;
            Matcher rec = Pattern.compile(";received=([0-9.]+)").matcher(via);
            if (rec.find()) publicIp = rec.group(1);
            Matcher rp = Pattern.compile(";rport=([0-9]+)").matcher(via);
            if (rp.find()) {
                try {
                    publicPort = Integer.parseInt(rp.group(1));
                } catch (Exception ignored) {
                }
            }
        }

        private void handleResponse(String statusLine, Map<String, String> headers, List<String> recordRoutes, String body) {
            String[] parts = statusLine.split("\\s+", 3);
            if (parts.length < 2) return;
            int code;
            try {
                code = Integer.parseInt(parts[1]);
            } catch (Exception e) {
                return;
            }
            String reason = parts.length >= 3 ? parts[2] : "";
            String cseqHdr = headers.get("cseq");
            if (cseqHdr == null) return;
            String[] cseqParts = cseqHdr.trim().split("\\s+");
            int respCSeq = 0;
            try {
                respCSeq = Integer.parseInt(cseqParts[0]);
            } catch (Exception ignored) {
            }
            String method = cseqParts.length >= 2 ? cseqParts[1].toUpperCase(Locale.US) : "";

            if ("REGISTER".equals(method)) {
                if (respCSeq > 0 && lastRegisterCSeq > 0 && respCSeq < lastRegisterCSeq) {
                    return; // Ignore delayed stale REGISTER responses
                }
                handleRegisterResponse(code, reason, headers);
                return;
            }

            if ("INVITE".equals(method)) {
                ActiveSipCall call = activeCall;
                String callId = headers.get("call-id");
                if (call == null || !call.callId.equals(callId)) return;
                // Strictly ignore stale responses from a previous CSeq (e.g. pre-auth 401/407 INVITE)
                if (respCSeq > 0 && call.inviteCSeq > 0 && respCSeq != call.inviteCSeq) {
                    Log.d(TAG, "Ignoring stale INVITE response " + code + " cseq=" + respCSeq + " != " + call.inviteCSeq);
                    return;
                }

                String toTag = extractTag(headers.get("to"));
                if (toTag != null && !toTag.isEmpty() && !call.reInviteInFlight) call.toTag = toTag;
                String contactUri = extractUriFromHeader(headers.get("contact"));
                if (contactUri != null && !contactUri.isEmpty()) call.contactTarget = contactUri;
                // RFC 3261 §12.2.1.1: UAC reverses Record-Route set for Route headers
                if (recordRoutes != null && !recordRoutes.isEmpty() && !call.reInviteInFlight) {
                    List<String> rev = new ArrayList<>(recordRoutes);
                    Collections.reverse(rev);
                    call.recordRoutes = rev;
                }

                if (code == 100 || code == 180 || code == 183) {
                    if (!call.reInviteInFlight && !"active".equals(call.phase)) {
                        call.phase = "connecting";
                    }
                    // Many IPTSPs send early SDP in 180 Ringing or 183 Session Progress and omit it in 200 OK
                    if ((code == 180 || code == 183) && body != null && body.toLowerCase(Locale.US).contains("m=audio")) {
                        stopOutgoingRingback();
                        applyRemoteSdp(call, body);
                        executor.execute(() -> startMedia(call));
                    } else if (code == 180 && "outgoing".equals(call.direction) && !"active".equals(call.phase)) {
                        // No early media SDP yet — play local ringback so caller hears ringing
                        startOutgoingRingback();
                    }
                    postCallNotification(call);
                    emitCallSnapshot(call, null);
                } else if ((code == 401 || code == 407) && (!call.reInviteInFlight ? !call.inviteAuthRetried : !call.reInviteAuthRetried)) {
                    boolean wasReInvite = call.reInviteInFlight;
                    if (wasReInvite) call.reInviteAuthRetried = true;
                    else call.inviteAuthRetried = true;
                    try {
                        sendAck(call, respCSeq, call.inviteBranch, false);
                        boolean isProxy = (code == 407);
                        String challenge = headers.get(isProxy ? "proxy-authenticate" : "www-authenticate");
                        String authHdr = buildDigestAuthHeader(challenge, "INVITE", wasReInvite ? call.contactTarget : call.remoteUri);
                        if (authHdr != null) {
                            sendInvite(call, authHdr, isProxy, wasReInvite ? (call.hold ? "sendonly" : "sendrecv") : "sendrecv", wasReInvite);
                        } else if (!wasReInvite) {
                            cleanupCall(call, "SIP authentication failed (" + code + ")");
                        } else {
                            call.reInviteInFlight = false;
                        }
                    } catch (Exception e) {
                        if (!wasReInvite) cleanupCall(call, "INVITE auth failed: " + e.getMessage());
                        else call.reInviteInFlight = false;
                    }
                } else if (code >= 200 && code < 300) {
                    boolean wasReInvite = call.reInviteInFlight;
                    call.reInviteInFlight = false;
                    stopOutgoingRingback();
                    try {
                        if (body != null && !body.trim().isEmpty()) {
                            applyRemoteSdp(call, body);
                        }
                        sendAck(call, respCSeq, call.inviteBranch, true);
                        call.ackSent = true;
                        call.phase = "active";
                        if (call.startedAt == 0L) call.startedAt = System.currentTimeMillis();
                        executor.execute(() -> startMedia(call));
                        postCallNotification(call);
                        emitCallSnapshot(call, null);
                    } catch (Exception e) {
                        if (!wasReInvite) cleanupCall(call, "Audio setup error: " + e.getMessage());
                    }
                } else if (code >= 300) {
                    boolean wasReInvite = call.reInviteInFlight;
                    call.reInviteInFlight = false;
                    try {
                        sendAck(call, respCSeq, call.inviteBranch, false);
                    } catch (Exception ignored) {
                    }
                    if (!wasReInvite) {
                        cleanupCall(call, "SIP " + code + (reason.isEmpty() ? "" : " " + reason));
                    } else {
                        Log.w(TAG, "re-INVITE rejected: " + code + " " + reason);
                    }
                }
            }
        }

        private void handleRegisterResponse(int code, String reason, Map<String, String> headers) {
            registerInFlight = false;
            int latency = registerStartMs > 0 ? (int) Math.max(1, System.currentTimeMillis() - registerStartMs) : 0;
            if (code >= 200 && code < 300) {
                registered = true;
                lastRegisterAt = System.currentTimeMillis();
                String expHdr = headers.get("expires");
                int granted = -1;
                if (expHdr != null) {
                    try {
                        granted = Integer.parseInt(expHdr.trim());
                    } catch (Exception ignored) {
                    }
                }
                if (granted < 0) {
                    String contactHdr = headers.get("contact");
                    if (contactHdr != null) {
                        Matcher em = Pattern.compile("(?i);expires=([0-9]+)").matcher(contactHdr);
                        if (em.find()) {
                            try {
                                granted = Integer.parseInt(em.group(1));
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
                if (granted >= 30 && granted <= 3600) {
                    regExpiresSec = granted;
                }
                emitRegEvent(new RegistrationEvent(config.id, "registered", latency, code, null));
                // Whenever the server reports a different public NAT IP or rport than what we sent in Contact,
                // immediately re-REGISTER (with a 15s cooldown) so incoming INVITEs route to the live mapping.
                String curContactIp = getLocalIp();
                int curContactPort = getContactPort();
                long now = System.currentTimeMillis();
                if ((!curContactIp.equals(lastSentContactIp) || curContactPort != lastSentContactPort)
                    && (now - lastNatRefreshAt) > 15000L) {
                    lastNatRefreshAt = now;
                    Log.d(TAG, "Re-registering with updated NAT Contact " + curContactIp + ":" + curContactPort);
                    executor.execute(this::triggerRegister);
                }
            } else if (code == 423) {
                // Interval Too Brief: adjust Expires to Min-Expires and retry cleanly
                int minExp = 300;
                String minHdr = headers.get("min-expires");
                if (minHdr != null) {
                    try {
                        minExp = Math.max(60, Math.min(3600, Integer.parseInt(minHdr.trim())));
                    } catch (Exception ignored) {
                    }
                }
                regExpiresSec = minExp;
                try {
                    registerInFlight = true;
                    sendRegister(null, false);
                    return;
                } catch (Exception ignored) {
                    registerInFlight = false;
                }
                emitRegEvent(new RegistrationEvent(config.id, "failed", latency, code, "Interval too brief (" + minExp + "s)"));
            } else if ((code == 401 || code == 407) && !regAuthRetried) {
                regAuthRetried = true;
                boolean isProxy = (code == 407);
                String challenge = headers.get(isProxy ? "proxy-authenticate" : "www-authenticate");
                String authHdr = buildDigestAuthHeader(challenge, "REGISTER", "sip:" + config.domain);
                if (authHdr != null) {
                    try {
                        registerInFlight = true;
                        sendRegister(authHdr, isProxy);
                        return;
                    } catch (Exception ignored) {
                        registerInFlight = false;
                    }
                }
                registered = false;
                emitRegEvent(new RegistrationEvent(config.id, "failed", latency, code, "Auth failed (" + code + ")"));
            } else {
                registered = false;
                String msg = code == 401 || code == 403
                    ? "Wrong SIP username/password (" + code + ")"
                    : "SIP " + code + (reason.isEmpty() ? "" : " " + reason);
                emitRegEvent(new RegistrationEvent(config.id, "failed", latency, code, msg));
            }
        }

        private void handleRequest(String requestLine, Map<String, String> headers, List<String> viaLines, List<String> recordRoutes, String body) {
            String[] parts = requestLine.split("\\s+");
            if (parts.length < 2) return;
            String method = parts[0].toUpperCase(Locale.US);
            String callId = headers.get("call-id");

            try {
                if ("OPTIONS".equals(method)) {
                    sendSimpleResponse(headers, viaLines, method, 200, "OK");
                } else if ("INVITE".equals(method)) {
                    ActiveSipCall existing = activeCall;
                    // Duplicate / retransmitted INVITE or genuine in-dialog re-INVITE
                    if (existing != null && callId != null && existing.callId.equals(callId)) {
                        int invCSeq = existing.incomingCSeq;
                        try {
                            String cs = headers.get("cseq");
                            if (cs != null) invCSeq = Integer.parseInt(cs.split("\\s+")[0]);
                        } catch (Exception ignored) {
                        }
                        existing.incomingVia = headers.get("via");
                        existing.incomingViaLines = new ArrayList<>(viaLines);
                        String newContact = extractUriFromHeader(headers.get("contact"));
                        if (newContact != null && !newContact.isEmpty()) existing.contactTarget = newContact;

                        // CRITICAL: While an incoming call is still RINGING (before user taps Answer),
                        // a retransmitted INVITE must ONLY re-send 180 Ringing (RFC 3261 §17.2.1).
                        // NEVER send 200 OK or start RTP media here!
                        if ("incoming".equals(existing.direction) && !existing.userAnswered) {
                            if ("ringing".equals(existing.phase) && !existing.rejectInFlight) {
                                if (body != null && !body.trim().isEmpty()) {
                                    applyRemoteSdp(existing, body);
                                }
                                sendSimpleResponseForInvite(existing, 180, "Ringing");
                            }
                            return;
                        }

                        if (!"active".equals(existing.phase) || existing.rejectInFlight) {
                            return;
                        }

                        // Genuine in-dialog re-INVITE (higher CSeq) or retransmit of answered INVITE (same CSeq)
                        boolean isNewReInvite = invCSeq > existing.incomingCSeq;
                        boolean isAnsweredRetransmit = invCSeq == existing.incomingCSeq
                            && (existing.userAnswered || "outgoing".equals(existing.direction));
                        if (!isNewReInvite && !isAnsweredRetransmit) {
                            return;
                        }
                        existing.incomingFrom = headers.get("from");
                        existing.incomingTo = headers.get("to");
                        existing.incomingCSeq = invCSeq;
                        if (body != null && !body.trim().isEmpty()) {
                            applyRemoteSdp(existing, body);
                        }
                        String answerDir = "sendonly".equals(existing.remoteMediaDirection)
                            ? "recvonly"
                            : ("recvonly".equals(existing.remoteMediaDirection)
                                ? "sendonly"
                                : ("inactive".equals(existing.remoteMediaDirection) ? "inactive" : (existing.hold ? "sendonly" : "sendrecv")));
                        send200OkForInvite(existing, answerDir);
                        if (isNewReInvite) {
                            executor.execute(() -> startMedia(existing));
                            emitCallSnapshot(existing, null);
                        }
                        return;
                    }

                    // Guard against replayed/duplicate INVITEs right after a call ended or was rejected
                    if (callId != null && recentlyEndedCallIds.containsKey(callId)) {
                        Long endedAt = recentlyEndedCallIds.get(callId);
                        if (endedAt != null && (System.currentTimeMillis() - endedAt) < 15000L) {
                            sendSimpleResponse(headers, viaLines, method, 486, "Busy Here");
                            return;
                        }
                    }

                    if ("outgoing_only".equals(config.callMode) || existing != null) {
                        sendSimpleResponse(headers, viaLines, method, 486, "Busy Here");
                        return;
                    }
                    sendSimpleResponse(headers, viaLines, method, 100, "Trying");
                    String fromHdr = headers.get("from");
                    String callerNum = extractUserFromHeader(fromHdr);
                    String callerName = extractDisplayNameFromHeader(fromHdr);
                    int invCSeq = 1;
                    try {
                        String cs = headers.get("cseq");
                        if (cs != null) invCSeq = Integer.parseInt(cs.split("\\s+")[0]);
                    } catch (Exception ignored) {
                    }
                    DatagramSocket rtpSock = allocateLocalRtpSocket();
                    int localRtp = rtpSock != null ? rtpSock.getLocalPort() : 0;
                    ActiveSipCall call = new ActiveSipCall(
                        this,
                        callId != null ? callId : UUID.randomUUID().toString(),
                        "incoming",
                        callerNum,
                        callerName,
                        extractTag(fromHdr),
                        randomHex(8),
                        localRtp,
                        rtpSock
                    );
                    call.incomingVia = headers.get("via");
                    call.incomingViaLines = new ArrayList<>(viaLines);
                    if (recordRoutes != null && !recordRoutes.isEmpty()) {
                        call.recordRoutes = new ArrayList<>(recordRoutes);
                    }
                    call.incomingFrom = fromHdr;
                    call.incomingTo = headers.get("to");
                    call.incomingCSeq = invCSeq;
                    call.contactTarget = extractUriFromHeader(headers.get("contact"));
                    call.phase = "ringing";
                    call.ringStartedAt = System.currentTimeMillis();
                    applyRemoteSdp(call, body);
                    activeCall = call;

                    // Pre-discover STUN on background thread so answering 200 OK is instant
                    executor.execute(() -> discoverStunForCall(call));

                    acquireIncomingWakeLock();
                    MainActivity.wakeForIncomingCall(appContext);
                    sendSimpleResponseForInvite(call, 180, "Ringing");
                    startIncomingRingtone();
                    postCallNotification(call);
                    emitCallSnapshot(call, null);
                    tryBringActivityToFront();
                } else if ("BYE".equals(method)) {
                    sendSimpleResponse(headers, viaLines, method, 200, "OK");
                    ActiveSipCall call = activeCall;
                    if (call != null && call.callId.equals(callId)) {
                        cleanupCall(call, null);
                    }
                } else if ("CANCEL".equals(method)) {
                    sendSimpleResponse(headers, viaLines, method, 200, "OK");
                    ActiveSipCall call = activeCall;
                    if (call != null && call.callId.equals(callId)) {
                        try {
                            sendSimpleResponseForInvite(call, 487, "Request Terminated");
                        } catch (Exception ignored) {
                        }
                        cleanupCall(call, null);
                    }
                } else if ("ACK".equals(method)) {
                    ActiveSipCall call = activeCall;
                    if (call != null && call.callId.equals(callId) && "active".equals(call.phase)
                        && (call.userAnswered || "outgoing".equals(call.direction))) {
                        if (body != null && !body.trim().isEmpty()) {
                            applyRemoteSdp(call, body);
                        }
                        executor.execute(() -> startMedia(call));
                    }
                }
            } catch (Exception ignored) {
            }
        }

        private String buildDigestAuthHeader(String challenge, String method, String uri) {
            if (challenge == null || challenge.isEmpty()) return null;
            String realm = extractChallengeParam(challenge, "realm");
            String nonce = extractChallengeParam(challenge, "nonce");
            String qop = extractChallengeParam(challenge, "qop");
            String opaque = extractChallengeParam(challenge, "opaque");
            if (realm == null || nonce == null) return null;

            String ha1 = md5Hex(config.authUsername + ":" + realm + ":" + config.password);
            String ha2 = md5Hex(method + ":" + uri);
            String response;
            boolean useQopAuth = qop != null && qop.toLowerCase(Locale.US).contains("auth");
            String nc = "00000001";
            String cnonce = randomHex(8);
            if (useQopAuth) {
                response = md5Hex(ha1 + ":" + nonce + ":" + nc + ":" + cnonce + ":auth:" + ha2);
            } else {
                response = md5Hex(ha1 + ":" + nonce + ":" + ha2);
            }

            StringBuilder sb = new StringBuilder();
            sb.append("Digest username=\"").append(config.authUsername).append("\", ");
            sb.append("realm=\"").append(realm).append("\", ");
            sb.append("nonce=\"").append(nonce).append("\", ");
            sb.append("uri=\"").append(uri).append("\", ");
            sb.append("response=\"").append(response).append("\", algorithm=MD5");
            if (useQopAuth) {
                sb.append(", qop=auth, nc=").append(nc).append(", cnonce=\"").append(cnonce).append("\"");
            }
            if (opaque != null && !opaque.isEmpty()) {
                sb.append(", opaque=\"").append(opaque).append("\"");
            }
            return sb.toString();
        }
    }

    private static String sanitizeSdpIp(String raw) {
        if (raw == null) return null;
        String candidate = raw.trim();
        int slash = candidate.indexOf('/');
        if (slash > 0) candidate = candidate.substring(0, slash).trim();
        int semi = candidate.indexOf(';');
        if (semi > 0) candidate = candidate.substring(0, semi).trim();
        if (candidate.toLowerCase(Locale.US).startsWith("::ffff:")) {
            candidate = candidate.substring(7).trim();
        }
        if (candidate.isEmpty()
            || "0.0.0.0".equals(candidate)
            || "127.0.0.1".equals(candidate)
            || "::".equals(candidate)
            || "::1".equals(candidate)
            || "localhost".equalsIgnoreCase(candidate)) {
            return null;
        }
        return candidate;
    }

    private static String extractHostFromSipUri(String uri) {
        if (uri == null || uri.isEmpty()) return null;
        String s = uri.trim();
        int at = s.indexOf('@');
        if (at >= 0 && at + 1 < s.length()) {
            s = s.substring(at + 1);
        } else {
            s = s.replaceFirst("(?i)^sips?:", "");
        }
        int semi = s.indexOf(';');
        if (semi >= 0) s = s.substring(0, semi);
        int q = s.indexOf('?');
        if (q >= 0) s = s.substring(0, q);
        int gt = s.indexOf('>');
        if (gt >= 0) s = s.substring(0, gt);
        if (s.startsWith("[")) {
            int end = s.indexOf(']');
            return end > 1 ? s.substring(1, end) : null;
        }
        int colon = s.indexOf(':');
        if (colon > 0) s = s.substring(0, colon);
        return sanitizeSdpIp(s);
    }

    private static void applyRemoteSdp(ActiveSipCall call, String sdp) {
        if (call == null || sdp == null) return;
        call.lastRemoteSdpLen = sdp.length();
        if (sdp.trim().isEmpty()) return;

        String sessionIp = null;
        String mediaIp = null;
        String originIp = null;
        String rtcpIp = null;
        String connDebug = "";
        boolean inAudioSection = false;
        int port = 0;
        int chosenPt = -1;
        int dtmfPt = 101;
        String sessionDir = "sendrecv";
        String mediaDir = null;
        List<String> offeredPts = new ArrayList<>();
        Map<String, String> rtpmapNames = new HashMap<>();

        Pattern audioPat = Pattern.compile("(?i)^m\\s*=\\s*audio\\s+(\\d+)\\s+\\S+\\s+(.+)$");
        Pattern connPat = Pattern.compile("(?i)^c\\s*=\\s*\\S+\\s+IP[46]\\s+(\\S+)");
        Pattern origPat = Pattern.compile("(?i)^o\\s*=.*\\sIP[46]\\s+(\\S+)");
        Pattern rtcpPat = Pattern.compile("(?i)^a\\s*=\\s*rtcp:\\d+\\s+\\S+\\s+IP[46]\\s+(\\S+)");

        String[] lines = sdp.split("\\r?\\n|\\r");
        for (String raw : lines) {
            String line = raw.trim();
            if (line.isEmpty()) continue;
            if (line.length() >= 2 && (line.charAt(0) == 'm' || line.charAt(0) == 'M') && line.matches("(?i)^m\\s*=.*")) {
                Matcher am = audioPat.matcher(line);
                inAudioSection = am.matches();
                if (inAudioSection) {
                    offeredPts.clear();
                    try {
                        port = Integer.parseInt(am.group(1));
                    } catch (Exception ignored) {
                    }
                    String[] tok = am.group(2).trim().split("\\s+");
                    for (String t : tok) {
                        if (t.isEmpty()) continue;
                        offeredPts.add(t);
                        if (chosenPt < 0) {
                            if ("0".equals(t)) chosenPt = 0;
                            else if ("8".equals(t)) chosenPt = 8;
                        }
                    }
                }
            } else if (line.matches("(?i)^c\\s*=.*")) {
                if (connDebug.isEmpty()) {
                    connDebug = line.length() > 36 ? line.substring(0, 36) : line;
                }
                Matcher cm = connPat.matcher(line);
                if (cm.find()) {
                    String candidate = sanitizeSdpIp(cm.group(1));
                    if (candidate != null) {
                        if (inAudioSection) mediaIp = candidate;
                        else sessionIp = candidate;
                    }
                }
            } else if (line.matches("(?i)^o\\s*=.*")) {
                Matcher om = origPat.matcher(line);
                if (om.find()) {
                    String candidate = sanitizeSdpIp(om.group(1));
                    if (candidate != null) {
                        originIp = candidate;
                    }
                } else if (connDebug.isEmpty()) {
                    connDebug = line.length() > 36 ? line.substring(0, 36) : line;
                }
            } else if (inAudioSection && line.matches("(?i)^a\\s*=\\s*rtcp:.*")) {
                Matcher rm = rtcpPat.matcher(line);
                if (rm.find()) {
                    String candidate = sanitizeSdpIp(rm.group(1));
                    if (candidate != null) {
                        rtcpIp = candidate;
                    }
                }
            } else if (line.equalsIgnoreCase("a=sendonly") || line.equalsIgnoreCase("a=recvonly") || line.equalsIgnoreCase("a=inactive") || line.equalsIgnoreCase("a=sendrecv")) {
                String d = line.substring(2).toLowerCase(Locale.US);
                if (inAudioSection) mediaDir = d;
                else sessionDir = d;
            } else if (inAudioSection && line.regionMatches(true, 0, "a=rtpmap:", 0, 9)) {
                try {
                    String after = line.substring(9).trim();
                    String[] p = after.split("\\s+", 2);
                    if (p.length >= 2) {
                        String ptStr = p[0].trim();
                        String enc = p[1].trim();
                        int slash = enc.indexOf('/');
                        String codecName = slash > 0 ? enc.substring(0, slash).trim() : enc;
                        rtpmapNames.put(ptStr, codecName);
                        if (codecName.equalsIgnoreCase("telephone-event")) {
                            dtmfPt = Integer.parseInt(ptStr);
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        }

        // Build readable codec list for diagnostics
        StringBuilder codecList = new StringBuilder();
        for (String ptStr : offeredPts) {
            if (codecList.length() > 0) codecList.append(", ");
            String nm = rtpmapNames.get(ptStr);
            if (nm != null) codecList.append(nm);
            else if ("0".equals(ptStr)) codecList.append("PCMU");
            else if ("8".equals(ptStr)) codecList.append("PCMA");
            else if ("18".equals(ptStr)) codecList.append("G729");
            else if ("4".equals(ptStr)) codecList.append("G723");
            else if ("3".equals(ptStr)) codecList.append("GSM");
            else codecList.append("PT").append(ptStr);
        }
        if (codecList.length() > 0) {
            call.offeredCodecs = codecList.toString();
        }

        String finalIp = mediaIp != null ? mediaIp
            : (sessionIp != null ? sessionIp
            : (rtcpIp != null ? rtcpIp : originIp));

        boolean usedFallback = false;
        if ((finalIp == null || finalIp.isEmpty()) && port > 0) {
            if (call.remoteRtpIp != null && !call.remoteRtpIp.isEmpty()) {
                finalIp = call.remoteRtpIp;
            } else {
                // IPTSP omitted c=, sent 0.0.0.0/127.0.0.1/IPv6, or used a non-standard header:
                // fall back to signaling server/contact IP and let symmetric RTP lock onto the real sender
                String srvIp = (call.session.serverAddr != null) ? sanitizeSdpIp(call.session.serverAddr.getHostAddress()) : null;
                if (srvIp == null) srvIp = extractHostFromSipUri(call.contactTarget);
                if (srvIp == null) srvIp = sanitizeSdpIp(call.session.config.host);
                if (srvIp != null) {
                    finalIp = srvIp;
                    usedFallback = true;
                    Log.w(TAG, "SDP missing usable IP (" + connDebug + "); falling back to SIP host " + finalIp + ":" + port);
                }
            }
        }
        call.lastSdpConnSnippet = connDebug.isEmpty() ? "no_c_line" : connDebug;
        call.usedSdpIpFallback = usedFallback;
        if (finalIp != null && !finalIp.isEmpty()) call.remoteRtpIp = finalIp;
        if (port > 0) call.remoteRtpPort = port;
        call.remoteMediaDirection = mediaDir != null ? mediaDir : sessionDir;

        Log.d(TAG, "Parsed remote SDP (" + sdp.length() + "B): ip=" + call.remoteRtpIp
            + " (fallback=" + usedFallback + ", " + call.lastSdpConnSnippet + ")"
            + " port=" + call.remoteRtpPort + " dir=" + call.remoteMediaDirection + " codecs=[" + call.offeredCodecs + "]");

        if (!offeredPts.isEmpty() && port > 0) {
            if (chosenPt == 0 || chosenPt == 8) {
                call.payloadType = chosenPt;
                call.codecMismatch = false;
            } else {
                call.codecMismatch = true;
                call.failureReason = "Codec mismatch: offered [" + call.offeredCodecs + "], need PCMU/PCMA";
                Log.e(TAG, call.failureReason);
            }
        }
        call.dtmfPayloadType = dtmfPt;
    }

    private static int parseContentLength(String headerBlock) {
        Matcher m = Pattern.compile("(?im)^(?:content-length|l)\\s*:\\s*(\\d+)").matcher(headerBlock);
        if (m.find()) {
            try {
                return Integer.parseInt(m.group(1));
            } catch (Exception ignored) {
            }
        }
        return 0;
    }

    private static String extractTag(String hdr) {
        if (hdr == null) return "";
        Matcher m = Pattern.compile(";tag=([^;\\s>]+)").matcher(hdr);
        return m.find() ? m.group(1) : "";
    }

    private static String extractUriFromHeader(String hdr) {
        if (hdr == null) return "";
        Matcher m = Pattern.compile("<([^>]+)>").matcher(hdr);
        if (m.find()) return m.group(1).trim();
        Matcher m2 = Pattern.compile("(sips?:[^;\\s]+)").matcher(hdr);
        return m2.find() ? m2.group(1).trim() : "";
    }

    private static String extractUserFromHeader(String hdr) {
        String uri = extractUriFromHeader(hdr);
        if (uri.isEmpty()) return "";
        return sanitizeSipUser(uri);
    }

    private static String extractDisplayNameFromHeader(String hdr) {
        if (hdr == null) return "";
        Matcher m = Pattern.compile("^\\s*\"([^\"]+)\"").matcher(hdr);
        if (m.find()) return m.group(1).trim();
        return "";
    }

    private static String addTagIfMissing(String header, String tag) {
        if (header == null) return "";
        if (tag == null || tag.isEmpty() || header.contains(";tag=")) return header;
        return header + ";tag=" + tag;
    }

    private static String extractChallengeParam(String challenge, String key) {
        Matcher quoted = Pattern.compile("(?i)\\b" + key + "\\s*=\\s*\"([^\"]*)\"").matcher(challenge);
        if (quoted.find()) return quoted.group(1);
        Matcher bare = Pattern.compile("(?i)\\b" + key + "\\s*=\\s*([^,\\s]+)").matcher(challenge);
        return bare.find() ? bare.group(1) : null;
    }

    // =========================================================================
    // Full-Duplex G.711 (PCMU/PCMA) RTP Audio Engine
    // =========================================================================
    private static class RtpMediaEngine {
        private static final int RTP_RATE = 8000;
        private static final int FRAME_SAMPLES = 160; // 20 ms at 8 kHz

        private final DatagramSocket preboundSocket;
        private final int localPort;
        private volatile InetAddress remoteAddr;
        private volatile int remotePort;
        private volatile int payloadType;
        private final int dtmfPayloadType;

        private volatile boolean running = false;
        private volatile boolean muted = false;
        private volatile boolean hold = false;

        private DatagramSocket socket = null;
        private AudioRecord recorder = null;
        private int recordRate = RTP_RATE;
        private AudioTrack player = null;
        private int playRate = RTP_RATE;
        private AcousticEchoCanceler aec = null;
        private NoiseSuppressor ns = null;

        private Thread sendThread = null;
        private Thread recvThread = null;
        private final Object txLock = new Object();
        private volatile boolean learnedSymmetric = false;
        private final AtomicLong txPacketCount = new AtomicLong(0L);
        private final AtomicLong rxPacketCount = new AtomicLong(0L);
        private volatile boolean micReady = true;
        private volatile boolean speakerReady = true;
        private int seq = new SecureRandom().nextInt(32000);
        private long timestamp = 0L;
        private final int ssrc = new SecureRandom().nextInt();

        RtpMediaEngine(
            DatagramSocket preboundSocket,
            int localPort,
            String remoteIp,
            int remotePort,
            int payloadType,
            int dtmfPayloadType
        ) throws IOException {
            this.preboundSocket = preboundSocket;
            this.localPort = localPort;
            this.remoteAddr = InetAddress.getByName(remoteIp);
            this.remotePort = remotePort;
            this.payloadType = (payloadType == 8) ? 8 : 0;
            this.dtmfPayloadType = dtmfPayloadType > 0 ? dtmfPayloadType : 101;
        }

        boolean isRunning() {
            return running;
        }

        long getTxPackets() {
            return txPacketCount.get();
        }

        long getRxPackets() {
            return rxPacketCount.get();
        }

        boolean isMicReady() {
            return micReady;
        }

        boolean isSpeakerReady() {
            return speakerReady;
        }

        String getRemoteEndpoint() {
            InetAddress a = remoteAddr;
            int p = remotePort;
            if (a == null || p <= 0) return "";
            return a.getHostAddress() + ":" + p;
        }

        void setMuted(boolean muted) {
            this.muted = muted;
        }

        void setHold(boolean hold) {
            this.hold = hold;
        }

        void updateRemote(String ip, int port, int pt) {
            try {
                this.remoteAddr = InetAddress.getByName(ip);
                this.remotePort = port;
                this.payloadType = (pt == 8) ? 8 : 0;
                this.learnedSymmetric = false;
            } catch (Exception ignored) {
            }
        }

        void sendNatPunchBurst() {
            final DatagramSocket sock = this.socket;
            final InetAddress dst = this.remoteAddr;
            final int dstPort = this.remotePort;
            if (!running || sock == null || dst == null || dstPort <= 0) return;
            new Thread(() -> {
                try {
                    byte[] pkt = new byte[12 + FRAME_SAMPLES];
                    int pt = payloadType;
                    byte silence = (pt == 8) ? (byte) 0xD5 : (byte) 0xFF;
                    for (int i = 12; i < pkt.length; i++) pkt[i] = silence;
                    for (int n = 0; n < 3; n++) {
                        if (!running) break;
                        synchronized (txLock) {
                            writeRtpHeader(pkt, pt, n == 0, seq++, timestamp, ssrc);
                            timestamp += FRAME_SAMPLES;
                            sock.send(new DatagramPacket(pkt, pkt.length, dst, dstPort));
                        }
                        Thread.sleep(20);
                    }
                } catch (Exception ignored) {
                }
            }, "ProDialer-RTP-Punch").start();
        }

        private AudioTrack initPlayer() {
            int[] rates = new int[]{8000, 16000};
            int[] perfModes = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new int[]{AudioTrack.PERFORMANCE_MODE_LOW_LATENCY, AudioTrack.PERFORMANCE_MODE_NONE}
                : new int[]{0};
            for (int rate : rates) {
                for (int perf : perfModes) {
                    AudioTrack candidate = null;
                    try {
                        int minPlay = AudioTrack.getMinBufferSize(
                            rate,
                            AudioFormat.CHANNEL_OUT_MONO,
                            AudioFormat.ENCODING_PCM_16BIT
                        );
                        if (minPlay <= 0) continue;
                        int frameBytes = (rate / 50) * 2; // 20 ms in bytes
                        int playBuf = Math.max(minPlay * 2, frameBytes * 12);
                        AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build();
                        AudioFormat fmt = new AudioFormat.Builder()
                            .setSampleRate(rate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .build();
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            candidate = new AudioTrack.Builder()
                                .setAudioAttributes(attrs)
                                .setAudioFormat(fmt)
                                .setBufferSizeInBytes(playBuf)
                                .setTransferMode(AudioTrack.MODE_STREAM)
                                .setPerformanceMode(perf)
                                .build();
                        } else {
                            candidate = new AudioTrack(
                                attrs,
                                fmt,
                                playBuf,
                                AudioTrack.MODE_STREAM,
                                AudioManager.AUDIO_SESSION_ID_GENERATE
                            );
                        }
                        if (candidate.getState() == AudioTrack.STATE_INITIALIZED) {
                            playRate = rate;
                            candidate.play();
                            Log.d(TAG, "AudioTrack ready at " + rate + " Hz perf=" + perf + " buf=" + playBuf);
                            return candidate;
                        }
                        candidate.release();
                    } catch (Exception e) {
                        Log.w(TAG, "AudioTrack init failed at " + rate + " perf=" + perf + ": " + e.getMessage());
                        if (candidate != null) {
                            try {
                                candidate.release();
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }
            return null;
        }

        private AudioRecord initRecorder() {
            int[] sources = new int[]{
                MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                MediaRecorder.AudioSource.MIC
            };
            int[] rates = new int[]{8000, 16000};
            for (int rate : rates) {
                for (int src : sources) {
                    AudioRecord candidate = null;
                    try {
                        int minRec = AudioRecord.getMinBufferSize(
                            rate,
                            AudioFormat.CHANNEL_IN_MONO,
                            AudioFormat.ENCODING_PCM_16BIT
                        );
                        if (minRec <= 0) continue;
                        int frameBytes = (rate / 50) * 2;
                        int recBuf = Math.max(minRec * 2, frameBytes * 8);
                        candidate = new AudioRecord(
                            src,
                            rate,
                            AudioFormat.CHANNEL_IN_MONO,
                            AudioFormat.ENCODING_PCM_16BIT,
                            recBuf
                        );
                        if (candidate.getState() == AudioRecord.STATE_INITIALIZED) {
                            recordRate = rate;
                            try {
                                int sid = candidate.getAudioSessionId();
                                if (AcousticEchoCanceler.isAvailable()) {
                                    aec = AcousticEchoCanceler.create(sid);
                                    if (aec != null) aec.setEnabled(true);
                                }
                                if (NoiseSuppressor.isAvailable()) {
                                    ns = NoiseSuppressor.create(sid);
                                    if (ns != null) ns.setEnabled(true);
                                }
                            } catch (Exception ignored) {
                            }
                            candidate.startRecording();
                            if (candidate.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) {
                                Log.d(TAG, "AudioRecord ready src=" + src + " rate=" + rate + " Hz buf=" + recBuf);
                                return candidate;
                            }
                        }
                        candidate.release();
                    } catch (Exception e) {
                        Log.w(TAG, "AudioRecord init failed src=" + src + " rate=" + rate + ": " + e.getMessage());
                        if (candidate != null) {
                            try {
                                candidate.release();
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }
            return null;
        }

        void start() throws IOException {
            if (preboundSocket != null && !preboundSocket.isClosed()) {
                socket = preboundSocket;
            } else {
                socket = localPort > 0 ? new DatagramSocket(localPort) : new DatagramSocket();
            }
            socket.setSoTimeout(1000);
            try {
                socket.setReceiveBufferSize(65536);
                socket.setSendBufferSize(65536);
            } catch (Exception ignored) {
            }
            running = true;

            // Punch NAT hole immediately so remote gateway starts sending RTP back even before mic warms up
            sendNatPunchBurst();

            // Initialize playback & capture INDEPENDENTLY so incoming voice ALWAYS plays even if mic fails!
            player = initPlayer();
            recorder = initRecorder();
            speakerReady = (player != null);
            micReady = (recorder != null);

            if (player == null) {
                Log.e(TAG, "Failed to initialize AudioTrack on all rates");
            }
            if (recorder == null) {
                Log.e(TAG, "Failed to initialize AudioRecord — RX-only with NAT keepalive silence");
            }

            sendThread = new Thread(this::sendLoop, "ProDialer-RTP-TX");
            recvThread = new Thread(this::recvLoop, "ProDialer-RTP-RX");
            sendThread.start();
            recvThread.start();
        }

        private void sendLoop() {
            try {
                Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
            } catch (Exception ignored) {
            }
            int ratio = (recordRate == 16000) ? 2 : 1;
            int readSamples = FRAME_SAMPLES * ratio;
            short[] rawPcm = new short[readSamples];
            byte[] rtp = new byte[12 + FRAME_SAMPLES];
            long nextTickNs = System.nanoTime();

            while (running) {
                try {
                    if (hold) {
                        Thread.sleep(20);
                        nextTickNs = System.nanoTime();
                        continue;
                    }
                    boolean gotMic = false;
                    if (recorder != null && !muted) {
                        int read = recorder.read(rawPcm, 0, readSamples);
                        if (read >= readSamples) {
                            gotMic = true;
                        } else if (read > 0) {
                            for (int i = read; i < readSamples; i++) rawPcm[i] = 0;
                            gotMic = true;
                        }
                    }

                    int pt = payloadType;
                    if (gotMic) {
                        for (int i = 0; i < FRAME_SAMPLES; i++) {
                            short s;
                            if (ratio == 2) {
                                s = (short) ((rawPcm[i * 2] + rawPcm[i * 2 + 1]) / 2);
                            } else {
                                s = rawPcm[i];
                            }
                            rtp[12 + i] = (pt == 8) ? linearToAlaw(s) : linearToUlaw(s);
                        }
                    } else {
                        byte silence = (pt == 8) ? (byte) 0xD5 : (byte) 0xFF;
                        for (int i = 0; i < FRAME_SAMPLES; i++) rtp[12 + i] = silence;
                    }

                    InetAddress dst = remoteAddr;
                    int dstPort = remotePort;
                    if (dst != null && dstPort > 0 && socket != null && !socket.isClosed()) {
                        synchronized (txLock) {
                            writeRtpHeader(rtp, pt, false, seq++, timestamp, ssrc);
                            timestamp += FRAME_SAMPLES;
                            socket.send(new DatagramPacket(rtp, rtp.length, dst, dstPort));
                        }
                        txPacketCount.incrementAndGet();
                    }

                    if (!gotMic) {
                        // Pace silence frames strictly at 20 ms to maintain NAT mapping without flooding
                        nextTickNs += 20_000_000L;
                        long sleepMs = (nextTickNs - System.nanoTime()) / 1_000_000L;
                        if (sleepMs > 0) Thread.sleep(sleepMs);
                        else nextTickNs = System.nanoTime();
                    }
                } catch (Exception e) {
                    if (!running) break;
                }
            }
        }

        private void recvLoop() {
            try {
                Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
            } catch (Exception ignored) {
            }
            byte[] buf = new byte[1500];
            short[] pcm8k = new short[1500];
            short[] pcm16k = new short[3000];
            long rxPackets = 0;

            while (running) {
                try {
                    DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                    socket.receive(pkt);
                    int len = pkt.getLength();
                    if (len <= 12) continue;

                    // Validate RTP version == 2
                    int version = (buf[0] >> 6) & 0x03;
                    if (version != 2) continue;

                    int csrcCount = buf[0] & 0x0F;
                    boolean hasExtension = (buf[0] & 0x10) != 0;
                    boolean hasPadding = (buf[0] & 0x20) != 0;
                    int pt = buf[1] & 0x7F;
                    if (pt != 0 && pt != 8) continue;

                    int headerLen = 12 + (csrcCount * 4);
                    if (hasExtension) {
                        if (len < headerLen + 4) continue;
                        int extWords = ((buf[headerLen + 2] & 0xFF) << 8) | (buf[headerLen + 3] & 0xFF);
                        headerLen += 4 + (extWords * 4);
                    }
                    int payloadEnd = len;
                    if (hasPadding) {
                        int padLen = buf[len - 1] & 0xFF;
                        payloadEnd = len - padLen;
                    }
                    if (payloadEnd <= headerLen) continue;

                    // Symmetric RTP: learn real relay address from valid audio packet once
                    if (!learnedSymmetric && pkt.getAddress() != null && pkt.getPort() > 0) {
                        learnedSymmetric = true;
                        remoteAddr = pkt.getAddress();
                        remotePort = pkt.getPort();
                        payloadType = pt;
                        Log.d(TAG, "Symmetric RTP locked to " + remoteAddr.getHostAddress() + ":" + remotePort + " pt=" + pt);
                    }

                    rxPackets++;
                    rxPacketCount.incrementAndGet();
                    if (rxPackets == 1) {
                        Log.d(TAG, "First RTP audio packet received (" + (payloadEnd - headerLen) + " bytes, pt=" + pt + ")");
                    }

                    if (hold || player == null) continue;
                    int samples = payloadEnd - headerLen;
                    if (samples > pcm8k.length) samples = pcm8k.length;
                    for (int i = 0; i < samples; i++) {
                        pcm8k[i] = (pt == 8)
                            ? alawToLinear(buf[headerLen + i])
                            : ulawToLinear(buf[headerLen + i]);
                    }
                    if (playRate == 16000) {
                        for (int i = 0; i < samples; i++) {
                            short cur = pcm8k[i];
                            short next = (i + 1 < samples) ? pcm8k[i + 1] : cur;
                            pcm16k[i * 2] = cur;
                            pcm16k[i * 2 + 1] = (short) ((cur + next) / 2);
                        }
                        player.write(pcm16k, 0, samples * 2);
                    } else {
                        player.write(pcm8k, 0, samples);
                    }
                } catch (SocketTimeoutException ignored) {
                } catch (Exception e) {
                    if (!running) break;
                }
            }
        }

        void sendDtmf(char digit) {
            int event = dtmfCharToEvent(digit);
            if (event < 0 || !running || socket == null) return;
            new Thread(() -> {
                try {
                    byte[] pkt = new byte[16];
                    long ts;
                    synchronized (txLock) {
                        ts = timestamp;
                    }
                    for (int i = 0; i < 4; i++) {
                        DatagramSocket sock = this.socket;
                        InetAddress dst = this.remoteAddr;
                        int dstPort = this.remotePort;
                        if (!running || sock == null || sock.isClosed() || dst == null || dstPort <= 0) break;
                        boolean end = (i == 3);
                        synchronized (txLock) {
                            writeRtpHeader(pkt, dtmfPayloadType, i == 0, seq++, ts, ssrc);
                            pkt[12] = (byte) event;
                            pkt[13] = (byte) ((end ? 0x80 : 0x00) | 10);
                            int dur = (i + 1) * 160;
                            pkt[14] = (byte) ((dur >> 8) & 0xFF);
                            pkt[15] = (byte) (dur & 0xFF);
                            sock.send(new DatagramPacket(pkt, pkt.length, dst, dstPort));
                        }
                        Thread.sleep(20);
                    }
                } catch (Exception ignored) {
                }
            }, "ProDialer-DTMF").start();
        }

        private static int dtmfCharToEvent(char c) {
            if (c >= '0' && c <= '9') return c - '0';
            if (c == '*') return 10;
            if (c == '#') return 11;
            return -1;
        }

        private static void writeRtpHeader(byte[] pkt, int pt, boolean marker, int seq, long ts, int ssrc) {
            pkt[0] = (byte) 0x80; // V=2
            pkt[1] = (byte) ((marker ? 0x80 : 0x00) | (pt & 0x7F));
            pkt[2] = (byte) ((seq >> 8) & 0xFF);
            pkt[3] = (byte) (seq & 0xFF);
            pkt[4] = (byte) ((ts >> 24) & 0xFF);
            pkt[5] = (byte) ((ts >> 16) & 0xFF);
            pkt[6] = (byte) ((ts >> 8) & 0xFF);
            pkt[7] = (byte) (ts & 0xFF);
            pkt[8] = (byte) ((ssrc >> 24) & 0xFF);
            pkt[9] = (byte) ((ssrc >> 16) & 0xFF);
            pkt[10] = (byte) ((ssrc >> 8) & 0xFF);
            pkt[11] = (byte) (ssrc & 0xFF);
        }

        void stop() {
            running = false;
            try {
                if (socket != null) socket.close();
            } catch (Exception ignored) {
            }
            try {
                if (recorder != null) {
                    recorder.stop();
                    recorder.release();
                }
            } catch (Exception ignored) {
            }
            try {
                if (player != null) {
                    player.stop();
                    player.release();
                }
            } catch (Exception ignored) {
            }
            try {
                if (aec != null) aec.release();
            } catch (Exception ignored) {
            }
            try {
                if (ns != null) ns.release();
            } catch (Exception ignored) {
            }
            recorder = null;
            player = null;
            aec = null;
            ns = null;
            socket = null;
        }

        // Standard ITU-T G.711 u-law encoder
        private static byte linearToUlaw(short sample) {
            int sign = (sample >> 8) & 0x80;
            int pcm = sample;
            if (sign != 0) pcm = -pcm;
            if (pcm > 32635) pcm = 32635;
            pcm += 0x84;
            int exponent = 7;
            for (int expMask = 0x4000; (pcm & expMask) == 0 && exponent > 0; exponent--, expMask >>= 1) {
            }
            int mantissa = (pcm >> (exponent + 3)) & 0x0F;
            return (byte) ~(sign | (exponent << 4) | mantissa);
        }

        // Standard ITU-T G.711 u-law decoder
        private static short ulawToLinear(byte uval) {
            int u = (~uval) & 0xFF;
            int sign = u & 0x80;
            int exponent = (u >> 4) & 0x07;
            int mantissa = u & 0x0F;
            int sample = ((mantissa << 3) + 0x84) << exponent;
            sample -= 0x84;
            return (short) (sign != 0 ? -sample : sample);
        }

        // Standard ITU-T G.711 A-law encoder
        private static byte linearToAlaw(short sample) {
            int pcm = sample;
            int mask;
            int seg;
            if (pcm >= 0) {
                mask = 0xD5;
            } else {
                mask = 0x55;
                pcm = -pcm - 1;
            }
            if (pcm < 0) pcm = 0;
            if (pcm > 32767) pcm = 32767;
            int aval;
            if (pcm < 256) {
                aval = pcm >> 4;
            } else {
                seg = 1;
                int val = pcm >> 8;
                while (val > 1 && seg < 7) {
                    val >>= 1;
                    seg++;
                }
                aval = (seg << 4) | ((pcm >> (seg + 3)) & 0x0F);
            }
            return (byte) (aval ^ mask);
        }

        // Standard ITU-T G.711 A-law decoder
        private static short alawToLinear(byte aval) {
            int a = (aval & 0xFF) ^ 0x55;
            int t = (a & 0x0F) << 4;
            int seg = (a & 0x70) >> 4;
            if (seg == 0) {
                t += 8;
            } else if (seg == 1) {
                t += 0x108;
            } else {
                t += 0x108;
                t <<= (seg - 1);
            }
            return (short) ((a & 0x80) != 0 ? t : -t);
        }
    }
}
