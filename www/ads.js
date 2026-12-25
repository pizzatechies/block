// Ads. In the apps these come from Unity LevelPlay (LevelPlayPlugin.java and .swift).
// LevelPlay has no web SDK, so browsers get none, except placeholders in preview mode.
// The game only sees: start, canReward, between, reward.
// A kind of ad with no ID never shows, so with only a reward ID, players see an ad only when they ask for one.
const Ads = (() => {
  const platform = window.Capacitor?.getPlatform?.(), plugin = window.Capacitor?.Plugins?.LevelPlay;
  const config = window.AD_CONFIG || {}, ids = config[platform] || config.android || {};
  const native = Boolean(plugin && ids.appKey && (ids.rewarded || ids.interstitial || ids.banner)), preview = !native && Boolean(config.preview);
  const root = document.documentElement;
  let rewardReady = false, onChange = () => {}, finished = 0, lastAd = 0;

  function dialog(html) {
    const el = document.createElement('dialog');
    el.innerHTML = html; document.body.append(el); el.showModal();
    return el;
  }

  /* ---------- LevelPlay ---------- */
  const KEY = 'blockparty-adconsent';
  const readConsent = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  function askConsent() {
    const el = dialog(`<h2>Your ad choices</h2>
      <p>Ads keep Blockaroni free. If you say yes, Unity LevelPlay and its ad partners can use your device’s advertising ID to pick ads for you. If you say no, you still see ads, just less relevant ones.</p>
      <p class="policy" hidden><a>Privacy policy</a></p>
      <div class="pair"><button value="yes">Yes, that’s fine</button><button value="no">No thanks</button></div>`);
    if (/^https:/.test(config.privacyUrl)) { el.querySelector('a').href = config.privacyUrl; el.querySelector('.policy').hidden = false; }
    el.addEventListener('close', () => el.remove());
    el.querySelector('.pair').addEventListener('click', e => {
      if (!e.target.value) return;
      const yes = e.target.value === 'yes';
      try { localStorage.setItem(KEY, yes); } catch {}
      el.close();
      connect(yes);
    });
  }
  // Safe to repeat: starts the SDK once, then only updates consent and loads what is missing.
  const connect = consent => plugin.start({
    appKey: ids.appKey, banner: ids.banner, interstitial: ids.interstitial, rewarded: ids.rewarded,
    consent, childDirected: Boolean(config.childDirected), testSuite: Boolean(config.testSuite),
  }).catch(e => console.warn('Ads could not start', e));

  function startNative() {
    plugin.addListener('rewardedReady', e => { rewardReady = e.ready; onChange(); });
    const go = () => {
      const consent = config.childDirected ? false : readConsent();
      if (typeof consent === 'boolean') connect(consent);
      return typeof consent === 'boolean';
    };
    // On iPhone the plugin shows Apple's own tracking prompt, which has to be the only question.
    const iphone = platform === 'ios';
    if (iphone) connect(false); else if (!go()) askConsent();
    addEventListener('online', iphone ? () => connect(false) : go);
    if (!config.childDirected) {
      const b = document.getElementById('adchoices');
      b.hidden = false; b.onclick = iphone ? () => plugin.openSettings() : askConsent;
    }
  }

  /* ---------- Placeholders ---------- */
  function startPreview() {
    rewardReady = true;
    if (!ids.banner) return;
    root.classList.add('has-banner');
    const el = document.createElement('div');
    el.id = 'banner'; el.textContent = 'Banner ad goes here';
    document.body.append(el);
  }
  const placeholder = (title, seconds) => new Promise(done => {
    const el = dialog(`<h2>${title}</h2><p>This is a placeholder. In the phone app, a LevelPlay ad fills the screen here.</p><button disabled></button>`);
    const b = el.querySelector('button');
    const tick = () => {
      b.textContent = seconds > 0 ? `Closes in ${seconds}` : 'Close ad';
      b.disabled = seconds > 0;
      if (seconds-- > 0) setTimeout(tick, 1000); else b.focus();
    };
    el.addEventListener('cancel', e => { if (b.disabled) e.preventDefault(); });
    el.addEventListener('close', () => { el.remove(); done(true); });
    b.onclick = () => el.close();
    tick();
  });

  return {
    start(changed) {
      onChange = changed;
      if (native) startNative(); else if (preview) startPreview();
      onChange();
    },
    canReward: () => rewardReady,
    // Call when a finished game is about to restart. Resolves when it is time to play.
    async between() {
      if (!ids.interstitial || ++finished < (config.everyGames || 2)) return;
      if (preview) { finished = 0; return placeholder('Full-screen ad', 3); }
      if (!native || Date.now() - lastAd < (config.minGapSeconds ?? 120) * 1000) return;
      const { shown } = await plugin.showInterstitial().catch(() => ({ shown: false }));
      if (shown) { finished = 0; lastAd = Date.now(); }
    },
    // Resolves true only if the player earned the reward.
    async reward() {
      if (preview) return placeholder('Reward ad', 5);
      if (!native) return false;
      const { rewarded } = await plugin.showRewarded().catch(() => ({ rewarded: false }));
      if (rewarded) lastAd = Date.now();
      return rewarded;
    },
  };
})();
