package com.prodialer;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Production Android Auto-Update Engine for ProDialer (com.prodialer).
 *
 * Security & Reliability guarantees:
 *  - Strict HTTPS allowlist for GitHub Releases API, GitHub asset hosts, and official website.
 *  - Every HTTP 30x redirect target is re-validated against the allowlist.
 *  - Real HTTP Range pause/resume/cancel download with live percentage and speed (bytes/sec).
 *  - Strict path confinement inside app cache directory (updates/prodialer-update.apk).
 *  - Max download size guard (250 MB).
 *  - SHA-256 checksum verification when provided by update-manifest.json or release digest.
 *  - Package name ("com.prodialer"), anti-downgrade versionCode, and signing certificate check.
 *  - Launches official Android Package Installer via FileProvider (never silent install).
 *  - Completely decoupled from ProDialerSipKeepAliveService so VoIP calls are unaffected.
 */
public class ProDialerUpdater {

    public static final String GITHUB_OWNER = "khandakarsabbir01";
    public static final String GITHUB_REPO = "Prodialer0";
    public static final String LATEST_RELEASE_API =
        "https://api.github.com/repos/" + GITHUB_OWNER + "/" + GITHUB_REPO + "/releases/latest";

    private static final String PREFS_NAME = "prodialer_updater_prefs";
    private static final String KEY_AUTO_CHECK = "auto_check";
    private static final String KEY_AUTO_DOWNLOAD_WIFI = "auto_download_wifi";
    private static final String KEY_ALLOW_MOBILE = "allow_mobile_data";
    private static final String KEY_LAST_CHECKED_MS = "last_checked_ms";
    private static final String KEY_LATEST_VERSION_NAME = "latest_version_name";
    private static final String KEY_LATEST_VERSION_CODE = "latest_version_code";
    private static final String KEY_LATEST_TAG = "latest_tag";
    private static final String KEY_LATEST_NOTES = "latest_notes";
    private static final String KEY_LATEST_SIZE = "latest_size";
    private static final String KEY_LATEST_APK_URL = "latest_apk_url";
    private static final String KEY_LATEST_SHA256 = "latest_sha256";
    private static final String KEY_MIN_VERSION_CODE = "min_supported_version_code";
    private static final String KEY_SKIPPED_VERSION_CODE = "skipped_version_code";
    private static final String KEY_NOTIFIED_VERSION_CODE = "notified_version_code";

    private static final int UPDATE_JOB_ID = 7401;
    private static final long CHECK_INTERVAL_MS = 6L * 60L * 60L * 1000L; // 6 hours
    private static final long MAX_APK_BYTES = 250L * 1024L * 1024L; // 250 MB
    private static final int MAX_REDIRECTS = 5;
    private static final String UPDATE_CHANNEL_ID = "prodialer_app_updates";
    private static final int UPDATE_NOTIFICATION_ID = 7402;
    private static final String UPDATE_DIR_NAME = "updates";
    private static final String UPDATE_APK_NAME = "prodialer-update.apk";
    private static final String UPDATE_PART_NAME = "prodialer-update.apk.part";

    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(Arrays.asList(
        "api.github.com",
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "raw.githubusercontent.com",
        "www.khandakersabbir.com",
        "khandakersabbir.com",
        "prodialer.ai.studio"
    ));

    public interface ProgressListener {
        void onProgress(JSONObject payload);
    }

    public static class ReleaseInfo {
        public final boolean updateAvailable;
        public final int currentVersionCode;
        public final String currentVersionName;
        public final String tagName;
        public final String versionName;
        public final int versionCode;
        public final int minSupportedVersionCode;
        public final String apkUrl;
        public final long apkSize;
        public final String sha256;
        public final String releaseNotes;
        public final String publishedAt;
        public final long checkedAtMs;

