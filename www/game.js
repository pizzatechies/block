{
const E = Engine, { SIZE, SHAPES, at } = E;
const $ = id => document.getElementById(id);
const board = $('board'), tray = $('tray'), fx = $('fx');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Saves keep the prefix of the game's first name, Block Party, so nobody loses theirs.
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('blockparty-' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('blockparty-' + k, JSON.stringify(v)); } catch {} },
  drop(k) { try { localStorage.removeItem('blockparty-' + k); } catch {} },
};

/* ---------- Characters: one face per colour ---------- */
const MOUTHS = [
  'M13 25q7 7 14 0',          // sunny
  'M15 27h10',                // deadpan
  'M14 25q4 5 12 0',          // smirk
  'M16 26q2 3 4 0q2 3 4 0',   // kitten
  'M14 28q6 -5 12 0',         // grumpy
  'M18 27a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', // whistling
];
const face = k => `<svg viewBox="0 0 40 40" fill="none" stroke="#2f0b26" stroke-width="2.4" stroke-linecap="round">
<g class="eye" stroke="none"><circle cx="13" cy="16" r="5" fill="#fff"/><circle cx="27" cy="16" r="5" fill="#fff"/>
<g class="pu" fill="#2f0b26"><circle cx="13" cy="16" r="2.6"/><circle cx="27" cy="16" r="2.6"/></g></g>
<path class="shut" d="M9 17q4 3 8 0M23 17q4 3 8 0M18 27h4"/>
<path class="calm" d="${MOUTHS[k]}"/><path class="open" d="M13 24h14q-1 9-7 9t-7-9z" fill="#2f0b26"/></svg>`;
// Toppings, 1 to 4. A block that carries one shows it in place of its face.
const TOPS = ['',
  '<circle cx="20" cy="20" r="12" fill="#d8322c"/><circle cx="16" cy="16" r="2.4" fill="#f4766a"/><circle cx="24" cy="18" r="1.8" fill="#a81f1f"/><circle cx="18" cy="25" r="2" fill="#a81f1f"/><circle cx="25" cy="25" r="1.6" fill="#f4766a"/>',
  '<circle cx="20" cy="20" r="8.5" fill="none" stroke="#38344d" stroke-width="7"/><path d="M12 15q3-5 8-5" fill="none" stroke="#8d88ad" stroke-width="2" stroke-linecap="round"/>',
  '<path d="M7 20q1-12 13-12t13 12q0 4-4 3h-4v7q0 3-5 3t-5-3v-7h-4q-4 1-4-3z" fill="#d9a873" stroke="#8a5a34" stroke-width="2.4" stroke-linejoin="round"/><path d="M14 17q6-4 12 0" fill="none" stroke="#8a5a34" stroke-width="2" stroke-linecap="round"/>',
  '<path d="M20 34Q5 23 20 6q15 17 0 28z" fill="#2bb566" stroke="#147a40" stroke-width="2.2" stroke-linejoin="round"/><path d="M20 33V14M20 26l-5-4M20 21l5-4" stroke="#147a40" stroke-width="1.8" stroke-linecap="round" fill="none"/>'];
const TOP_NAMES = ['', 'pepperoni', 'olive', 'mushroom', 'basil'];
const topping = k => `<svg class="top" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.5" fill="#fff5e4"/>${TOPS[k]}</svg>`;
const block = (k, cls = '', top = 0) => `<span class="b k${k} ${cls}">${top ? topping(top) : face(k)}</span>`;
const pieceEl = p => {
  const s = SHAPES[p.shape];
  return `<div class="piece" style="--w:${s.w};--h:${s.h}">` +
    s.cells.map(([y, x], i) => `<i style="--x:${x};--y:${y}">${block(p.color, '', p.top?.[0] === i ? p.top[1] : 0)}</i>`).join('') + '</div>';
};

/* ---------- Sound ---------- */
let audio, soundOn = store.get('sound') !== false;
function tone(freq, when = 0, len = .16, type = 'triangle', vol = .16) {
  if (!soundOn) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + when, o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01);
    g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
  } catch {}
}
const NOTES = [262, 294, 330, 392, 440, 523]; // each colour sings its own note
const tune = (list, gap = .13, type) => list.forEach((f, i) => tone(f, i * gap, gap * 1.8, type));

/* ---------- Haptics: each kind of moment has its own feel ---------- */
// iPhone: Apple's haptics. Android app: Android's own effects (0 click, 2 tick, 5 heavy click) or a pattern.
// Phone browsers: the pattern, which is milliseconds on, off, on...
const native = window.Capacitor?.Plugins, phone = window.Capacitor?.getPlatform?.();
const taptic = phone === 'ios' && native?.Haptics, droid = phone === 'android' && native?.Shell?.buzz && native.Shell;
const canBuzz = Boolean(taptic || droid || (!native && navigator.vibrate && matchMedia('(pointer: coarse)').matches));
const FEEL = {
  lift: [() => { taptic.selectionStart(); return taptic.impact({ style: 'LIGHT' }); }, [14], 0],
  tick: [() => taptic.selectionChanged(), [9], 2],
  place: [() => taptic.impact({ style: 'MEDIUM' }), [22], 5],
  clear: [() => taptic.impact({ style: 'HEAVY' }), [28, 45, 34]],
  big: [() => taptic.notification({ type: 'SUCCESS' }), [32, 40, 32, 40, 70]],
  no: [() => taptic.notification({ type: 'WARNING' }), [16, 60, 16]],
  over: [() => taptic.notification({ type: 'ERROR' }), [70, 60, 140]],
  win: [() => taptic.notification({ type: 'SUCCESS' }), [30, 50, 30, 50, 30, 50, 110]],
};
let buzzOn = store.get('buzz') !== false;
function buzz(kind) {
  if (!canBuzz || !buzzOn) return;
  const [apple, pattern, effect = -1] = FEEL[kind];
  try {
    if (taptic) apple()?.catch?.(() => {});
    else if (droid) droid.buzz({ pattern, effect })?.catch?.(() => {});
    else navigator.vibrate(pattern);
  } catch {}
}

/* ---------- State and drawing ---------- */
// The classic game and the level in progress are saved separately. `state` is the one being played.
const saved = key => { const s = store.get(key); return E.validState(s) && Boolean(s.level) === (key === 'level') ? s : null; };
const save = () => store.set(state.level ? 'level' : 'game', state);
let state = saved('game') || E.newGame();
let best = Number(store.get('best')) || 0;
let done = Math.max(0, Math.min(E.LEVELS, Math.floor(Number(store.get('done'))) || 0)); // levels finished
let view = 'home';
const idle = () => view !== 'play' || state.over || state.won;

board.innerHTML = Array.from({ length: SIZE * SIZE }, (_, i) =>
  `<div class="cell" style="left:calc(${i % SIZE}*var(--u));top:calc(${Math.floor(i / SIZE)}*var(--u))"></div>`).join('');
const cells = [...board.children];
tray.innerHTML = '<button class="slot"></button>'.repeat(3);
const slots = [...tray.children];
const shown = Array(SIZE * SIZE).fill('');

