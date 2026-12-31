package com.prodialer;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @SuppressWarnings("deprecation")
    public static void wakeForIncomingCall(Context ctx) {
        if (ctx == null) return;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.FULL_WAKE_LOCK
                        | PowerManager.ACQUIRE_CAUSES_WAKEUP
                        | PowerManager.ON_AFTER_RELEASE,
                    "prodialer:incoming_call_wake"
                );
                wl.setReferenceCounted(false);
                wl.acquire(6000L);
            }
        } catch (Exception ignored) {
        }
    }

    private boolean isAnyCallActive() {
        try {
            if (ProDialerInCallService.hasActiveOrRingingCall()) return true;
        } catch (Exception ignored) {
        }
        try {
            ProDialerSipEngine eng = ProDialerSipEngine.peekInstance();
            if (eng != null && eng.hasActiveCall()) return true;
        } catch (Exception ignored) {
        }
        return false;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ProDialerNativePlugin.class);
        super.onCreate(savedInstanceState);
        applyCallWakeFlags(getIntent());

        Window window = getWindow();
        if (window != null) {
            WindowCompat.setDecorFitsSystemWindows(window, false);
            applySystemBarAppearance(true, Color.parseColor("#0C1424"));

            View content = findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(Color.parseColor("#0C1424"));
                ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
                    Insets insets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                    return WindowInsetsCompat.CONSUMED;
                });
                ViewCompat.requestApplyInsets(content);
            }
        }
    }

    @SuppressWarnings("deprecation")
    public void applyCallWakeFlags(Intent intent) {
        boolean fromCall = (intent != null && intent.getBooleanExtra(ProDialerInCallService.EXTRA_FROM_INCALL, false))
            || isAnyCallActive();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(fromCall);
                setTurnScreenOn(fromCall);
            }
            Window window = getWindow();
            if (window != null) {
                if (fromCall) {
                    window.addFlags(
                        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    );
                } else {
                    window.clearFlags(
                        WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                    );
                }
            }
        } catch (Exception ignored) {
        }
    }

    public void applySystemBarAppearance(boolean darkTheme, int barColor) {
        Window window = getWindow();
        if (window == null) return;
        try {
            window.getDecorView().setBackgroundColor(barColor);
            View content = findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(barColor);
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                window.setStatusBarColor(barColor);
                window.setNavigationBarColor(barColor);
            }
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, window.getDecorView());
            if (controller != null) {
                controller.setAppearanceLightStatusBars(!darkTheme);
                controller.setAppearanceLightNavigationBars(!darkTheme);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyCallWakeFlags(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyCallWakeFlags(intent);
    }
}
