import AppTrackingTransparency
import Capacitor
import IronSource
import UIKit

/// Unity LevelPlay for the game's web page (see www/ads.js). The Android twin is LevelPlayPlugin.java.
///
/// Everything runs on the main thread. A failed load is retried with a growing delay, and again
/// when the app returns to the front or the page reports that the connection is back.
@objc(LevelPlayPlugin)
public class LevelPlayPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LevelPlayPlugin"
    public let jsName = "LevelPlay"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showInterstitial", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showRewarded", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    private enum Phase { case off, starting, ready }
    private static let firstRetry: TimeInterval = 15, lastRetry: TimeInterval = 240

    private var phase = Phase.off
    private var banner: LPMBannerAdView?
    private var interstitial: LPMInterstitialAd?
    private var rewarded: LPMRewardedAd?
    private let bannerEvents = AdEvents(), interstitialEvents = AdEvents(), rewardedEvents = AdEvents()
    private var bannerLoading = false, bannerLoaded = false, interstitialLoading = false, rewardedLoading = false

    private var interstitialCall: CAPPluginCall?
    private var rewardedCall: CAPPluginCall?
    private var earned = false, closed = false

    private var retryDelay = LevelPlayPlugin.firstRetry
    private var retry: DispatchWorkItem?
    private var waitingToAsk: NSObjectProtocol?

    override public func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(cameToFront), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    // MARK: - Called from the page

    @objc func start(_ call: CAPPluginCall) {
        let appKey = call.getString("appKey") ?? ""
        guard !appKey.isEmpty else { return call.reject("No LevelPlay app key") }
        let forChildren = call.getBool("childDirected") ?? false
        DispatchQueue.main.async {
            self.askToTrack(unless: forChildren) { allowed in
                LPMPrivacySettings.setCOPPA(forChildren)
                LPMPrivacySettings.setGDPRConsent(allowed)
                LPMPrivacySettings.setCCPA(!allowed) // true means "do not sell or share"
                call.resolve()
                if self.phase == .ready { self.loadMissing() }
                if self.phase == .off { self.connect(appKey, call) }
            }
        }
    }

    @objc func showInterstitial(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.interstitialCall == nil, let ad = self.interstitial, ad.isAdReady(),
                  let screen = self.bridge?.viewController else {
                return call.resolve(["shown": false])
            }
            self.interstitialCall = call
            ad.showAd(viewController: screen, placementName: nil)
        }
    }

    @objc func showRewarded(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.rewardedCall == nil, let ad = self.rewarded, ad.isAdReady(),
                  let screen = self.bridge?.viewController else {
                self.tellRewardedReady()
                return call.resolve(["rewarded": false])
            }
            self.earned = false
            self.closed = false
            self.rewardedCall = call
            ad.showAd(viewController: screen, placementName: nil)
        }
    }

    /// Where the player changes their answer to Apple's tracking prompt.
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }

    // MARK: - Setup and loading

    /// Apple shows its prompt once, and only while the app is active. Later calls return the saved answer.
    private func askToTrack(unless forChildren: Bool, then done: @escaping (Bool) -> Void) {
        if forChildren { return done(false) }
        guard UIApplication.shared.applicationState == .active else {
            if let old = waitingToAsk { NotificationCenter.default.removeObserver(old) }
            waitingToAsk = NotificationCenter.default.addObserver(
                forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
                guard let self = self, let token = self.waitingToAsk else { return }
                NotificationCenter.default.removeObserver(token)
                self.waitingToAsk = nil
                self.askToTrack(unless: false, then: done)
            }
            return
        }
        ATTrackingManager.requestTrackingAuthorization { status in
            DispatchQueue.main.async { done(status == .authorized) }
        }
    }

    private func connect(_ appKey: String, _ call: CAPPluginCall) {
        let bannerId = call.getString("banner") ?? ""
        let interstitialId = call.getString("interstitial") ?? ""
        let rewardedId = call.getString("rewarded") ?? ""
        let testSuite = call.getBool("testSuite") ?? false
        if testSuite { LevelPlay.setMetaDataWithKey("is_test_suite", value: "enable") }

        phase = .starting
        LevelPlay.initWith(LPMInitRequestBuilder(appKey: appKey).build()) { _, error in
            DispatchQueue.main.async {
                if let error = error {
                    // Usually no connection. The page calls start() again when it is back online.
                    CAPLog.print("LevelPlay: init failed:", error.localizedDescription)
                    self.phase = .off
                    return
                }
                self.phase = .ready
                if testSuite {
                    if let screen = self.bridge?.viewController { LevelPlay.launchTestSuite(screen) }
                    return
                }
                if !interstitialId.isEmpty { self.addInterstitial(interstitialId) }
                if !rewardedId.isEmpty { self.addRewarded(rewardedId) }
                if !bannerId.isEmpty { self.addBanner(bannerId) }
                self.loadMissing()
            }
        }
    }

    private func addInterstitial(_ id: String) {
        let ad = LPMInterstitialAd(adUnitId: id)
        interstitialEvents.loaded = { [weak self] in
            self?.interstitialLoading = false
            self?.retryDelay = Self.firstRetry
        }
        interstitialEvents.loadFailed = { [weak self] error in
            self?.interstitialLoading = false
            self?.retryLater(error)
        }
        interstitialEvents.showFailed = { [weak self] in self?.finishInterstitial(shown: false) }
        interstitialEvents.closed = { [weak self] in self?.finishInterstitial(shown: true) }
        ad.setDelegate(interstitialEvents)
        interstitial = ad
    }

    private func addRewarded(_ id: String) {
        let ad = LPMRewardedAd(adUnitId: id)
        rewardedEvents.loaded = { [weak self] in
            self?.rewardedLoading = false
            self?.retryDelay = Self.firstRetry
            self?.tellRewardedReady()
        }
        rewardedEvents.loadFailed = { [weak self] error in
            self?.rewardedLoading = false
            self?.tellRewardedReady()
            self?.retryLater(error)
        }
        rewardedEvents.showFailed = { [weak self] in self?.finishRewarded() }
        // The reward and the close can arrive in either order.
        rewardedEvents.rewarded = { [weak self] in
            guard let self = self else { return }
            self.earned = true
            if self.closed { self.finishRewarded() }
        }
        rewardedEvents.closed = { [weak self] in
            guard let self = self else { return }
            self.closed = true
            if self.earned { return self.finishRewarded() }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { self.finishRewarded() }
        }
        ad.setDelegate(rewardedEvents)
        rewarded = ad
    }

    private func addBanner(_ id: String) {
        guard let game = bridge?.viewController?.parent as? GameViewController else { return }
        let builder = LPMBannerAdViewConfigBuilder()
        var size = CGSize(width: 320, height: 50) // LevelPlay's default banner
        if let adaptive = LPMAdSize.createAdaptive() {
            _ = builder.set(adSize: adaptive)
            size = CGSize(width: adaptive.width, height: adaptive.height)
        }
        let ad = LPMBannerAdView(adUnitId: id, config: builder.build())
        bannerEvents.loaded = { [weak self, weak game] in
            self?.bannerLoading = false
            self?.bannerLoaded = true
            self?.banner?.isHidden = false
            game?.makeRoom(forBannerHeight: size.height)
        }
        bannerEvents.loadFailed = { [weak self] error in
            guard let self = self else { return }
            self.bannerLoading = false
            if !self.bannerLoaded { self.retryLater(error) } // later refreshes are LevelPlay's job
        }
        ad.setDelegate(bannerEvents)
        ad.isHidden = true
        game.addBanner(ad, size: size)
        banner = ad
    }

    private func loadMissing() {
        retry?.cancel()
        guard phase == .ready else { return }
        if let ad = banner, !bannerLoaded, !bannerLoading, let screen = bridge?.viewController {
            bannerLoading = true
            ad.loadAd(with: screen)
        }
        if let ad = interstitial, interstitialCall == nil, !interstitialLoading, !ad.isAdReady() {
            interstitialLoading = true
            ad.loadAd()
        }
        if let ad = rewarded, rewardedCall == nil, !rewardedLoading, !ad.isAdReady() {
            rewardedLoading = true
            ad.loadAd()
        }
    }

    private func retryLater(_ error: Error) {
        CAPLog.print("LevelPlay: ad did not load, retrying in \(Int(retryDelay))s:", error.localizedDescription)
        retry?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.loadMissing() }
        retry = work
        DispatchQueue.main.asyncAfter(deadline: .now() + retryDelay, execute: work)
        retryDelay = min(retryDelay * 2, Self.lastRetry)
    }

    @objc private func cameToFront() {
        retryDelay = Self.firstRetry
        loadMissing()
    }

    // MARK: - Finishing

    private func finishInterstitial(shown: Bool) {
        guard let call = interstitialCall else { return }
        interstitialCall = nil
        call.resolve(["shown": shown])
        loadMissing()
    }

    private func finishRewarded() {
        guard let call = rewardedCall else { return }
        rewardedCall = nil
        call.resolve(["rewarded": earned])
        loadMissing()
        tellRewardedReady()
    }

    private func tellRewardedReady() {
        notifyListeners("rewardedReady", data: ["ready": rewarded?.isAdReady() ?? false], retainUntilConsumed: true)
    }
}

/// One ad's callbacks, moved to the main thread. The three formats share most of their methods.
final class AdEvents: NSObject, LPMInterstitialAdDelegate, LPMRewardedAdDelegate, LPMBannerAdViewDelegate {
    var loaded: () -> Void = {}
    var loadFailed: (Error) -> Void = { _ in }
    var showFailed: () -> Void = {}
    var rewarded: () -> Void = {}
    var closed: () -> Void = {}

    func didLoadAd(with adInfo: LPMAdInfo) { DispatchQueue.main.async { self.loaded() } }
    func didFailToLoadAd(withAdUnitId adUnitId: String, error: Error) { DispatchQueue.main.async { self.loadFailed(error) } }
    func didDisplayAd(with adInfo: LPMAdInfo) {}
    func didFailToDisplayAd(with adInfo: LPMAdInfo, error: Error) { DispatchQueue.main.async { self.showFailed() } }
    func didRewardAd(with adInfo: LPMAdInfo, reward: LPMReward) { DispatchQueue.main.async { self.rewarded() } }
    func didCloseAd(with adInfo: LPMAdInfo) { DispatchQueue.main.async { self.closed() } }
}
