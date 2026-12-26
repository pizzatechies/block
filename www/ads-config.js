// Paste your IDs from the LevelPlay dashboard here. They are not secrets: every app ships them.
// Without an app key and at least one ad unit ID, the app runs normally and shows no ads.
// Banner and full-screen ads are left empty on purpose: Blockaroni only shows the ad a player asks for.
window.AD_CONFIG = {
  android: {             // LevelPlay treats Android and iPhone as two apps, each with its own IDs
    appKey: '2af6376b5',
    banner: '',        // ad unit IDs
    interstitial: '',
    rewarded: 'fztt0g4mwftmwkb7',
  },
  ios: {
    appKey: '2af64965d',
    banner: '',
    interstitial: '',
    rewarded: 'dhlylizazcp1z7ds',
  },
  privacyUrl: 'https://pizzatechnologies.dpdns.org/apps/app/blockaroni/privacy/', // your privacy policy, linked from the ad choices box (Google Play requires one)
  childDirected: false, // true if the game is aimed at children: turns personalised ads off for everyone
  everyGames: 2,       // full-screen ad after every Nth finished game...
  minGapSeconds: 120,  // ...but never closer together than this
  testSuite: false,    // true opens LevelPlay's own test screen at launch. Never release with this on.
  preview: /[?&]ads=preview\b/.test(location.search), // placeholder ads in a browser, for checking layout
};