// preview: { piece, r, c } or null. Lines about to clear take the piece's colour and cheer.
function drawBoard(preview) {
  const res = preview && E.place(state.board, preview.piece, preview.r, preview.c);
  const doomed = new Set(res ? res.cleared : []);
  const ghost = new Set(preview ? SHAPES[preview.piece.shape].cells.map(([y, x]) => at(preview.r + y, preview.c + x)) : []);
  cells.forEach((el, i) => {
    const v = state.board[i], glad = doomed.has(i);
    const want = v < 0 ? '' : block(glad ? preview.piece.color : v, state.over || napping ? 'sleep' : glad || state.won ? 'cheer' : '', state.tops?.[i]);
    if (want !== shown[i]) el.innerHTML = shown[i] = want;
    el.className = ghost.has(i) ? `cell ghost k${preview.piece.color}` : 'cell';
  });
}
function drawTray() {
  slots.forEach((el, i) => {
    const p = state.pieces[i];
    el.innerHTML = p ? pieceEl(p) : '';
    el.disabled = !p || state.over || state.won;
    el.className = 'slot' + (p && !E.spots(state.board, p.shape).length ? ' stuck' : '');
    el.setAttribute('aria-label', p ? `Shape ${i + 1}, ${SHAPES[p.shape].cells.length} blocks` : 'Empty');
  });
}
function drawAll() {
  drawBoard(); drawTray();
  $('score').textContent = state.score.toLocaleString();
  $('best').textContent = best.toLocaleString();
  const n = state.level;
  $('title').textContent = n ? `Level ${n}` : 'Blockaroni';
  $('nums').hidden = Boolean(n); $('goals').hidden = !n;
  $('menu').textContent = n ? 'Map' : 'Home';
  unsure();
  if (n) $('goals').innerHTML = progress(n, state.left);
  $('hint').innerHTML = hint();
  $('over').hidden = !state.over && !state.won;
  if (state.over || state.won) $('streak').hidden = true;
  drawRevive();
  if (state.won) {
    $('verdict').textContent = n % E.SLICES ? `Level ${n} done!` : `${PIZZA_NAMES[n / E.SLICES - 1]} finished!`;
    $('final').textContent = `Slice ${(n - 1) % E.SLICES + 1} of ${E.SLICES} is yours.`;
  } else if (n) {
    $('verdict').textContent = 'Out of room';
    $('final').textContent = `None of your shapes fit. Still to go: ${leftText(n, state.left)}.`;
  } else {
    $('verdict').textContent = 'Party’s over';
    $('final').textContent = state.score && state.score >= best
      ? `${state.score.toLocaleString()} points. That’s your best!`
      : `None of your shapes fit. You scored ${state.score.toLocaleString()}.`;
  }
  $('again').textContent = state.won ? 'Take your slice' : n ? 'Try again' : 'Play again';
}
const drawRevive = () => { $('revive').hidden = !state.over || state.revived || !Ads.canReward(); };

/* What a level asks for, in pictures (header and map) and in words. */
function progress(n, left) {
  const { kind, need } = E.level(n);
  if (kind === 'points') return `<p><b>${(need[0] - left[0]).toLocaleString()}</b> of ${need[0]} points</p>`;
  if (kind === 'lines') return `<p><b>${need[0] - left[0]}</b> of ${need[0]} lines</p>`;
  return need.map((v, i) => v ? `<span data-top="${i + 1}" role="img" aria-label="${left[i]} ${TOP_NAMES[i + 1]} to go">${topping(i + 1)}<b>${left[i] || '✓'}</b></span>` : '').join('');
}
function leftText(n, left) {
  const { kind } = E.level(n), some = (v, word) => `${v} ${word}${v === 1 ? '' : 's'}`;
  if (kind === 'points') return some(left[0], 'point');
  if (kind === 'lines') return some(left[0], 'line');
  return left.flatMap((v, i) => !v ? [] : [i === 0 || i === 3 ? `${v} ${TOP_NAMES[i + 1]}` : some(v, TOP_NAMES[i + 1])]).join(', ');
}
const KEYS = '<span> Keys: 1 to 3, arrows, Enter.</span>';
const hint = () => ({
  toppings: 'Clear a row or column with a topping in it to collect it.',
  lines: 'Fill whole rows and columns to clear them.',
  points: 'Clearing several lines at once, or in a streak, scores more.',
}[state.level && E.level(state.level).kind] || 'Drag shapes onto the board. Fill a row or column to clear it.') + KEYS;
function lookAt(x, y) {
  const b = board.getBoundingClientRect(), u = b.width / SIZE;
  cells.forEach((el, i) => {
    if (state.board[i] < 0) return;
    const dx = x - b.left - (i % SIZE + .5) * u, dy = y - b.top - (Math.floor(i / SIZE) + .4) * u;
    const d = Math.hypot(dx, dy) || 1, m = Math.min(2.2, d / 20);
    el.style.setProperty('--px', (dx / d * m).toFixed(1) + 'px');
    el.style.setProperty('--py', (dy / d * m).toFixed(1) + 'px');
  });
}

/* ---------- Effects ---------- */
function sprite(html, frames, opts) {
  const el = document.createElement('div');
  el.innerHTML = html; fx.append(el);
  const a = el.animate(frames, { fill: 'both', ...opts });
  a.onfinish = () => el.remove();
}
const centre = i => {
  const b = cells[i].getBoundingClientRect();
  return [b.left, b.top, b.width];
};
function popCells(list, color, r, c) {
  if (calm.matches) return;
  for (const i of list) {
    const [x, y] = centre(i), far = Math.hypot(Math.floor(i / SIZE) - r, i % SIZE - c);
    const dx = (Math.random() - .5) * 160, up = 40 + Math.random() * 90;
    sprite(block(color, 'cheer'), [
      { transform: `translate(${x}px,${y}px)` },
      { transform: `translate(${x + dx * .5}px,${y - up}px) rotate(${dx}deg)`, opacity: 1, offset: .45, easing: 'ease-in' },
      { transform: `translate(${x + dx}px,${y + 180}px) rotate(${dx * 3}deg) scale(.3)`, opacity: 0 },
    ], { duration: 750, delay: far * 25, easing: 'ease-out' });
  }
}
// Collected toppings fly to their counter in the header.
function flyTops(list) {
  if (calm.matches) return;
  list.forEach(([i, k], n) => {
    const [x, y, u] = centre(i), to = $('goals').querySelector(`[data-top="${k}"]`)?.getBoundingClientRect();
    if (to) sprite(topping(k), [
      { transform: `translate(${x}px,${y}px) scale(${u / 26})` },
      { transform: `translate(${x}px,${y - 26}px) scale(${u / 18})`, offset: .3, easing: 'ease-in' },
      { transform: `translate(${to.left}px,${to.top}px) scale(1)` },
    ], { duration: 750, delay: n * 70 });
  });
}
let streakTimer, toastTimer;
function shout(text) {
  $('streak').innerText = text; $('streak').hidden = false;
  if (!calm.matches) $('streak').animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 260);
  clearTimeout(streakTimer); streakTimer = setTimeout(() => $('streak').hidden = true, 1000);
}
function toast(text) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200);
}
function say(i, text) {
  const [x, y] = centre(i), left = Math.max(8, Math.min(x - 10, innerWidth - 190));
  sprite(`<div class="say">${text}</div>`, [
    { transform: `translate(${left}px,${y - 30}px)`, opacity: 0 }, { transform: `translate(${left}px,${y - 42}px)`, opacity: 1, offset: .15 },
    { transform: `translate(${left}px,${y - 42}px)`, opacity: 1, offset: .8 }, { transform: `translate(${left}px,${y - 48}px)`, opacity: 0 },
  ], { duration: 1500 });
}

