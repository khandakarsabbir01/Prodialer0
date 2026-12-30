package com.prodialer;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Handles Answer, Decline, and Hang Up actions tapped directly from the
 * incoming/ongoing call notification shade or lock screen for both
 * cellular (InCallService) and built-in SIP calls.
 */
public class ProDialerCallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        if (ProDialerInCallService.ACTION_ANSWER.equals(action)) {
            ProDialerInCallService.answerCurrentCall();
            openMainActivity(context);
        } else if (ProDialerInCallService.ACTION_DECLINE.equals(action)) {
            ProDialerInCallService.rejectCurrentCall();
        } else if (ProDialerInCallService.ACTION_HANGUP.equals(action)) {
            ProDialerInCallService.hangupCurrentCall();
        } else if (ProDialerSipEngine.ACTION_SIP_ANSWER.equals(action)) {
            ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
            if (engine != null) engine.answerIncomingCall();
            openMainActivity(context);
        } else if (ProDialerSipEngine.ACTION_SIP_DECLINE.equals(action)) {
            ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
            if (engine != null) engine.rejectIncomingCall();
        } else if (ProDialerSipEngine.ACTION_SIP_HANGUP.equals(action)) {
            ProDialerSipEngine engine = ProDialerSipEngine.peekInstance();
            if (engine != null) engine.hangupCall();
        }
    }

    private void openMainActivity(Context context) {
        try {
            Intent open = new Intent(context, MainActivity.class);
            open.putExtra(ProDialerInCallService.EXTRA_FROM_INCALL, true);
            open.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_SINGLE_TOP |
                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            );
            context.startActivity(open);
        } catch (Exception ignored) {
        }
    }
}
