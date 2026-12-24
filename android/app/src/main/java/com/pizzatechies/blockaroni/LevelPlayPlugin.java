package com.pizzatechies.blockaroni;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import androidx.annotation.NonNull;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.unity3d.mediation.LevelPlay;
import com.unity3d.mediation.LevelPlayAdError;
import com.unity3d.mediation.LevelPlayAdInfo;
import com.unity3d.mediation.LevelPlayAdSize;
import com.unity3d.mediation.LevelPlayConfiguration;
import com.unity3d.mediation.LevelPlayInitError;
import com.unity3d.mediation.LevelPlayInitListener;
import com.unity3d.mediation.LevelPlayInitRequest;
import com.unity3d.mediation.LevelPlayPrivacySettings;
import com.unity3d.mediation.banner.LevelPlayBannerAdView;
import com.unity3d.mediation.banner.LevelPlayBannerAdViewListener;
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAd;
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAdListener;
import com.unity3d.mediation.rewarded.LevelPlayReward;
import com.unity3d.mediation.rewarded.LevelPlayRewardedAd;
import com.unity3d.mediation.rewarded.LevelPlayRewardedAdListener;

/**
 * Unity LevelPlay for the game's web page (see www/ads.js).
 *
 * Everything runs on the main thread. A failed load is retried with a growing delay, and again
 * when the app returns to the front or the page reports that the connection is back.
 */
@CapacitorPlugin(name = "LevelPlay")
public class LevelPlayPlugin extends Plugin {

    private static final String TAG = "LevelPlayPlugin";
    private static final long FIRST_RETRY_MS = 15_000, LAST_RETRY_MS = 240_000;

    private enum Phase { OFF, STARTING, READY }

    private final Handler main = new Handler(Looper.getMainLooper());
    private Phase phase = Phase.OFF;
    private boolean testSuite;
    private String bannerId, interstitialId, rewardedId;

    private LevelPlayBannerAdView banner;
    private LevelPlayInterstitialAd interstitial;
    private LevelPlayRewardedAd rewarded;
    private boolean bannerLoading, bannerLoaded, interstitialLoading, rewardedLoading;

    private PluginCall interstitialCall, rewardedCall;
    private boolean earned;

    private long retryDelay = FIRST_RETRY_MS;
    private final Runnable retry = this::loadMissing;

    /* ---------- Called from the page ---------- */

    @PluginMethod
    public void start(PluginCall call) {
        String appKey = call.getString("appKey", "");
        if (appKey.isEmpty()) {
            call.reject("No LevelPlay app key");
            return;
        }
        main.post(() -> {
            boolean consent = Boolean.TRUE.equals(call.getBoolean("consent", false));
            LevelPlayPrivacySettings.setCOPPA(Boolean.TRUE.equals(call.getBoolean("childDirected", false)));
            LevelPlayPrivacySettings.setGDPRConsent(consent);
            LevelPlayPrivacySettings.setCCPA(!consent); // true means "do not sell or share"
            call.resolve();

            if (phase == Phase.READY) loadMissing();
            if (phase != Phase.OFF) return;

            bannerId = call.getString("banner", "");
            interstitialId = call.getString("interstitial", "");
            rewardedId = call.getString("rewarded", "");
            testSuite = Boolean.TRUE.equals(call.getBoolean("testSuite", false));
            if (testSuite) LevelPlay.setMetaData("is_test_suite", "enable");

            phase = Phase.STARTING;
            LevelPlay.init(
                getContext().getApplicationContext(),
                new LevelPlayInitRequest.Builder(appKey).build(),
                new LevelPlayInitListener() {
                    @Override
                    public void onInitSuccess(@NonNull LevelPlayConfiguration configuration) {
                        main.post(LevelPlayPlugin.this::onReady);
                    }

                    @Override
                    public void onInitFailed(@NonNull LevelPlayInitError error) {
                        // Usually no connection. The page calls start() again when it is back online.
                        Log.w(TAG, "Init failed: " + error);
                        main.post(() -> phase = Phase.OFF);
                    }
                }
            );
        });
    }