/* ---------- Easter eggs. Flag N on the bunting gets a star when guest N is found. ---------- */
const GUESTS = [
  ['conga', 'The conga line', 'Five of a kind, side by side, love to leave together.'],
  ['pizza', 'The pizza delivery', 'Cut one across and one down in a single move.'],
  ['choir', 'The bunting choir', 'Everyone has a note. The flags are the sheet music.'],
  ['nap', 'The nappers', 'Even party blocks get tired of waiting.'],
  ['hats', 'The hat dealer', 'Knock five times on the name over the door, or type what this is.'],
  ['blush', 'The shy one', 'Some guests can only be poked so many times.'],
];
// These three only come while the Christmas theme is on.
const LATE = [
  ['santa', 'The man with the sack', 'He waits until every block is fast asleep, and then a little longer.'],
  ['snowman', 'The snowman', 'Roll one snow-white block on top of another until there are three.'],
  ['gift', 'The present', 'It’s on the doorstep. Everyone shakes it first.'],
];
let found = store.get('guests');
found = Array.isArray(found) ? [...GUESTS, ...LATE].map(g => g[0]).filter(id => found.includes(id)) : [];

function discover(id) {
  if (found.includes(id)) return;
  const set = LATE.some(g => g[0] === id) ? LATE : GUESTS, name = set.find(g => g[0] === id)[1];
  found.push(id); store.set('guests', found); drawBunting(); buzz('win');
  const n = set.filter(g => found.includes(g[0])).length;
  toast(n < set.length ? `${name} turned up! ${set === LATE ? 'Christmas' : 'Secret'} guest ${n} of ${set.length}`
    : set === LATE ? `${name}! That’s all three. Merry Christmas!` : `${name}! That’s everyone. Now it’s a party.`);
  if (n === set.length) setTimeout(() => disco(8000), 600);
}
function drawBunting() {
  const w = innerWidth, n = Math.max(1, Math.round(w / 420)) * 6, step = w / n;
  let flags = '';
  for (let i = 0; i < n; i++) {
    const x = i * step, sag = v => 8 + 16 * Math.sin(Math.PI * ((v / w * n / 6) % 1)), m = x + step / 2, y = sag(m), h = Math.min(step * .36, 25);
    flags += skin === 'christmas' // a string of lights in place of the flags
      ? `<g class="k${i % 6}"><rect x="${m - 5}" y="${y - 4}" width="10" height="9" rx="2" fill="#0a2e22"/><path class="bulb ${i % 2 ? 'odd' : ''}" d="M${m - 5} ${y + 5}h10q9 10 3 20-4 6-8 6t-8-6q-6-10 3-20z" fill="var(--k)"/>`
      : `<g class="k${i % 6}"><path d="M${m - h} ${y - 2}h${2 * h}L${m} ${y + 34}z" fill="var(--k)"/>`;
    flags +=
      (found.includes(GUESTS[i % 6][0]) ? `<path transform="translate(${m} ${y + (skin === 'christmas' ? 17 : 10)})" d="M0-8 2.4-2.6 8-2.2 3.7 1.5 5 7 0 4-5 7-3.7 1.5-8-2.2-2.4-2.6z" fill="#2f0b26"/>` : '') + '</g>';
  }
  let rope = '';
  for (let i = 0; i < n / 6; i++) { const a = i * 6 * step; rope += `M${a} 6Q${a + 3 * step} 38 ${a + 6 * step} 6`; }
  $('bunting').innerHTML = `<svg viewBox="0 0 ${w} 58" aria-hidden="true">${flags}<path d="${rope}" fill="none" stroke="var(--ink)" stroke-width="3"/></svg>`;
}
function conga(color) {
  discover('conga');
  tune([392, 392, 440, 392, 330, 523], .17, 'square');
  if (calm.matches) return;
  const u = cells[0].offsetWidth, y = innerHeight - u * 1.3, hops = 12, span = innerWidth + u * 9;
  for (let i = 0; i < 8; i++) sprite(block(color, 'cheer'),
    Array.from({ length: hops * 2 + 1 }, (_, k) => ({
      transform: `translate(${-u * (i * 1.05 + 1) + span * k / hops / 2}px,${y - (k % 2 ? u * .6 : 0)}px) rotate(${k % 4 < 2 ? -9 : 9}deg)`,
    })), { duration: 3400 });
}
const PIZZA = `<svg width="190" height="190" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#d98232"/><circle cx="50" cy="50" r="41" fill="#ffd34d"/>
<g fill="#d8322c"><circle cx="31" cy="27" r="7"/><circle cx="70" cy="28" r="7"/><circle cx="20" cy="54" r="6"/><circle cx="80" cy="56" r="7"/><circle cx="50" cy="80" r="7"/></g>
<path d="M50 2v96M2 50h96" stroke="#b9651f" stroke-width="1.5"/><g fill="#fff"><circle cx="40" cy="45" r="8"/><circle cx="60" cy="45" r="8"/></g>
<g fill="#2f0b26"><circle cx="42" cy="46" r="4"/><circle cx="62" cy="46" r="4"/><path d="M38 58h24q-2 13-12 13T38 58z"/></g></svg>`;
function pizza() {
  discover('pizza');
  tune([523, 659, 784, 659, 1047], .1);
  if (calm.matches) return;
  const b = board.getBoundingClientRect(), x = b.left + b.width / 2 - 95, y = b.top + b.height / 2 - 95;
  sprite(PIZZA, [
    { transform: `translate(-200px,${y + 120}px) rotate(-540deg)`, easing: 'ease-out' },
    { transform: `translate(${x}px,${y}px) rotate(0deg) scale(1.15)`, offset: .35 },
    { transform: `translate(${x}px,${y}px) rotate(12deg)`, offset: .68, easing: 'ease-in' },
    { transform: `translate(${innerWidth + 40}px,${y - 200}px) rotate(720deg)` },
  ], { duration: 2400 });
}
function choir() {
  discover('choir');
  // [note, beats]. At Christmas they know a different one.
  const song = skin === 'christmas' ? [[2, 1], [2, 1], [2, 2], [2, 1], [2, 1], [2, 2], [2, 1], [3, 1], [0, 1.5], [1, .5], [2, 3]]
    : [0, 2, 3, 5, 4, 3, 2, 0, 1, 3, 5].map(k => [k, 1]);
  let at = 0;
  for (const [k, beats] of song) {
    tone(NOTES[k], at * .24, .4); tone(NOTES[k] * 1.5, at * .24, .4, 'sine', .08);
    setTimeout(() => cells.forEach((el, i) => el.firstChild?.classList.toggle('cheer', state.board[i] === k)), at * 240);
    at += beats;
  }
  setTimeout(() => cells.forEach(el => el.firstChild?.classList.remove('cheer')), at * 240 + 200);
}
let discoTimer;
function disco(ms) {
  document.body.classList.add('disco');
  clearTimeout(discoTimer); discoTimer = setTimeout(() => document.body.classList.remove('disco'), ms);
}
function hats() {
  const on = document.body.classList.toggle('hats');
  store.set('hats', on);
  tune(on ? [392, 523, 659, 784] : [784, 523, 392], .09);
  if (on) { discover('hats'); disco(5000); }
}
const SANTA = `<svg width="330" height="110" viewBox="0 0 330 110" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="M118 62H242" stroke="#ffc83d" stroke-width="2.5"/>${[0, 60].map(x => `<g transform="translate(${214 + x} 40)">
<path d="M9 2Q4-8-2-10M7-3-1-2M29 2q5-10 11-12M31-3l8 1" stroke="#7a4a22" stroke-width="3"/><rect width="38" height="38" rx="9" fill="#b9793f"/>
<circle cx="13" cy="14" r="4.5" fill="#fff"/><circle cx="26" cy="14" r="4.5" fill="#fff"/><circle cx="14.5" cy="14" r="2.3" fill="#2f0b26"/><circle cx="27.5" cy="14" r="2.3" fill="#2f0b26"/>
<circle cx="20" cy="24" r="5" fill="${x ? '#f0404a' : '#5b3216'}"/><path d="M9 38v9M29 38v9" stroke="#7a4a22" stroke-width="5"/></g>`).join('')}
<circle cx="32" cy="38" r="24" fill="#8a5a2b"/><path d="M26 14q6-8 12 0" stroke="#ffc83d" stroke-width="5"/>
<rect x="58" y="24" width="44" height="44" rx="10" fill="#f3d3b3"/><path d="M58 48h44v10q0 14-22 14T58 58z" fill="#fff"/><path d="M56 26Q58 2 88 0q14 2 16 16-8-5-12-3 8 6 10 13z" fill="#f0404a"/><rect x="54" y="21" width="52" height="9" rx="4.5" fill="#fff"/><circle cx="104" cy="17" r="6" fill="#fff"/>
<circle cx="74" cy="41" r="3" fill="#2f0b26"/><circle cx="90" cy="41" r="3" fill="#2f0b26"/><path d="M76 56q6 6 12 0" stroke="#2f0b26" stroke-width="3"/>
<path d="M4 58h116q0 30-26 32H34Q6 88 4 58z" fill="#e5323b"/><path d="M4 58h116" stroke="#ffc83d" stroke-width="6"/><path d="M8 104h108q14-2 12-14M34 92v11M92 92v11" stroke="#ffc83d" stroke-width="4"/></svg>`;
function santa() {
  if (!napping || skin !== 'christmas') return;
  discover('santa');
  tune([659, 659, 659, 659, 659, 659, 659, 784, 523, 587, 659], .16, 'sine');
  if (calm.matches) return;
  const y = board.getBoundingClientRect().top;
  sprite(SANTA, [
    { transform: `translate(-340px,${y + 190}px) rotate(-8deg)` }, { transform: `translate(${innerWidth * .15}px,${y + 60}px) rotate(-12deg)`, offset: .4 },
    { transform: `translate(${innerWidth * .6}px,${y + 20}px) rotate(3deg)`, offset: .7 }, { transform: `translate(${innerWidth + 40}px,${y - 120}px) rotate(-18deg)` },
  ], { duration: 4600 });
}
const SNOWMAN = `<svg width="150" height="210" viewBox="0 0 100 140" stroke-linecap="round"><g fill="#fff" stroke="#b9cbe6" stroke-width="2"><rect x="16" y="82" width="68" height="54" rx="18"/><rect x="25" y="48" width="50" height="42" rx="14"/><rect x="31" y="18" width="38" height="36" rx="12"/></g>
<path d="M22 62 4 48M4 48l-3 5M78 62l18-14M96 48l3 5" stroke="#7a4a22" stroke-width="3.5" fill="none"/><rect x="27" y="48" width="46" height="9" rx="4.5" fill="#e5323b"/><path d="M62 54l6 18" stroke="#e5323b" stroke-width="8"/>
<g fill="#2f0b26"><circle cx="43" cy="32" r="3"/><circle cx="57" cy="32" r="3"/><circle cx="50" cy="70" r="2.5"/><circle cx="50" cy="80" r="2.5"/><rect x="28" y="16" width="44" height="6" rx="3"/><rect x="35" y="0" width="30" height="18" rx="3"/></g><path d="M50 36l17 4-17 3z" fill="#ff8d1a"/><path d="M43 45q7 4 13 0" stroke="#2f0b26" stroke-width="2.5" fill="none"/></svg>`;
let snowed = 0;
function snowman(i) {
  if (Date.now() - snowed < 60000) return; // once a minute is plenty
  snowed = Date.now(); discover('snowman'); tune([392, 330, 392, 330, 523], .14);
  if (calm.matches) return;
  const [x, y] = centre(i), left = Math.max(4, Math.min(x - 50, innerWidth - 154));
  sprite(SNOWMAN, [
    { transform: `translate(${left}px,${y - 40}px) scale(0)`, opacity: 1 }, { transform: `translate(${left}px,${y - 110}px) scale(1.1)`, offset: .15 },
    { transform: `translate(${left}px,${y - 105}px) rotate(-7deg)`, offset: .4 }, { transform: `translate(${left}px,${y - 105}px) rotate(7deg)`, offset: .75, opacity: 1 },
    { transform: `translate(${left}px,${y - 60}px) scale(1.2,.3)`, opacity: 0 },
  ], { duration: 2800 });
}
let napping = false, napTimer, santaTimer;
function awake() {
  clearTimeout(napTimer); clearTimeout(santaTimer); napTimer = setTimeout(nap, 25000);
  if (napping) { napping = false; if (!state.over) { drawBoard(); tone(660, 0, .1); } }
}
function nap() {
  if (idle() || held || document.querySelector('dialog[open]') || document.hidden) return awake();
  napping = true; drawBoard(); discover('nap');
  santaTimer = setTimeout(santa, 7000);
  const i = state.board.findIndex(v => v >= 0);
  if (i >= 0) say(i, 'Zzz…');
}
let choirAt = 0, poked = -1, pokes = 0, knocks = 0, knockTimer, typed = '';
const GRUMBLES = ['Hey!', 'That tickles', 'Personal space!', 'I’m working here', 'Stop it…', 'I’m going red'];
function poke(i) {
  const k = state.board[i];
  if (k < 0) return;
  tone(NOTES[k], 0, .3);
  if (!calm.matches) cells[i].firstChild.animate([{ transform: 'scale(1.15,.75)' }, { transform: 'scale(.9,1.12)' }, { transform: 'none' }], 240);
  pokes = i === poked ? pokes + 1 : 1; poked = i;
  choirAt = E.choirStep(choirAt, k);
  if (choirAt === E.COLORS) { choirAt = 0; setTimeout(choir, 350); }
  if (pokes > 1) say(i, GRUMBLES[Math.min(pokes - 2, GRUMBLES.length - 1)]);
  if (pokes === 8) { // embarrassed, it changes colour for good
    pokes = 0;
    state = { ...state, board: state.board.map((v, j) => j === i ? (v + 1) % E.COLORS : v) };
    save(); drawBoard(); discover('blush'); tune([523, 494, 466, 440], .08);
  }
}