        public ReleaseInfo(
            boolean updateAvailable,
            int currentVersionCode,
            String currentVersionName,
            String tagName,
            String versionName,
            int versionCode,
            int minSupportedVersionCode,
            String apkUrl,
            long apkSize,
            String sha256,
            String releaseNotes,
            String publishedAt,
            long checkedAtMs
        ) {
            this.updateAvailable = updateAvailable;
            this.currentVersionCode = currentVersionCode;
            this.currentVersionName = currentVersionName;
            this.tagName = tagName;
            this.versionName = versionName;
            this.versionCode = versionCode;
            this.minSupportedVersionCode = minSupportedVersionCode;
            this.apkUrl = apkUrl;
            this.apkSize = apkSize;
            this.sha256 = sha256;
            this.releaseNotes = releaseNotes;
            this.publishedAt = publishedAt;
            this.checkedAtMs = checkedAtMs;
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("updateAvailable", updateAvailable);
                obj.put("currentVersionCode", currentVersionCode);
                obj.put("currentVersionName", currentVersionName);
                obj.put("tagName", tagName);
                obj.put("versionName", versionName);
                obj.put("versionCode", versionCode);
                obj.put("minSupportedVersionCode", minSupportedVersionCode);
                obj.put("apkUrl", apkUrl);
                obj.put("apkSize", apkSize);
                obj.put("sha256", sha256);
                obj.put("releaseNotes", releaseNotes);
                obj.put("publishedAt", publishedAt);
                obj.put("checkedAtMs", checkedAtMs);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    public static class DownloadResult {
        public final boolean ok;
        public final boolean paused;
        public final boolean cancelled;
        public final boolean verified;
        public final String filePath;
        public final String sha256;
        public final String error;

        public DownloadResult(
            boolean ok,
            boolean paused,
            boolean cancelled,
            boolean verified,
            String filePath,
            String sha256,
            String error
        ) {
            this.ok = ok;
            this.paused = paused;
            this.cancelled = cancelled;
            this.verified = verified;
            this.filePath = filePath;
            this.sha256 = sha256;
            this.error = error;
        }
    }

    private static volatile ProDialerUpdater instance;

    private final Context appContext;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "ProDialerUpdater");
        t.setDaemon(true);
        return t;
    });
    private final AtomicBoolean pauseRequested = new AtomicBoolean(false);
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private volatile ProgressListener progressListener;
    private volatile String currentDownloadState = "idle"; // idle, downloading, paused, verifying, ready, error, cancelled
    private volatile long downloadedBytes = 0L;
    private volatile long totalBytes = 0L;
    private volatile long speedBps = 0L;
    private volatile String lastDownloadError = "";

    private ProDialerUpdater(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public static ProDialerUpdater getInstance(Context context) {
        if (instance == null) {
            synchronized (ProDialerUpdater.class) {
                if (instance == null) {
                    instance = new ProDialerUpdater(context);
                }
            }
        }
        return instance;
    }

    public void setProgressListener(ProgressListener listener) {
        this.progressListener = listener;
    }

    private SharedPreferences prefs() {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static boolean isAllowedHttpsUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URL url = new URL(rawUrl.trim());
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost();
            if (host == null) return false;
            String normalized = host.toLowerCase(Locale.US);
            return ALLOWED_HOSTS.contains(normalized);
        } catch (Exception e) {
            return false;
        }
    }

    public int getCurrentVersionCode() {
        try {
            PackageInfo pi = appContext.getPackageManager()
                .getPackageInfo(appContext.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return (int) pi.getLongVersionCode();
            }
            return pi.versionCode;
        } catch (Exception e) {
            return 1;
        }
    }

    public String getCurrentVersionName() {
        try {
            PackageInfo pi = appContext.getPackageManager()
                .getPackageInfo(appContext.getPackageName(), 0);
            return pi.versionName != null ? pi.versionName : "1.0.0";
        } catch (Exception e) {
            return "1.0.0";
        }
    }

    public JSONObject getUpdateSettings() {
        SharedPreferences p = prefs();
        JSONObject obj = new JSONObject();
        try {
            obj.put("autoCheck", p.getBoolean(KEY_AUTO_CHECK, true));
            obj.put("autoDownloadWifi", p.getBoolean(KEY_AUTO_DOWNLOAD_WIFI, false));
            obj.put("allowMobileData", p.getBoolean(KEY_ALLOW_MOBILE, true));
            obj.put("lastCheckedMs", p.getLong(KEY_LAST_CHECKED_MS, 0L));
            obj.put("currentVersionName", getCurrentVersionName());
            obj.put("currentVersionCode", getCurrentVersionCode());
            obj.put("latestVersionName", p.getString(KEY_LATEST_VERSION_NAME, ""));
            obj.put("latestVersionCode", p.getInt(KEY_LATEST_VERSION_CODE, 0));
            obj.put("latestTag", p.getString(KEY_LATEST_TAG, ""));
            obj.put("latestNotes", p.getString(KEY_LATEST_NOTES, ""));
            obj.put("latestSize", p.getLong(KEY_LATEST_SIZE, 0L));
            obj.put("latestApkUrl", p.getString(KEY_LATEST_APK_URL, ""));
            obj.put("latestSha256", p.getString(KEY_LATEST_SHA256, ""));
            obj.put("minSupportedVersionCode", p.getInt(KEY_MIN_VERSION_CODE, 0));
            obj.put("skippedVersionCode", p.getInt(KEY_SKIPPED_VERSION_CODE, 0));
            obj.put("canRequestInstallPackages", canRequestPackageInstalls());
            obj.put("downloadState", currentDownloadState);
            obj.put("downloadedBytes", downloadedBytes);
            obj.put("totalBytes", totalBytes);
            obj.put("speedBps", speedBps);
            obj.put("lastDownloadError", lastDownloadError);
        } catch (Exception ignored) {
        }
        return obj;
    }

    public void saveUpdateSettings(boolean autoCheck, boolean autoDownloadWifi, boolean allowMobileData) {
        prefs().edit()
            .putBoolean(KEY_AUTO_CHECK, autoCheck)
            .putBoolean(KEY_AUTO_DOWNLOAD_WIFI, autoDownloadWifi)
            .putBoolean(KEY_ALLOW_MOBILE, allowMobileData)
            .apply();
        syncBackgroundJob(autoCheck, autoDownloadWifi, allowMobileData);
    }

    public void skipVersion(int versionCode) {
        prefs().edit().putInt(KEY_SKIPPED_VERSION_CODE, versionCode).apply();
    }

    public boolean isAutoCheckEnabled() {
        return prefs().getBoolean(KEY_AUTO_CHECK, true);
    }

    public boolean isAutoDownloadWifiEnabled() {
        return prefs().getBoolean(KEY_AUTO_DOWNLOAD_WIFI, false);
    }

    public boolean isAllowMobileDataEnabled() {
        return prefs().getBoolean(KEY_ALLOW_MOBILE, true);
    }

    public boolean isOnWifi() {
        try {
            ConnectivityManager cm =
                (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            return caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
        } catch (Exception e) {
            return false;
        }
    }

    public boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm =
                (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return false;
        }
    }

    public void syncBackgroundJob(boolean enabled, boolean wifiOnlyDownload, boolean allowMobile) {
        try {
            JobScheduler scheduler =
                (JobScheduler) appContext.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (scheduler == null) return;
            if (!enabled) {
                scheduler.cancel(UPDATE_JOB_ID);
                return;
            }
            ComponentName service = new ComponentName(appContext, ProDialerUpdateJobService.class);
            JobInfo.Builder builder = new JobInfo.Builder(UPDATE_JOB_ID, service)
                .setRequiredNetworkType(
                    (!allowMobile && wifiOnlyDownload)
                        ? JobInfo.NETWORK_TYPE_UNMETERED
                        : JobInfo.NETWORK_TYPE_ANY
                )
                .setPeriodic(CHECK_INTERVAL_MS)
                .setPersisted(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                builder.setRequiresBatteryNotLow(true);
            }
            scheduler.schedule(builder.build());
        } catch (Exception ignored) {
        }
    }

    public boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                return appContext.getPackageManager().canRequestPackageInstalls();
            } catch (Exception e) {
                return false;
            }
        }
        return true;
    }

    public boolean openInstallPermissionSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + appContext.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            appContext.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private HttpURLConnection openAllowlistedConnection(String initialUrl, String accept, long rangeStart)
        throws Exception {
        String current = initialUrl;
        for (int i = 0; i <= MAX_REDIRECTS; i++) {
            if (!isAllowedHttpsUrl(current)) {
                throw new SecurityException("Blocked untrusted update URL host.");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("User-Agent", "ProDialer-Android/" + getCurrentVersionName());
            if (accept != null && !accept.isEmpty()) {
                conn.setRequestProperty("Accept", accept);
            }
            if (rangeStart > 0L) {
                conn.setRequestProperty("Range", "bytes=" + rangeStart + "-");
            }
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.trim().isEmpty()) {
                    throw new IllegalStateException("Redirect missing Location header.");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("Too many redirects while contacting update server.");
    }

    private String fetchText(String url, String accept) throws Exception {
        HttpURLConnection conn = openAllowlistedConnection(url, accept, 0L);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IllegalStateException("HTTP " + code);
            }
            BufferedReader br = new BufferedReader(
                new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            );
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                if (sb.length() > 512 * 1024) {
                    throw new IllegalStateException("Update metadata too large.");
                }
                sb.append(line).append('\n');
            }
            br.close();
            return sb.toString();
        } finally {
            conn.disconnect();
        }
    }

    private static int parseVersionCodeFromTag(String tag) {
        if (tag == null) return 0;
        String clean = tag.trim().replaceFirst("^[vV]", "");
        String[] parts = clean.split("\\.");
        if (parts.length == 0) return 0;
        // ProDialer tags use v1.0.<buildNumber> matching versionCode = buildNumber
        String last = parts[parts.length - 1].replaceAll("[^0-9]", "");
        if (last.isEmpty()) return 0;
        try {
            return Integer.parseInt(last);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static int compareVersions(String a, String b) {
        String[] pa = (a == null ? "0" : a.replaceFirst("^[vV]", "")).split("[^0-9]+");
        String[] pb = (b == null ? "0" : b.replaceFirst("^[vV]", "")).split("[^0-9]+");
        int max = Math.max(pa.length, pb.length);
        for (int i = 0; i < max; i++) {
            int va = (i < pa.length && !pa[i].isEmpty()) ? parseSafeInt(pa[i]) : 0;
            int vb = (i < pb.length && !pb[i].isEmpty()) ? parseSafeInt(pb[i]) : 0;
            if (va != vb) return Integer.compare(va, vb);
        }
        return 0;
    }

    private static int parseSafeInt(String s) {
        try {
            return Integer.parseInt(s);
        } catch (Exception e) {
            return 0;
        }
    }

    public ReleaseInfo checkForUpdatesSync() throws Exception {
        long now = System.currentTimeMillis();
        int currentCode = getCurrentVersionCode();
        String currentName = getCurrentVersionName();

        String raw = fetchText(LATEST_RELEASE_API, "application/vnd.github+json");
        JSONObject rel = new JSONObject(raw);

        String tagName = rel.optString("tag_name", "").trim();
        String releaseNotes = rel.optString("body", "").trim();
        String publishedAt = rel.optString("published_at", "").trim();
        String versionName = tagName.replaceFirst("^[vV]", "");
        int versionCode = parseVersionCodeFromTag(tagName);
        int minSupportedVersionCode = 0;
        String apkUrl = "";
        long apkSize = 0L;
        String sha256 = "";
        String manifestUrl = "";
        String shaUrl = "";

        JSONArray assets = rel.optJSONArray("assets");
        if (assets != null) {
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) continue;
                String name = asset.optString("name", "").trim();
                String dlUrl = asset.optString("browser_download_url", "").trim();
                if (!isAllowedHttpsUrl(dlUrl)) continue;
                String lower = name.toLowerCase(Locale.US);
                if (lower.endsWith(".apk")) {
                    apkUrl = dlUrl;
                    apkSize = asset.optLong("size", 0L);
                    String digest = asset.optString("digest", "").trim();
                    if (digest.toLowerCase(Locale.US).startsWith("sha256:")) {
                        sha256 = digest.substring(7).trim().toLowerCase(Locale.US);
                    }
                } else if (lower.equals("update-manifest.json")) {
                    manifestUrl = dlUrl;
                } else if (lower.endsWith(".apk.sha256")) {
                    shaUrl = dlUrl;
                }
            }
        }

        // Enrich & verify metadata from update-manifest.json when available
        if (!manifestUrl.isEmpty()) {
            try {
                String manifestRaw = fetchText(manifestUrl, "application/json");
                JSONObject mf = new JSONObject(manifestRaw);
                String mfVerName = mf.optString("versionName", "").trim();
                int mfVerCode = mf.optInt("versionCode", 0);
                int mfMinCode = mf.optInt("minSupportedVersionCode", 0);
                String mfApkUrl = mf.optString("apkUrl", "").trim();
                long mfSize = mf.optLong("apkSize", 0L);
                String mfSha = mf.optString("sha256", "").trim().toLowerCase(Locale.US);
                String mfNotes = mf.optString("releaseNotes", "").trim();

                if (!mfVerName.isEmpty()) versionName = mfVerName;
                if (mfVerCode > 0) versionCode = mfVerCode;
                if (mfMinCode > 0) minSupportedVersionCode = mfMinCode;
                if (isAllowedHttpsUrl(mfApkUrl)) apkUrl = mfApkUrl;
                if (mfSize > 0L) apkSize = mfSize;
                if (mfSha.matches("^[a-f0-9]{64}$")) sha256 = mfSha;
                if (!mfNotes.isEmpty()) releaseNotes = mfNotes;
            } catch (Exception ignored) {
                // Fall back to verified GitHub Release metadata
            }
        }

        // Fallback to .sha256 release asset when manifest didn't supply one
        if (sha256.isEmpty() && !shaUrl.isEmpty()) {
            try {
                String shaRaw = fetchText(shaUrl, "text/plain").trim();
                String firstToken = shaRaw.split("\\s+")[0].trim().toLowerCase(Locale.US);
                if (firstToken.matches("^[a-f0-9]{64}$")) {
                    sha256 = firstToken;
                }
            } catch (Exception ignored) {
            }
        }

        boolean updateAvailable = false;
        if (!apkUrl.isEmpty()) {
            if (versionCode > 0 && currentCode > 0) {
                updateAvailable = versionCode > currentCode;
            } else if (!versionName.isEmpty()) {
                updateAvailable = compareVersions(versionName, currentName) > 0;
            }
        }

        prefs().edit()
            .putLong(KEY_LAST_CHECKED_MS, now)
            .putString(KEY_LATEST_TAG, tagName)
            .putString(KEY_LATEST_VERSION_NAME, versionName)
            .putInt(KEY_LATEST_VERSION_CODE, versionCode)
            .putInt(KEY_MIN_VERSION_CODE, minSupportedVersionCode)
            .putString(KEY_LATEST_APK_URL, apkUrl)
            .putLong(KEY_LATEST_SIZE, apkSize)
            .putString(KEY_LATEST_SHA256, sha256)
            .putString(KEY_LATEST_NOTES, releaseNotes)
            .apply();

        return new ReleaseInfo(
            updateAvailable,
            currentCode,
            currentName,
            tagName,
            versionName,
            versionCode,
            minSupportedVersionCode,
            apkUrl,
            apkSize,
            sha256,
            releaseNotes,
            publishedAt,
            now
        );
    }

    public void maybeNotifyBackgroundUpdate(ReleaseInfo info) {
        if (!info.updateAvailable) return;
        SharedPreferences p = prefs();
        int skipped = p.getInt(KEY_SKIPPED_VERSION_CODE, 0);
        int notified = p.getInt(KEY_NOTIFIED_VERSION_CODE, 0);
        if (info.versionCode > 0 && (info.versionCode == skipped || info.versionCode == notified)) {
            return;
        }
        try {
            NotificationManager nm =
                (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(
                    UPDATE_CHANNEL_ID,
                    "ProDialer Updates",
                    NotificationManager.IMPORTANCE_DEFAULT
                );
                ch.setDescription("Notifies when a new ProDialer version is ready.");
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(appContext, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getActivity(appContext, UPDATE_NOTIFICATION_ID, open, flags);

            String title = "ProDialer v" + info.versionName + " available";
            String body = "Tap to review release notes and install the update.";
            NotificationCompat.Builder nb = new NotificationCompat.Builder(appContext, UPDATE_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);

            nm.notify(UPDATE_NOTIFICATION_ID, nb.build());
            if (info.versionCode > 0) {
                p.edit().putInt(KEY_NOTIFIED_VERSION_CODE, info.versionCode).apply();
            }
        } catch (Exception ignored) {
        }
    }

    private File getUpdatesDir() throws Exception {
        File dir = new File(appContext.getCacheDir(), UPDATE_DIR_NAME);
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IllegalStateException("Could not create updates cache directory.");
        }
        return dir;
    }

    private File resolveSafeUpdateFile(String fileName) throws Exception {
        File dir = getUpdatesDir();
        File target = new File(dir, fileName);
        String basePath = dir.getCanonicalPath() + File.separator;
        if (!target.getCanonicalPath().startsWith(basePath)) {
            throw new SecurityException("Blocked unsafe update file path.");
        }
        return target;
    }

    private void emitProgress(
        String state,
        long downloaded,
        long total,
        long speed,
        int percent,
        String message,
        String error
    ) {
        currentDownloadState = state;
        downloadedBytes = downloaded;
        totalBytes = total;
        speedBps = speed;
        lastDownloadError = error == null ? "" : error;
        ProgressListener listener = this.progressListener;
        if (listener == null) return;
        JSONObject obj = new JSONObject();
        try {
            obj.put("state", state);
            obj.put("downloadedBytes", downloaded);
            obj.put("totalBytes", total);
            obj.put("speedBps", speed);
            obj.put("percent", percent);
            obj.put("message", message == null ? "" : message);
            obj.put("error", error == null ? "" : error);
        } catch (Exception ignored) {
        }
        listener.onProgress(obj);
    }

    public void pauseDownload() {
        pauseRequested.set(true);
    }

    public void cancelDownload() {
        cancelRequested.set(true);
        pauseRequested.set(false);
        executor.execute(() -> {
            try {
                File part = resolveSafeUpdateFile(UPDATE_PART_NAME);
                if (part.exists()) part.delete();
                File apk = resolveSafeUpdateFile(UPDATE_APK_NAME);
                if (apk.exists()) apk.delete();
            } catch (Exception ignored) {
            }
            emitProgress("cancelled", 0L, 0L, 0L, 0, "Download cancelled", "");
        });
    }

    public void startDownload(String rawUrl, String expectedSha256, long expectedSize, boolean resume) {
        if (!isAllowedHttpsUrl(rawUrl)) {
            emitProgress("error", 0L, 0L, 0L, 0, "", "Blocked untrusted download URL.");
            return;
        }
        if (!isAllowMobileDataEnabled() && !isOnWifi()) {
            emitProgress(
                "error",
                downloadedBytes,
                totalBytes,
                0L,
                totalBytes > 0 ? (int) Math.min(100, (downloadedBytes * 100L) / totalBytes) : 0,
                "",
                "Mobile data downloads are disabled. Connect to Wi-Fi or enable Mobile Data updates."
            );
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            return;
        }

        pauseRequested.set(false);
        cancelRequested.set(false);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            BufferedInputStream in = null;
            FileOutputStream out = null;
            try {
                File partFile = resolveSafeUpdateFile(UPDATE_PART_NAME);
                File finalApk = resolveSafeUpdateFile(UPDATE_APK_NAME);

                long existing = (resume && partFile.exists()) ? partFile.length() : 0L;
                if (!resume && partFile.exists()) {
                    partFile.delete();
                    existing = 0L;
                }

                emitProgress("downloading", existing, expectedSize, 0L,
                    expectedSize > 0 ? (int) Math.min(99, (existing * 100L) / expectedSize) : 0,
                    resume && existing > 0 ? "Resuming download..." : "Starting download...", "");

                conn = openAllowlistedConnection(rawUrl, "application/octet-stream", existing);
                int code = conn.getResponseCode();
                boolean appending = false;
                long contentLen = conn.getContentLengthLong();
                long total = expectedSize;

                if (code == HttpURLConnection.HTTP_PARTIAL) {
                    appending = true;
                    if (contentLen > 0) total = existing + contentLen;
                } else if (code == HttpURLConnection.HTTP_OK) {
                    existing = 0L;
                    if (contentLen > 0) total = contentLen;
                } else {
                    throw new IllegalStateException("Download failed (HTTP " + code + ")");
                }

                if (total > MAX_APK_BYTES) {
                    throw new SecurityException("Update APK exceeds maximum allowed size (250 MB).");
                }

                in = new BufferedInputStream(conn.getInputStream());
                out = new FileOutputStream(partFile, appending);
                byte[] buffer = new byte[16 * 1024];
                long received = existing;
                long lastEmitTime = System.currentTimeMillis();
                long lastSpeedTime = lastEmitTime;
                long bytesSinceSpeed = 0L;
                long speed = 0L;

                int n;
                while ((n = in.read(buffer)) != -1) {
                    if (cancelRequested.get()) {
                        out.close();
                        out = null;
                        partFile.delete();
                        emitProgress("cancelled", 0L, total, 0L, 0, "Download cancelled", "");
                        return;
                    }
                    if (pauseRequested.get()) {
                        out.flush();
                        out.close();
                        out = null;
                        int pct = total > 0 ? (int) Math.min(99, (received * 100L) / total) : 0;
                        emitProgress("paused", received, total, 0L, pct, "Download paused", "");
                        return;
                    }
                    received += n;
                    bytesSinceSpeed += n;
                    if (received > MAX_APK_BYTES) {
                        throw new SecurityException("Downloaded APK exceeded safety size limit.");
                    }
                    out.write(buffer, 0, n);

                    long now = System.currentTimeMillis();
                    if (now - lastSpeedTime >= 500L) {
                        long elapsed = Math.max(1L, now - lastSpeedTime);
                        speed = (bytesSinceSpeed * 1000L) / elapsed;
                        lastSpeedTime = now;
                        bytesSinceSpeed = 0L;
                    }
                    if (now - lastEmitTime >= 220L) {
                        int pct = total > 0 ? (int) Math.min(99, (received * 100L) / total) : 0;
                        emitProgress("downloading", received, total, speed, pct, "Downloading...", "");
                        lastEmitTime = now;
                    }
                }
                out.flush();
                out.close();
                out = null;
                in.close();
                in = null;
                conn.disconnect();
                conn = null;

                emitProgress("verifying", received, received, 0L, 100, "Verifying APK integrity...", "");

                // Verify SHA-256 checksum when provided
                String actualSha256 = computeSha256(partFile);
                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    String expectedClean = expectedSha256.trim().toLowerCase(Locale.US);
                    if (!expectedClean.equalsIgnoreCase(actualSha256)) {
                        partFile.delete();
                        throw new SecurityException("SHA-256 checksum mismatch. Update aborted for safety.");
                    }
                }

                // Verify package name, anti-downgrade versionCode, and signing certificate match
                String verifyError = verifyApkArchive(partFile);
                if (verifyError != null) {
                    partFile.delete();
                    throw new SecurityException(verifyError);
                }

                if (finalApk.exists()) finalApk.delete();
                if (!partFile.renameTo(finalApk)) {
                    throw new IllegalStateException("Could not finalize downloaded APK.");
                }

                emitProgress("ready", received, received, 0L, 100, "APK verified and ready to install.", "");
            } catch (Exception e) {
                emitProgress(
                    "error",
                    downloadedBytes,
                    totalBytes,
                    0L,
                    totalBytes > 0 ? (int) Math.min(99, (downloadedBytes * 100L) / totalBytes) : 0,
                    "",
                    e.getMessage() != null ? e.getMessage() : "Download failed."
                );
            } finally {
                try { if (out != null) out.close(); } catch (Exception ignored) {}
                try { if (in != null) in.close(); } catch (Exception ignored) {}
                try { if (conn != null) conn.disconnect(); } catch (Exception ignored) {}
                downloading.set(false);
            }
        });
    }

    private String computeSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] buf = new byte[16 * 1024];
            int n;
            while ((n = fis.read(buf)) != -1) {
                digest.update(buf, 0, n);
            }
        }
        byte[] hash = digest.digest();
        StringBuilder sb = new StringBuilder(hash.length * 2);
        for (byte b : hash) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }

    @SuppressWarnings("deprecation")
    private Set<String> extractCertFingerprints(PackageInfo info) {
        Set<String> set = new HashSet<>();
        if (info == null) return set;
        try {
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                SigningInfo si = info.signingInfo;
                if (si != null) {
                    sigs = si.hasMultipleSigners()
                        ? si.getApkContentsSigners()
                        : si.getSigningCertificateHistory();
                }
            }
            if (sigs == null) {
                sigs = info.signatures;
            }
            if (sigs != null) {
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                for (Signature sig : sigs) {
                    byte[] d = md.digest(sig.toByteArray());
                    StringBuilder sb = new StringBuilder(d.length * 2);
                    for (byte b : d) sb.append(String.format(Locale.US, "%02x", b));
                    set.add(sb.toString());
                    md.reset();
                }
            }
        } catch (Exception ignored) {
        }
        return set;
    }

    @SuppressWarnings("deprecation")
    private String verifyApkArchive(File apkFile) {
        try {
            PackageManager pm = appContext.getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo archive = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
            if (archive == null) {
                return "Downloaded file is not a valid Android APK.";
            }
            String expectedPkg = appContext.getPackageName();
            if (!expectedPkg.equals(archive.packageName)) {
                return "Package ID mismatch (" + archive.packageName + "). Expected " + expectedPkg + ".";
            }
            int archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? (int) archive.getLongVersionCode()
                : archive.versionCode;
            int currentCode = getCurrentVersionCode();
            if (archiveCode < currentCode) {
                return "Blocked older APK version (" + archiveCode + " < " + currentCode + ").";
            }

            PackageInfo installed = pm.getPackageInfo(expectedPkg, flags);
            Set<String> installedCerts = extractCertFingerprints(installed);
            Set<String> archiveCerts = extractCertFingerprints(archive);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && archiveCerts.isEmpty()) {
                PackageInfo archiveLegacy = pm.getPackageArchiveInfo(
                    apkFile.getAbsolutePath(),
                    PackageManager.GET_SIGNATURES
                );
                archiveCerts = extractCertFingerprints(archiveLegacy);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && installedCerts.isEmpty()) {
                PackageInfo installedLegacy = pm.getPackageInfo(
                    expectedPkg,
                    PackageManager.GET_SIGNATURES
                );
                installedCerts = extractCertFingerprints(installedLegacy);
            }
            if (!installedCerts.isEmpty() && !archiveCerts.isEmpty()) {
                boolean match = false;
                for (String c : archiveCerts) {
                    if (installedCerts.contains(c)) {
                        match = true;
                        break;
                    }
                }
                if (!match) {
                    String instShort = installedCerts.iterator().next();
                    String archShort = archiveCerts.iterator().next();
                    instShort = instShort.length() > 8 ? instShort.substring(0, 8) : instShort;
                    archShort = archShort.length() > 8 ? archShort.substring(0, 8) : archShort;
                    return "Signing certificate mismatch (installed: " + instShort
                        + "… vs update: " + archShort
                        + "…). This update was built with a different keystore and Android cannot install it over the current app. "
                        + "Back up your data, uninstall the old build once, and install the new build from GitHub Releases so future updates match.";
                }
            }
            return null;
        } catch (Exception e) {
            return "APK verification failed: " + e.getMessage();
        }
    }

    public JSONObject launchInstaller() {
        JSONObject res = new JSONObject();
        try {
            if (!canRequestPackageInstalls()) {
                res.put("started", false);
                res.put("needsPermission", true);
                res.put("error", "Allow 'Install unknown apps' permission for ProDialer to install updates.");
                return res;
            }
            File apk = resolveSafeUpdateFile(UPDATE_APK_NAME);
            if (!apk.exists() || apk.length() <= 0) {
                res.put("started", false);
                res.put("error", "Verified update APK not found. Please download again.");
                return res;
            }
            // Re-verify right before launching Package Installer
            String verifyError = verifyApkArchive(apk);
            if (verifyError != null) {
                apk.delete();
                res.put("started", false);
                res.put("error", verifyError);
                return res;
            }
            Uri contentUri = FileProvider.getUriForFile(
                appContext,
                appContext.getPackageName() + ".fileprovider",
                apk
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            appContext.startActivity(intent);
            res.put("started", true);
        } catch (Exception e) {
            try {
                res.put("started", false);
                res.put("error", e.getMessage() != null ? e.getMessage() : "Could not launch installer.");
            } catch (Exception ignored) {
            }
        }
        return res;
    }
}