    @PluginMethod
    public void showInterstitial(PluginCall call) {
        main.post(() -> {
            if (interstitial == null || interstitialCall != null || !interstitial.isAdReady()) {
                call.resolve(new JSObject().put("shown", false));
                return;
            }
            interstitialCall = call;
            interstitial.showAd(getActivity());
        });
    }

    @PluginMethod
    public void showRewarded(PluginCall call) {
        main.post(() -> {
            if (rewarded == null || rewardedCall != null || !rewarded.isAdReady()) {
                call.resolve(new JSObject().put("rewarded", false));
                tellRewardedReady();
                return;
            }
            earned = false;
            rewardedCall = call;
            rewarded.showAd(getActivity());
        });
    }

    /* ---------- Setup and loading ---------- */

    private void onReady() {
        phase = Phase.READY;
        if (testSuite) {
            LevelPlay.launchTestSuite(getContext().getApplicationContext());
            return;
        }
        if (!interstitialId.isEmpty()) {
            interstitial = new LevelPlayInterstitialAd(interstitialId);
            interstitial.setListener(interstitialListener);
        }
        if (!rewardedId.isEmpty()) {
            rewarded = new LevelPlayRewardedAd(rewardedId);
            rewarded.setListener(rewardedListener);
        }
        if (!bannerId.isEmpty()) addBanner();
        loadMissing();
    }

    private void loadMissing() {
        main.removeCallbacks(retry);
        if (phase != Phase.READY) return;
        if (banner != null && !bannerLoaded && !bannerLoading) {
            bannerLoading = true;
            banner.loadAd();
        }
        if (interstitial != null && interstitialCall == null && !interstitialLoading && !interstitial.isAdReady()) {
            interstitialLoading = true;
            interstitial.loadAd();
        }
        if (rewarded != null && rewardedCall == null && !rewardedLoading && !rewarded.isAdReady()) {
            rewardedLoading = true;
            rewarded.loadAd();
        }
    }

    private void retryLater(LevelPlayAdError error) {
        Log.w(TAG, "Ad did not load, retrying in " + retryDelay / 1000 + "s: " + error);
        main.removeCallbacks(retry);
        main.postDelayed(retry, retryDelay);
        retryDelay = Math.min(retryDelay * 2, LAST_RETRY_MS);
    }