/* ---------- Playing a move ---------- */
function play(slot, r, c) {
  const piece = state.pieces[slot], m = E.move(state, slot, r, c);
  if (!m) return false;
  const before = state.board, cells = SHAPES[piece.shape].cells.map(([y, x]) => at(r + y, c + x));
  state = m.state; poked = -1;
  save();
  const n = m.result.lines;
  if (!state.level && state.score > best) { best = state.score; store.set('best', best); }
  if (state.won) { done = Math.max(done, state.level); store.set('done', done); }
  buzz(state.won ? 'win' : state.over ? 'over' : n > 1 || (n && state.streak > 2) ? 'big' : n ? 'clear' : 'place');
  if (n) {
    popCells(m.result.cleared, piece.color, r, c);
    const base = 1 + Math.min(state.streak, 8) * .12;
    tune([392, 494, 587, 784].slice(0, 2 + Math.min(n, 2)).map(f => f * base), .07);
    shout((m.swept ? 'Clean sweep!' : state.streak > 1 ? `Streak x${state.streak}` : ['', 'Nice!', 'Double!', 'Triple!'][n] || 'Wild!') + `\n+${m.gained}`);
    flyTops(m.picked);
    if (E.isPizza(m.result)) setTimeout(pizza, 900);
    if (E.isConga(m.result)) setTimeout(conga, E.isPizza(m.result) ? 3300 : 300, piece.color);
  } else tone(190, 0, .1, 'sine', .3);
  if (skin === 'christmas' && E.isSnowman(m.result, before, cells)) snowman(cells[0]);
  if (state.over) tune([392, 330, 262, 196], .2);
  if (state.won) setTimeout(tune, 350, [523, 659, 784, 1047, 784, 1047], .11);
  drawAll();
  if (state.over || state.won) $('again').focus({ preventScroll: true });
  return true;
}
function begin(next) {
  drop(); state = next; poked = -1; choirAt = 0;
  save(); show('play'); tune([330, 440, 523], .08);
}
// New Classic games take turns: one on an empty board, the next with shapes already on it. The turn is kept between visits.
function classic() {
  const empty = store.get('empty') !== false;
  store.set('empty', !empty);
  return E.newGame(Math.random, empty);
}
const restart = () => begin(state.level ? E.newLevel(state.level) : classic());

