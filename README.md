# Block Party

A block puzzle in the style of Block Blast. Drag three shapes at a time onto an 8×8 board, and fill rows or columns to clear them. Clear again within three moves to keep a streak. The game ends when none of your shapes fit.

Open `index.html` in a browser. There is nothing to build or install.

- `engine.js`: the rules, with no browser code
- `game.js`: drawing, input, sound and easter eggs
- `test/`: rule tests, run with `node --test`

Keyboard: `1` to `3` picks up a shape, arrows move it, Enter places it, Escape puts it back.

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