    /** Adds the banner under the page and shortens the page to match, so an ad never covers the game. */
    private void addBanner() {
        LevelPlayAdSize adaptive = LevelPlayAdSize.createAdaptiveAdSize(getActivity());
        LevelPlayAdSize size = adaptive != null ? adaptive : LevelPlayAdSize.BANNER;
        banner = new LevelPlayBannerAdView(
            getActivity(),
            bannerId,
            new LevelPlayBannerAdView.Config.Builder().setAdSize(size).build()
        );
        banner.setBannerListener(bannerListener);
        banner.setVisibility(View.GONE);
        CoordinatorLayout.LayoutParams at = new CoordinatorLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, bannerHeight());
        at.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        ((ViewGroup) getBridge().getWebView().getParent()).addView(banner, at);
    }

    private int bannerHeight() {
        return Math.round(banner.getAdSize().getHeight() * getContext().getResources().getDisplayMetrics().density);
    }

    private void showBanner() {
        if (banner == null || banner.getVisibility() == View.VISIBLE) return;
        banner.setVisibility(View.VISIBLE);
        View page = getBridge().getWebView();
        ViewGroup.MarginLayoutParams params = (ViewGroup.MarginLayoutParams) page.getLayoutParams();
        params.bottomMargin = bannerHeight();
        page.setLayoutParams(params);
    }

    /* ---------- Finishing ---------- */

    private void finishInterstitial(boolean shown) {
        if (interstitialCall == null) return;
        interstitialCall.resolve(new JSObject().put("shown", shown));
        interstitialCall = null;
        loadMissing();
    }

    private void finishRewarded() {
        if (rewardedCall == null) return;
        rewardedCall.resolve(new JSObject().put("rewarded", earned));
        rewardedCall = null;
        loadMissing();
        tellRewardedReady();
    }

    private void tellRewardedReady() {
        notifyListeners("rewardedReady", new JSObject().put("ready", rewarded != null && rewarded.isAdReady()), true);
    }

    /* ---------- App lifecycle ---------- */

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (banner != null) banner.resumeAutoRefresh();
        retryDelay = FIRST_RETRY_MS;
        loadMissing();
        // Back from a full-screen ad. If a network never reports it closed, don't leave the game waiting.
        if (interstitialCall != null) main.postDelayed(() -> finishInterstitial(true), 3000);
        if (rewardedCall != null) main.postDelayed(this::finishRewarded, 5000);
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        main.removeCallbacks(retry);
        if (banner != null) banner.pauseAutoRefresh();
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacksAndMessages(null);
        if (banner != null) banner.destroy();
        banner = null;
        super.handleOnDestroy();
    }

    /* ---------- LevelPlay listeners ---------- */

    private final LevelPlayBannerAdViewListener bannerListener = new LevelPlayBannerAdViewListener() {
        @Override
        public void onAdLoaded(@NonNull LevelPlayAdInfo info) {
            main.post(() -> {
                bannerLoading = false;
                bannerLoaded = true;
                showBanner();
            });
        }

        @Override
        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {
            main.post(() -> {
                bannerLoading = false;
                if (!bannerLoaded) retryLater(error); // later refreshes are LevelPlay's job
            });
        }
    };

    private final LevelPlayInterstitialAdListener interstitialListener = new LevelPlayInterstitialAdListener() {
        @Override
        public void onAdLoaded(@NonNull LevelPlayAdInfo info) {
            main.post(() -> {
                interstitialLoading = false;
                retryDelay = FIRST_RETRY_MS;
            });
        }

        @Override
        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {
            main.post(() -> {
                interstitialLoading = false;
                retryLater(error);
            });
        }

        @Override
        public void onAdDisplayed(@NonNull LevelPlayAdInfo info) {}

        @Override
        public void onAdDisplayFailed(@NonNull LevelPlayAdError error, @NonNull LevelPlayAdInfo info) {
            main.post(() -> finishInterstitial(false));
        }

        @Override
        public void onAdClosed(@NonNull LevelPlayAdInfo info) {
            main.post(() -> finishInterstitial(true));
        }
    };

    private final LevelPlayRewardedAdListener rewardedListener = new LevelPlayRewardedAdListener() {
        private boolean closed;

        @Override
        public void onAdLoaded(@NonNull LevelPlayAdInfo info) {
            main.post(() -> {
                rewardedLoading = false;
                retryDelay = FIRST_RETRY_MS;
                tellRewardedReady();
            });
        }

        @Override
        public void onAdLoadFailed(@NonNull LevelPlayAdError error) {
            main.post(() -> {
                rewardedLoading = false;
                tellRewardedReady();
                retryLater(error);
            });
        }

        @Override
        public void onAdDisplayed(@NonNull LevelPlayAdInfo info) {
            main.post(() -> closed = false);
        }

        @Override
        public void onAdDisplayFailed(@NonNull LevelPlayAdError error, @NonNull LevelPlayAdInfo info) {
            main.post(LevelPlayPlugin.this::finishRewarded);
        }

        // The reward and the close can arrive in either order.
        @Override
        public void onAdRewarded(@NonNull LevelPlayReward reward, @NonNull LevelPlayAdInfo info) {
            main.post(() -> {
                earned = true;
                if (closed) finishRewarded();
            });
        }

        @Override
        public void onAdClosed(@NonNull LevelPlayAdInfo info) {
            main.post(() -> {
                closed = true;
                if (earned) finishRewarded();
                else main.postDelayed(LevelPlayPlugin.this::finishRewarded, 3000);
            });
        }
    };
}