/* ---------- Holding a piece, by pointer or by keyboard ---------- */
let held = null; // { slot, piece, el, id?, lift, target, keys? }
function lift(slot, extra) {
  if (held || !state.pieces[slot] || idle()) return;
  const piece = state.pieces[slot], wrap = document.createElement('div');
  wrap.innerHTML = pieceEl(piece);
  const el = wrap.firstChild; el.classList.add('float'); document.body.append(el);
  slots[slot].classList.add('held');
  held = { slot, piece, el, target: null, ...extra };
  tone(440, 0, .07); buzz('lift');
}
function drop(commit) {
  if (!held) return;
  const { slot, target, el, inside } = held;
  if (held.keys) $('hint').innerHTML = hint();
  held = null; el.remove(); slots[slot].classList.remove('held');
  if (commit && target && play(slot, ...target)) return;
  if (commit && inside) buzz('no'); // let go over the board, where it doesn't fit
  drawBoard();
}
// Nearest legal position within about one cell of where the piece floats.
function snap(left, top) {
  const b = board.getBoundingClientRect(), u = b.width / SIZE, r = (top - b.top) / u, c = (left - b.left) / u;
  let win = null, min = .95;
  for (let y = Math.floor(r); y <= r + 1; y++) for (let x = Math.floor(c); x <= c + 1; x++) {
    const d = Math.hypot(y - r, x - c);
    if (d < min && E.canPlace(state.board, held.piece.shape, y, x)) { min = d; win = [y, x]; }
  }
  return win;
}
function retarget(t) {
  if (String(t) === String(held.target)) return;
  held.target = t;
  if (t) buzz('tick');
  drawBoard(t && { piece: held.piece, r: t[0], c: t[1] });
}
function drag(e) {
  const s = SHAPES[held.piece.shape], u = board.offsetWidth / SIZE;
  const x = e.clientX - s.w * u / 2, y = e.clientY - (held.touch ? s.h * u + 44 : s.h * u / 2);
  held.el.style.transform = `translate(${x}px,${y}px)`;
  const b = board.getBoundingClientRect();
  held.inside = x + s.w * u / 2 > b.left && x + s.w * u / 2 < b.right && y + s.h * u / 2 > b.top && y + s.h * u / 2 < b.bottom;
  retarget(snap(x, y));
  lookAt(x + s.w * u / 2, y + s.h * u / 2);
}
function moveKeys(dr, dc) {
  const s = SHAPES[held.piece.shape], k = held.keys, b = board.getBoundingClientRect(), u = b.width / SIZE;
  k.r = Math.max(0, Math.min(SIZE - s.h, k.r + dr)); k.c = Math.max(0, Math.min(SIZE - s.w, k.c + dc));
  const ok = E.canPlace(state.board, held.piece.shape, k.r, k.c);
  held.el.style.transform = `translate(${b.left + k.c * u}px,${b.top + k.r * u}px)`;
  held.el.style.opacity = ok ? .9 : .45;
  retarget(ok ? [k.r, k.c] : null);
  $('hint').textContent = `Row ${k.r + 1}, column ${k.c + 1}: ${ok ? 'fits, press Enter' : 'does not fit'}`;
}
function liftKeys(slot) {
  if (held) drop();
  lift(slot, { keys: { r: 3, c: 3 } });
  if (held) moveKeys(0, 0);
}

slots.forEach((el, i) => {
  el.addEventListener('pointerdown', e => {
    if (e.button || (held && !held.keys)) return;
    drop();
    lift(i, { id: e.pointerId, touch: e.pointerType !== 'mouse' });
    if (held) { el.releasePointerCapture?.(e.pointerId); drag(e); }
  });
  el.addEventListener('click', e => { if (e.detail === 0 && !held) liftKeys(i); });
});
addEventListener('pointermove', e => {
  if (held?.id === e.pointerId) drag(e);
  else if (!held && e.pointerType === 'mouse' && !idle()) lookAt(e.clientX, e.clientY);
  awake();
});
addEventListener('pointerup', e => { if (held?.id === e.pointerId) { drag(e); drop(true); } });
addEventListener('pointercancel', e => { if (held?.id === e.pointerId) drop(); });
addEventListener('blur', () => drop());
addEventListener('pointerdown', awake, true);
board.addEventListener('pointerdown', e => {
  if (held || idle() || e.button) return;
  const i = cells.indexOf(e.target.closest('.cell'));
  if (i >= 0) poke(i);
});
addEventListener('keydown', e => {
  awake();
  if (view !== 'play' || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[a-z]$/i.test(e.key)) {
    typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === 'party') { typed = ''; hats(); }
  }
  if (/^[123]$/.test(e.key) && !(held && !held.keys)) return liftKeys(e.key - 1);
  if (!held?.keys) return;
  const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (d) moveKeys(...d);
  else if (e.key === 'Enter' || e.key === ' ') { if (held.target) drop(true); }
  else if (e.key === 'Escape') drop();
  else return;
  e.preventDefault();
});
// Space activates a focused button on keyup, which would lift the piece again.
addEventListener('keyup', e => { if (e.key === ' ' && e.target.classList?.contains('slot') && held?.keys) e.preventDefault(); });

