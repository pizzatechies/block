package com.pizzatechies.blockaroni;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/** What the page can't do itself: hand over from the launch screen, colour the strips behind the clock and the
 * navigation bar, and vibrate well. */
@CapacitorPlugin(name = "Shell")
public class ShellPlugin extends Plugin {

    private Integer color;
    private boolean light;

    /** `light` says whether text on this colour is light. */
    @PluginMethod
    public void paint(PluginCall call) {
        final int next;
        try {
            next = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException e) {
            call.reject("Not a colour");
            return;
        }
        getActivity().runOnUiThread(() -> {
            color = next;
            light = call.getBoolean("light", false);
            repaint();
            call.resolve();
        });
    }

    /** The page has drawn its first picture. */
    @PluginMethod
    public void ready(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).uncover();
            call.resolve();
        });
    }

    private void repaint() {
        if (color == null) return;
        Window window = getActivity().getWindow();
        window.getDecorView().setBackgroundColor(color);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setAppearanceLightStatusBars(!light); // Android calls dark icons "light bars"
        bars.setAppearanceLightNavigationBars(!light);
    }

    // Capacitor's SystemBars puts its own colours back whenever a setting such as dark mode changes.
    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        getActivity().getWindow().getDecorView().post(this::repaint);
    }

    /** Plays one of Android's own effects where the phone has them, otherwise a pattern of milliseconds on, off, on... */
    @PluginMethod
    public void buzz(PluginCall call) throws JSONException {
        Vibrator vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        int effect = call.getInt("effect", -1);
        if (effect >= 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            vibrator.vibrate(VibrationEffect.createPredefined(effect));
        } else {
            JSArray pattern = call.getArray("pattern");
            long[] timings = new long[pattern.length() + 1]; // the first number is the wait before it starts
            for (int i = 1; i < timings.length; i++) timings[i] = pattern.getLong(i - 1);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(timings, -1));
            } else {
                vibrator.vibrate(timings, -1);
            }
        }
        call.resolve();
    }
}
