package com.pizzatechies.blockaroni;

import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup.LayoutParams;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private View cover;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LevelPlayPlugin.class);
        registerPlugin(ShellPlugin.class);
        super.onCreate(savedInstanceState);
        cover();

        // Back goes from a game to the map or home screen, which the page tracks as one history entry.
        // From the home screen it leaves the app, without closing it.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView page = getBridge().getWebView();
                if (page.canGoBack()) page.goBack();
                else moveTaskToBack(true);
            }
        });
    }

    /** Keeps the picture of Android's launch screen over the page until the page has drawn the same one itself. */
    private void cover() {
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.launch_logo);
        int size = Math.round(288 * getResources().getDisplayMetrics().density); // the launch screen's icon size
        FrameLayout picture = new FrameLayout(this);
        picture.setBackgroundResource(R.color.opening);
        picture.addView(logo, new FrameLayout.LayoutParams(size, size, Gravity.CENTER));
        cover = picture;
        addContentView(cover, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        cover.postDelayed(this::uncover, 20000); // in case the page never says so. A slow phone's first start can take over 10 s.
    }

    void uncover() {
        if (cover == null) return;
        View picture = cover;
        cover = null;
        picture.animate().alpha(0).setDuration(120).withEndAction(() -> ((FrameLayout) picture.getParent()).removeView(picture));
    }
}