/* ---------- Buttons ---------- */
$('title').onclick = () => {
  clearTimeout(knockTimer); knockTimer = setTimeout(() => knocks = 0, 1500);
  tone(180, 0, .08, 'square');
  if (++knocks === 5) { knocks = 0; hats(); }
};
let sure;
const unsure = () => { clearTimeout(sure); sure = null; $('new').textContent = state.level ? 'Restart' : 'New game'; };
$('new').onclick = () => {
  if (state.over || state.won || !state.score || sure) { unsure(); return restart(); }
  $('new').textContent = 'Start over?'; sure = setTimeout(unsure, 2500);
};
let waiting = false; // an ad is on its way or on screen
$('again').onclick = async () => {
  if (waiting) return;
  waiting = true; await Ads.between(); waiting = false;
  if (state.won) { picked = state.level; fresh = true; show('map'); } else restart();
};
$('revive').onclick = async () => {
  if (waiting) return;
  waiting = true; const earned = await Ads.reward(); waiting = false;
  const next = earned && E.revive(state);
  if (!next) { $('final').textContent = 'That ad didn’t finish, so no second chance this time.'; return drawRevive(); }
  const old = state.board;
  state = next; save(); drawAll(); buzz('big');
  old.forEach((v, i) => { if (v >= 0 && state.board[i] < 0) popCells([i], v, 7, 3); });
  shout('Second chance!'); tune([330, 392, 523, 659], .09);
};
$('bunting').onclick = () => {
  const rows = (set, first) => set.map(([id, name, riddle], i) => {
    const got = found.includes(id);
    return `<li class="${got ? 'found' : ''}">${block((first + i) % E.COLORS, got ? 'cheer' : 'sleep')}<div><strong>${got ? name : 'Still hiding'}</strong>${riddle}</div></li>`;
  }).join('');
  $('list').innerHTML = rows(GUESTS, 0); $('latelist').innerHTML = rows(LATE, 3);
  $('late').hidden = skin !== 'christmas' && !LATE.some(g => found.includes(g[0]));
  $('guests').showModal();
};
addEventListener('resize', drawBunting);

/* ---------- Themes ---------- */
// [id, name, page colour, whether text on it is light]
const SKINS = [['party', 'Party', '#ff6a55', false], ['christmas', 'Christmas', '#0e6b47', true], ['seaside', 'Seaside', '#25bdb4', false],
  ['midnight', 'Midnight', '#1f1950', true], ['gold', 'Black and gold', '#17130f', true]];
