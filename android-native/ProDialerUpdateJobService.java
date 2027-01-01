package com.prodialer;

import android.app.job.JobParameters;
import android.app.job.JobService;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Battery- and network-aware periodic background update checker using Android JobScheduler.
 * Zero extra Gradle dependencies and completely isolated from ProDialerSipKeepAliveService.
 */
public class ProDialerUpdateJobService extends JobService {

    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "ProDialerUpdateJob");
        t.setDaemon(true);
        return t;
    });

    @Override
    public boolean onStartJob(JobParameters params) {
        final ProDialerUpdater updater = ProDialerUpdater.getInstance(getApplicationContext());
        if (!updater.isAutoCheckEnabled() || !updater.isNetworkAvailable()) {
            return false;
        }
        executor.execute(() -> {
            try {
                ProDialerUpdater.ReleaseInfo info = updater.checkForUpdatesSync();
                if (info.updateAvailable) {
                    updater.maybeNotifyBackgroundUpdate(info);
                    if (updater.isAutoDownloadWifiEnabled() && updater.isOnWifi()) {
                        updater.startDownload(info.apkUrl, info.sha256, info.apkSize, true);
                    }
                }
            } catch (Exception ignored) {
                // Offline or GitHub API temporarily unavailable — stay silent and preserve SIP uptime
            } finally {
                jobFinished(params, false);
            }
        });
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        executor.shutdownNow();
    }
}
