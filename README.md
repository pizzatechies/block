# Block Party

A block puzzle in the style of Block Blast. Drag three shapes at a time onto an 8×8 board, and fill rows or columns to clear them. Clear again within three moves to keep a streak. The game ends when none of your shapes fit.

One game, two ways to play it, both in portrait and both working offline:

- **Android app** (`android/`): the game in a Capacitor app, with ads from Unity LevelPlay.
- **Web page** (`www/`): any static host over HTTPS. After the first visit it plays offline and can be added to the home screen. It has no ads, because LevelPlay has no web SDK.

## Files

- `www/engine.js`: the rules, with no browser code
- `www/game.js`: drawing, input, sound and easter eggs
- `www/ads.js`, `www/ads-config.js`: when ads show, and your LevelPlay IDs
- `www/sw.js`: offline play for the web page
- `android/app/src/main/java/com/pizzatechies/blockparty/LevelPlayPlugin.java`: connects the game to the LevelPlay SDK
- `test/`: rule tests, run with `npm test`

Open `www/index.html` in a browser to play. Keyboard: `1` to `3` picks up a shape, arrows move it, Enter places it, Escape puts it back.

## Build the Android app

Needs Node 22 or later, JDK 21 and the Android SDK (Android Studio includes the last two).

```bash
npm install
npm run apk
```

The app lands in `android/app/build/outputs/apk/debug/app-debug.apk`. After changing anything in `www/`, run `npm run sync` or build again.

## Turn on ads

1. In the LevelPlay dashboard, add an Android app with the package name `com.pizzatechies.blockparty`, and create a banner, an interstitial and a rewarded ad unit.
2. Paste the app key and the three ad unit IDs into `www/ads-config.js`.
3. Set `testSuite: true` to check them in LevelPlay's test screen, then set it back to `false`.
4. For each extra ad network you enable, add the adapter lines the dashboard gives you to `android/app/build.gradle`.

| Ad | When it shows |
| --- | --- |
| Banner | Under the game, which shrinks to make room, so it never covers anything |
| Full screen | On "Play again" after every second game, at least two minutes apart |
| Reward | Only if the player taps "Watch an ad to keep playing": clears three rows, once per game |

Offline, or with no IDs set, no ads show and the game plays as normal. Add `?ads=preview` to the web address to see placeholders.

Before publishing:

- Put a privacy policy online and set `privacyUrl`. Google Play requires one, plus the Data safety form with advertising ID declared.
- The app asks once whether ads may be personalised, and sends the answer to LevelPlay. For Google ads in the EEA, UK and Switzerland you also need a Google-certified consent tool.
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
</details>

Fonts: Titan One and Figtree, under the SIL Open Font License (`www/fonts/`).