// Christmas starts by itself on 1 December and ends on 6 January. A theme picked during that time is kept.
const season = (d = new Date()) => d.getMonth() === 11 ? `${d.getFullYear()}` : d.getMonth() === 0 && d.getDate() <= 6 ? `${d.getFullYear() - 1}` : '';
let skin = 'party', gold = store.get('gold') === true;
{
  const p = store.get('skin'), now = season(), ok = SKINS.some(x => x[0] === p?.id) && (p.id !== 'gold' || gold);
  skin = ok && p.season === now ? p.id : now ? 'christmas' : ok && p.id !== 'christmas' ? p.id : 'party';
}
// The phone apps show a strip of their own behind the clock and the home bar, and browsers tint theirs.
let opening = true; // the splash screen is up, and it is plum whatever the theme
function paintPhone() {
  const [, , color, light] = opening ? ['', '', '#3b1031', true] : SKINS.find(x => x[0] === skin);
  document.querySelector('meta[name=theme-color]').content = color;
  if (phone === 'ios') native?.SystemBars?.setStyle?.({ style: light ? 'DARK' : 'LIGHT' })?.catch?.(() => {});
  native?.Shell?.paint?.({ color, light })?.catch?.(() => {});
}
function wear(id) {
  skin = id;
  const root = document.documentElement;
  if (id === 'party') delete root.dataset.skin; else root.dataset.skin = id;
  paintPhone();
  $('hero').src = id === 'christmas' ? 'icons/hero-christmas.svg' : 'icons/hero.svg';
  $('gift').hidden = id !== 'christmas';
  $('snow').innerHTML = id !== 'christmas' || calm.matches ? '' : Array.from({ length: 34 }, (_, i) => {
    const size = 3 + i % 4 * 2, t = 7 + Math.random() * 9;
    return `<i style="left:${(Math.random() * 104 - 2).toFixed(1)}%;width:${size}px;height:${size}px;opacity:${.35 + i % 4 * .15};--drift:${Math.round(Math.random() * 80 - 40)}px;animation-duration:${t.toFixed(1)}s;animation-delay:-${(Math.random() * t).toFixed(1)}s"></i>`;
  }).join('');
  drawSkins(); drawBunting();
}
function drawSkins() {
  $('skins').innerHTML = SKINS.map(([id, name, colour]) => {
    const locked = id === 'gold' && !gold;
    return `<button data-skin-id="${id}" aria-pressed="${id === skin}" aria-label="${locked ? 'A locked theme' : name}"><i style="background:${locked ? '#17130f' : id === 'christmas' ? 'linear-gradient(135deg,#e5323b 50%,#0e6b47 50%)' : id === 'gold' ? 'linear-gradient(135deg,#f4c35a 50%,#17130f 50%)' : colour}">${locked ? '?' : ''}</i></button>`;
  }).join('');
}
$('skins').onclick = e => {
  const id = e.target.closest('button')?.dataset.skinId;
  if (!id) return;
  if (id === 'gold' && !gold) { buzz('no'); return toast('Locked. The people who made this game keep the key.'); }
  store.set('skin', { id, season: season() });
  wear(id); $('skins').querySelector(`[data-skin-id=${id}]`).focus({ preventScroll: true });
  tone(NOTES[SKINS.findIndex(x => x[0] === id)], 0, .3); buzz('tick');
  if (!calm.matches) $('hero').animate([{ transform: 'scale(.9) rotate(-5deg)' }, { transform: 'scale(1.06) rotate(4deg)' }, { transform: 'none' }], 320);
};
// The makers' key: five knocks on their name.
let rings = 0, ringTimer;
$('by').onclick = () => {
  clearTimeout(ringTimer); ringTimer = setTimeout(() => rings = 0, 1500);
  tone(262 + rings * 60, 0, .12); buzz('tick');
  if (++rings < 5) return;
  rings = 0;
  const first = !gold;
  gold = true; store.set('gold', true); store.set('skin', { id: 'gold', season: season() }); wear('gold');
  tune([392, 523, 659, 784, 1047], .1); buzz('win');
  toast(first ? 'Black and gold unlocked, with love from Pizza Technologies' : 'Back in black and gold');
  if (!calm.matches) $('by').firstChild.animate([{ transform: 'none' }, { transform: 'rotate(720deg) scale(1.1)' }, { transform: 'rotate(720deg)' }], { duration: 1100, easing: 'ease-out' });
};
$('gift').innerHTML = `<svg viewBox="0 0 80 84"><rect x="8" y="34" width="64" height="48" rx="8" fill="#e5323b"/><rect x="3" y="24" width="74" height="18" rx="6" fill="#f25a61"/><path d="M34 24h12v58H34z" fill="#ffc83d"/><path d="M40 24Q18 22 18 11 20 1 30 6q8 5 10 18 2-13 10-18 10-5 12 5 0 11-22 13z" fill="#ffc83d" stroke="#c98b10" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
let shakes = 0;
$('gift').onclick = () => {
  const g = $('gift');
  if (++shakes < 3) {
    tone(200 + shakes * 80, 0, .1, 'square'); buzz('lift');
    if (!calm.matches) g.animate([-9, 9, -7, 7, 0].map(a => ({ transform: `rotate(${a}deg)` })), 320);
    return;
  }
  shakes = 0;
  tune([523, 659, 784, 1047], .1); buzz('big');
  const b = g.getBoundingClientRect(), d = new Date();
  const wish = d.getMonth() === 11 && (d.getDate() === 24 || d.getDate() === 25) ? 'Merry Christmas' : 'Happy holidays';
  if (found.includes('gift')) toast(`${wish} from Pizza Technologies!`); else { discover('gift'); setTimeout(toast, 3400, `${wish} from Pizza Technologies!`); }
  if (!calm.matches) for (let i = 0; i < 18; i++) {
    const dx = (Math.random() - .5) * 320, up = 130 + Math.random() * 200;
    sprite(i % 3 ? `<div style="width:26px;height:26px;--u:26px">${block(i % E.COLORS, 'cheer')}</div>` : topping(1 + i % 4), [
      { transform: `translate(${b.left + b.width / 2 - 13}px,${b.top}px) scale(.3)`, easing: 'ease-out' },
      { transform: `translate(${b.left + dx * .7}px,${b.top - up}px) rotate(${dx}deg)`, offset: .45, easing: 'ease-in' },
      { transform: `translate(${b.left + dx}px,${innerHeight + 40}px) rotate(${dx * 3}deg)` },
    ], { duration: 1700, delay: i * 18 });
  }
};

/* ---------- Home and the adventure map ---------- */
const PIZZA_NAMES = ['Margherita', 'Pepperoni', 'Funghi', 'Olive Grove', 'The Garden', 'The Works'];
let picked = Math.min(done + 1, E.LEVELS), fresh = false; // the chosen level, and whether its slice was just won
const pizzaOf = n => Math.floor((n - 1) / E.SLICES);

function drawHome() {
  const next = Math.min(done + 1, E.LEVELS), game = saved('game');
  $('adventure').lastChild.textContent = done === E.LEVELS ? 'Every slice is yours' : `Level ${next} · ${PIZZA_NAMES[pizzaOf(next)]}`;
  $('classic').lastChild.textContent = game?.score && !game.over ? `Keep going · ${game.score.toLocaleString()} points` : best ? `Endless · Best ${best.toLocaleString()}` : 'Endless. It just goes.';
  $('sound').textContent = soundOn ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', soundOn);
  $('buzz').hidden = !canBuzz;
  $('buzz').textContent = buzzOn ? 'Vibration on' : 'Vibration off'; $('buzz').setAttribute('aria-pressed', buzzOn);
}
const ray = (a, d) => { const t = (a - 90) * Math.PI / 180; return `${(Math.cos(t) * d).toFixed(1)} ${(Math.sin(t) * d).toFixed(1)}`; };
const wedge = d => `M0 0L${ray(0, d)}A${d} ${d} 0 0 1 ${ray(45, d)}z`;
function drawMap() {
  const p = pizzaOf(picked), next = done + 1, first = p * E.SLICES + 1, open = picked <= next;
  $('which').textContent = `Pizza ${p + 1} of ${PIZZA_NAMES.length}`;
  $('pizza').textContent = PIZZA_NAMES[p];
  $('pie').innerHTML = '<circle r="110" fill="var(--tray)"/>' + Array.from({ length: E.SLICES }, (_, i) => {
    const n = first + i, got = n <= done, now = n === next, kinds = E.PIZZAS[p], [tx, ty] = ray(22.5, 62).split(' ');
    const put = (a, d, k) => { const [x, y] = ray(a, d).split(' '); return `<g transform="translate(${x} ${y}) scale(.56) translate(-20 -20)">${TOPS[k]}</g>`; };
    const art = got
      ? `<path class="base" d="${wedge(101)}" fill="#c9702a"/><path d="${wedge(90)}" fill="#e2452f"/><path d="${wedge(85)}" fill="#ffc71f"/>${put(12, 67, kinds[i % kinds.length])}${put(33, 60, kinds[(i + 1) % kinds.length])}${put(22, 36, kinds[(i + 2) % kinds.length])}`
      : `<path class="base" d="${wedge(101)}" fill="${now ? 'var(--k0)' : 'var(--hole)'}"/><text transform="translate(${tx} ${ty}) rotate(${-i * 45})" fill="${now ? '#2f0b26' : 'var(--paper)'}" opacity="${now ? 1 : .45}">${n}</text>`;
    return `<g class="slice ${now ? 'now' : ''}" data-n="${n}" role="button" ${n <= next ? 'tabindex="0"' : 'aria-disabled="true"'} ${n === picked ? 'aria-current="true"' : ''}
      aria-label="Level ${n}, ${got ? 'done' : now ? 'ready to play' : 'locked'}" transform="rotate(${i * 45}) translate(${ray(22.5, n === picked && open ? 8 : 3)})"><g>${art}<path class="pick" d="${wedge(101)}"/></g></g>`;
  }).join('');
  const slice = $('pie').querySelector('[aria-current]');
  if (slice) $('pie').append(slice); // draw the chosen one last, over its neighbours
  $('goal').innerHTML = !open ? `Finish the ${PIZZA_NAMES[pizzaOf(next)]} first.` : E.level(picked).kind === 'toppings' ? `Collect ${goalList(picked)}`
    : E.level(picked).kind === 'lines' ? `Clear <b>${E.level(picked).need[0]}</b> lines` : `Score <b>${E.level(picked).need[0]}</b> points`;
  const going = saved('level');
  $('start').disabled = !open;
  $('start').textContent = !open ? 'Locked' : going?.level === picked && !going.over && !going.won && going.score ? `Keep playing level ${picked}` : picked <= done ? `Play level ${picked} again` : `Play level ${picked}`;
  $('prev').disabled = p === 0; $('next').disabled = p === PIZZA_NAMES.length - 1;
}
const goalList = n => E.level(n).need.map((v, i) => v ? `<span role="img" aria-label="${v} ${TOP_NAMES[i + 1]}">${topping(i + 1)}<b>${v}</b></span>` : '').join('');
// After a win: the new slice drops onto the pizza, then the next level is offered.
function serve() {
  fresh = false;
  const won = picked, el = $('pie').querySelector(`[data-n="${won}"] > g`);
  if (!calm.matches) el?.animate([{ transform: 'scale(2.2) rotate(30deg)', opacity: 0 }, { transform: 'scale(.92)', opacity: 1, offset: .6 }, { transform: 'scale(1)' }], { duration: 620, easing: 'ease-in' });
  setTimeout(buzz, 360, 'clear'); tune([330, 392, 523], .12);
  if (won % E.SLICES === 0) toast(`${PIZZA_NAMES[pizzaOf(won)]} is finished!${won === E.LEVELS ? ' You ate the whole menu.' : ''}`);
  if (won < E.LEVELS) setTimeout(() => { if (view === 'map' && picked === won) { picked = Math.min(done, won) + 1; drawMap(); } }, won % E.SLICES ? 1100 : 2600);
}
const flip = by => { const p = pizzaOf(picked) + by, first = p * E.SLICES + 1; picked = Math.max(first, Math.min(first + E.SLICES - 1, done + 1)); drawMap(); buzz('tick'); };
$('prev').onclick = () => flip(-1);
$('next').onclick = () => flip(1);
function choose(e) {
  const n = Number(e.target.closest?.('.slice')?.dataset.n);
  if (!n) return;
  if (n > done + 1) return buzz('no');
  picked = n; drawMap(); tone(NOTES[(n - 1) % 6], 0, .2); buzz('tick');
  $('pie').querySelector('[aria-current]').focus({ preventScroll: true });
}
$('pie').onclick = choose;
$('pie').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(e); } };
$('start').onclick = () => {
  const going = saved('level');
  if (going?.level === picked && !going.over && !going.won) { state = going; poked = -1; show('play'); } else begin(E.newLevel(picked));
};
$('adventure').onclick = () => { picked = Math.min(done + 1, E.LEVELS); show('map'); };
$('classic').onclick = () => { state = saved('game') || classic(); poked = -1; save(); show('play'); };
$('sound').onclick = () => { soundOn = !soundOn; store.set('sound', soundOn); drawHome(); tone(523); };
$('buzz').onclick = () => { buzzOn = !buzzOn; store.set('buzz', buzzOn); drawHome(); buzz('clear'); };

/* Starting over erases what was played and found. Sound, vibration, theme and ad choices are settings, so they stay. */
const unfinished = g => Boolean(g?.score && !g.over && !g.won);
$('wipe').onclick = () => {
  const games = ['game', 'level'].filter(k => unfinished(saved(k))).length, secrets = found.length + gold;
  const loss = [done && `${done} finished level${done > 1 ? 's' : ''}`, best && `your best score of ${best.toLocaleString()}`,
    games && `your unfinished game${games > 1 ? 's' : ''}`, secrets && `${secrets} secret${secrets > 1 ? 's' : ''} you found`].filter(Boolean);
  if (!loss.length) { buzz('no'); return toast('This is a fresh start already.'); }
  const last = loss.pop();
  $('loss').textContent = `You’ll lose ${loss.length ? `${loss.join(', ')} and ${last}` : last}. You can’t undo this.`;
  // A double tap on Start over must not land on Erase, and Escape must not repeat an earlier answer.
  $('erase').disabled = true; setTimeout(() => $('erase').disabled = false, 600);
  $('sure').returnValue = '';
  $('sure').showModal(); buzz('no');
};
$('sure').onclose = () => {
  if ($('sure').returnValue !== 'erase') return;
  ['game', 'level', 'best', 'done', 'guests', 'gold', 'hats', 'empty'].forEach(store.drop);
  state = E.newGame(); best = done = rings = shakes = 0; found = []; gold = fresh = false; picked = 1;
  document.body.classList.remove('hats', 'disco');
  if (skin === 'gold') { store.drop('skin'); skin = season() ? 'christmas' : 'party'; } // locked again
  wear(skin); drawHome();
  tune([523, 392, 262, 392, 523], .1); buzz('big'); toast('All clear. Level 1 is waiting.');
  if (!calm.matches) $('hero').animate([{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.1) rotate(5deg)', offset: .7 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
};

/* Views. One history entry is kept above home, so that the phone's back button goes up a level. */
let guarded = false;
function show(next) {
  drop(); view = document.body.dataset.view = next;
  $('streak').hidden = true;
  if (view === 'home') drawHome(); else if (view === 'map') drawMap(); else drawAll();
  if (view === 'map' && fresh) serve();
  if (view !== 'home' && !guarded) try { history.pushState('in', ''); guarded = true; } catch {}
  awake(); scrollTo(0, 0);
}
const up = () => {
  if (view === 'play' && state.level) picked = state.level;
  show(view === 'play' && state.level ? 'map' : 'home');
};
const back = () => { if (guarded) history.back(); else up(); };
addEventListener('popstate', () => {
  guarded = false;
  if ($('guests').open) { $('guests').close(); show(view); } else if (waiting) show(view); else up();
});
$('menu').onclick = $('maphome').onclick = back;

document.body.classList.toggle('hats', store.get('hats') === true);
wear(skin); show('home');

/* ---------- Splash: the makers' logo, then the name stacks up, the pizza block lands on it, and the screen parts in eight ---------- */
const splash = $('splash');
splash.querySelector('svg').innerHTML = Array.from({ length: 8 }, (_, i) => {
  const [x, y] = ray(i * 45 + 22.5, 170).split(' ');
  return `<path d="M0 0L${ray(i * 45, 170)}L${ray(i * 45 + 45, 170)}z" style="--dx:${x}px;--dy:${y}px"/>`;
}).join('');
let cues = [];
const cue = (f, ms) => cues.push(setTimeout(f, ms));
function raise() {
  native?.Shell?.ready?.()?.catch?.(() => {}); // the phone's own launch picture can go
  if (!opening) return;
  splash.classList.add('go');
  if (!calm.matches && (taptic || droid)) cue(() => buzz('clear'), 2000);
  cue(openUp, calm.matches ? 2000 : 3700);
}
if (skin === 'christmas') splash.querySelector('.opener img').src = 'icons/hero-christmas.svg';
// Not before the logo is on the screen, which can take a slow phone seconds. A logo that never loads must not stop the game.
Promise.race([splash.querySelector('.maker').decode().catch(() => {}), new Promise(late => setTimeout(late, 3000))])
  .then(() => requestAnimationFrame(() => requestAnimationFrame(raise))); // no timer: without frames the phone shows nothing, so its logo must stay
function openUp() {
  if (!opening) return;
  opening = false; cues.forEach(clearTimeout);
  splash.classList.add('open'); setTimeout(() => splash.remove(), 600);
  paintPhone();
  Ads.start(drawRevive); // it may ask something, so not before the game can be seen
}
splash.onclick = openUp;
addEventListener('keydown', openUp, { once: true });

// Save the web version for offline play. The phone apps already have their files inside them.
if (/^https?:$/.test(location.protocol) && !window.Capacitor) {
  const sw = navigator.serviceWorker;
  addEventListener('load', () => {
    try {
      if (sw?.controller) sw.controller.postMessage('refresh');
      sw?.register('sw.js').catch(() => {});
    } catch {}
  });
}
}
