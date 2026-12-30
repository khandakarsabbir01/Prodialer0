package com.prodialer;

import android.content.Intent;
import android.telecom.Call;
import android.telecom.InCallService;

/**
 * Minimal InCallService required by Android so ProDialer appears in the
 * system "Default phone / dial app" picker (RoleManager.ROLE_DIALER).
 */
public class ProDialerInCallService extends InCallService {

    @Override
    public void onCallAdded(Call call) {
        super.onCallAdded(call);
        try {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_SINGLE_TOP |
                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            );
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCallRemoved(Call call) {
        super.onCallRemoved(call);
    }
}
