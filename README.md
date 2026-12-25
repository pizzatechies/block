# Blockaroni

A block puzzle in the style of Block Blast, by Pizza Technologies. Drag three shapes at a time onto an 8×8 board, and fill rows or columns to clear them. Clear again within three moves to keep a streak. The game ends when none of your shapes fit.

- **Adventure**: 48 levels, set out as six pizzas of eight slices. Collect toppings by clearing the lines they sit in, clear a number of lines, or reach a score.
- **Classic**: endless. New games take turns: one starts on an empty board, the next with a few shapes already on it.
- **Themes**: Party, Christmas, Seaside, Midnight and a hidden one. Christmas puts itself on from 1 December to 6 January, unless the player picks another.
- **Start over**: the button on the home screen erases levels, scores, unfinished games and found secrets, after asking. Settings stay.

One game, two ways to play it, both in portrait and both working offline:

- **Android and iPhone apps** (`android/`, `ios/`): the game in a Capacitor app, with ads from Unity LevelPlay.
- **Web page** (`www/`): any static host over HTTPS. After the first visit it plays offline and can be added to the home screen. It has no ads, because LevelPlay has no web SDK.

## Files

- `www/engine.js`: the rules and the levels, with no browser code
- `www/game.js`: splash screen, drawing, input, sound, vibration, themes and easter eggs
- `www/ads.js`, `www/ads-config.js`: when ads show, and your LevelPlay IDs
- `www/sw.js`: offline play for the web page
- `android/app/src/main/java/com/pizzatechies/blockaroni/`, `ios/App/App/`: the two apps. `LevelPlayPlugin` connects the game to the LevelPlay SDK, and `ShellPlugin` colours the strip behind the clock to match the theme
- `test/`: rule tests, run with `npm test`

Open `www/index.html` in a browser to play. Keyboard: `1` to `3` picks up a shape, arrows move it, Enter places it, Escape puts it back.

## Build the Android app

Needs Node 22 or later, JDK 21 and the Android SDK (Android Studio includes the last two).

```bash
npm install
npm run apk
```

The app lands in `android/app/build/outputs/apk/debug/app-debug.apk`. After changing anything in `www/`, run `npm run sync` or build again.

For the signed release, put `keystore.properties` in `android/` with `storeFile` set to where the `.jks` key file is, then run `npm run release`. The app lands in `android/app/build/outputs/apk/release/app-release.apk`. Never commit the key: this repo is public. Raise `versionCode` in `android/app/build.gradle` for every update.

## Build the iPhone app

Every push that touches the game builds an unsigned `.ipa` on GitHub's hosted Macs: open the run under Actions, "iPhone app", and download `blockaroni-unsigned-ipa`. iPhones only install signed apps, so sign it with your Apple ID using a tool such as Sideloadly.

On a Mac with Xcode 26 and CocoaPods, run `npm install` and `npx cap sync ios`, then open `ios/App/App.xcworkspace`, choose your team under Signing, and press Run. TestFlight and the App Store need a paid Apple Developer account.

## Turn on ads

1. In the LevelPlay dashboard, add an Android app and an iOS app, both named `com.pizzatechies.blockaroni`. In each, create a rewarded ad unit. Blockaroni only shows ads the player asks for.
2. Paste each app's key and its rewarded ad unit ID into `www/ads-config.js`. Leave `banner` and `interstitial` empty: an ad type with no ID never shows.
3. Set `testSuite: true` to check them in LevelPlay's test screen, then set it back to `false`.
4. For each extra ad network you enable, add the adapter lines the dashboard gives you to `android/app/build.gradle` and `ios/App/Podfile`, and its SKAdNetwork IDs to `ios/App/App/Info.plist`.

| Ad | When it shows |
| --- | --- |
| Banner (off) | Under the game, which shrinks to make room, so it never covers anything |
| Full screen (off) | When moving on from every second finished game or level, at least two minutes apart |
| Reward | Only if the player taps "Watch an ad to keep playing": clears three rows, once per game or level |

Offline, or with no IDs set, no ads show and the game plays as normal. Add `?ads=preview` to the web address to see placeholders.

Before publishing:

- The privacy policy is `PRIVACY.md`, public at https://github.com/pizzatechies/block/blob/HEAD/PRIVACY.md. Set `privacyUrl` to that address to link it from the ad choices box. Google Play requires one, plus the Data safety form with advertising ID declared.
- The app asks once whether ads may be personalised, and sends the answer to LevelPlay. On iPhone this is Apple's own tracking prompt. For Google ads in the EEA, UK and Switzerland you also need a Google-certified consent tool.
- If the game is aimed at children, set `childDirected: true` and remove the `AD_ID` permission from `AndroidManifest.xml`. Google Play's Families rules then apply.

<details>
<summary>Easter eggs (spoilers)</summary>

Each one found puts a star on the bunting. Click the bunting for riddles. They never change the score.

| Guest | How to find it |
| --- | --- |
| The conga line | Clear a line with five blocks of one colour side by side |
| The pizza delivery | Clear a row and a column in one move |
| The bunting choir | Poke blocks in the colour order of the flags: yellow, blue, green, pink, orange, cream |
| The nappers | Leave the game alone for 25 seconds |
| The hat dealer | Tap the title five times, or type `party` |
| The shy one | Poke the same block eight times; it changes colour for good |

Finding all six starts a disco.

Three more come only while the Christmas theme is on:

| Guest | How to find it |
| --- | --- |
| The man with the sack | Let the blocks fall asleep, then wait seven seconds more |
| The snowman | Stack white blocks three high, from more than one piece |
| The present | Tap the present on the home screen three times |

The bunting choir also sings a different song at Christmas, and the hats change.

The black and gold theme unlocks after five taps on "Powered by Pizza Technologies".
</details>

Fonts: Titan One and Figtree, under the SIL Open Font License (`www/fonts/`).
