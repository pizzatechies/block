{
const E = Engine, { SIZE, SHAPES, at } = E;
const $ = id => document.getElementById(id);
const board = $('board'), tray = $('tray'), fx = $('fx');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('blockparty-' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('blockparty-' + k, JSON.stringify(v)); } catch {} },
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
const block = (k, cls = '') => `<span class="b k${k} ${cls}">${face(k)}</span>`;
const pieceEl = p => {
  const s = SHAPES[p.shape];
  return `<div class="piece" style="--w:${s.w};--h:${s.h}">` +
    s.cells.map(([y, x]) => `<i style="--x:${x};--y:${y}">${block(p.color)}</i>`).join('') + '</div>';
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

/* ---------- State and drawing ---------- */
let state = store.get('game');
if (!E.validState(state)) state = E.newGame();
let best = Number(store.get('best')) || 0;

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
    const want = v < 0 ? '' : block(glad ? preview.piece.color : v, state.over || napping ? 'sleep' : glad ? 'cheer' : '');
    if (want !== shown[i]) el.innerHTML = shown[i] = want;
    el.className = ghost.has(i) ? `cell ghost k${preview.piece.color}` : 'cell';
  });
}
function drawTray() {
  slots.forEach((el, i) => {
    const p = state.pieces[i];
    el.innerHTML = p ? pieceEl(p) : '';
    el.disabled = !p || state.over;
    el.className = 'slot' + (p && !E.spots(state.board, p.shape).length ? ' stuck' : '');
    el.setAttribute('aria-label', p ? `Shape ${i + 1}, ${SHAPES[p.shape].cells.length} blocks` : 'Empty');
  });
}
function drawAll() {
  drawBoard(); drawTray();
  $('score').textContent = state.score.toLocaleString();
  $('best').textContent = best.toLocaleString();
  $('over').hidden = !state.over;
  drawRevive();
  $('final').textContent = state.score && state.score >= best
    ? `${state.score.toLocaleString()} points. That’s your best!`
    : `None of your shapes fit. You scored ${state.score.toLocaleString()}.`;
}
const drawRevive = () => { $('revive').hidden = state.revived || !Ads.canReward(); };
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
let found = store.get('guests');
found = Array.isArray(found) ? GUESTS.map(g => g[0]).filter(id => found.includes(id)) : [];

function discover(id) {
  const name = GUESTS.find(g => g[0] === id)[1];
  if (found.includes(id)) return;
  found.push(id); store.set('guests', found); drawBunting();
  toast(found.length === GUESTS.length
    ? `${name}! That’s everyone. Now it’s a party.`
    : `${name} turned up! Secret guest ${found.length} of ${GUESTS.length}`);
  if (found.length === GUESTS.length) setTimeout(() => disco(8000), 600);
}
function drawBunting() {
  const w = innerWidth, n = Math.max(1, Math.round(w / 420)) * 6, step = w / n;
  let flags = '';
  for (let i = 0; i < n; i++) {
    const x = i * step, sag = v => 8 + 16 * Math.sin(Math.PI * ((v / w * n / 6) % 1)), m = x + step / 2, y = sag(m), h = Math.min(step * .36, 25);
    flags += `<g class="k${i % 6}"><path d="M${m - h} ${y - 2}h${2 * h}L${m} ${y + 34}z" fill="var(--k)"/>` +
      (found.includes(GUESTS[i % 6][0]) ? `<path transform="translate(${m} ${y + 10})" d="M0-8 2.4-2.6 8-2.2 3.7 1.5 5 7 0 4-5 7-3.7 1.5-8-2.2-2.4-2.6z" fill="#2f0b26"/>` : '') + '</g>';
  }
  let rope = '';
  for (let i = 0; i < n / 6; i++) { const a = i * 6 * step; rope += `M${a} 6Q${a + 3 * step} 38 ${a + 6 * step} 6`; }
  $('bunting').innerHTML = `<svg viewBox="0 0 ${w} 58" aria-hidden="true">${flags}<path d="${rope}" fill="none" stroke="#2f0b26" stroke-width="3"/></svg>`;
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
  const song = [0, 2, 3, 5, 4, 3, 2, 0, 1, 3, 5];
  song.forEach((k, n) => {
    tone(NOTES[k], n * .24, .4); tone(NOTES[k] * 1.5, n * .24, .4, 'sine', .08);
    setTimeout(() => cells.forEach((el, i) => el.firstChild?.classList.toggle('cheer', state.board[i] === k)), n * 240);
  });
  setTimeout(() => cells.forEach(el => el.firstChild?.classList.remove('cheer')), song.length * 240 + 200);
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
let napping = false, napTimer;
function awake() {
  clearTimeout(napTimer); napTimer = setTimeout(nap, 25000);
  if (napping) { napping = false; if (!state.over) { drawBoard(); tone(660, 0, .1); } }
}
function nap() {
  if (state.over || held || document.querySelector('dialog[open]') || document.hidden) return awake();
  napping = true; drawBoard(); discover('nap');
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
    store.set('game', state); drawBoard(); discover('blush'); tune([523, 494, 466, 440], .08);
  }
}

/* ---------- Playing a move ---------- */
function play(slot, r, c) {
  const piece = state.pieces[slot], m = E.move(state, slot, r, c);
  if (!m) return false;
  state = m.state; poked = -1;
  store.set('game', state);
  const n = m.result.lines;
  if (state.score > best) { best = state.score; store.set('best', best); }
  if (n) {
    popCells(m.result.cleared, piece.color, r, c);
    const base = 1 + Math.min(state.streak, 8) * .12;
    tune([392, 494, 587, 784].slice(0, 2 + Math.min(n, 2)).map(f => f * base), .07);
    shout((m.swept ? 'Clean sweep!' : state.streak > 1 ? `Streak x${state.streak}` : ['', 'Nice!', 'Double!', 'Triple!'][n] || 'Wild!') + `\n+${m.gained}`);
    navigator.vibrate?.(20);
    if (E.isPizza(m.result)) setTimeout(pizza, 900);
    if (E.isConga(m.result)) setTimeout(conga, E.isPizza(m.result) ? 3300 : 300, piece.color);
  } else tone(190, 0, .1, 'sine', .3);
  if (state.over) tune([392, 330, 262, 196], .2);
  drawAll();
  if (state.over) $('again').focus({ preventScroll: true });
  return true;
}
function restart() {
  drop(); state = E.newGame(); poked = -1; choirAt = 0;
  store.set('game', state); drawAll(); tune([330, 440, 523], .08);
}

/* ---------- Holding a piece, by pointer or by keyboard ---------- */
const HINT = $('hint').innerHTML;
let held = null; // { slot, piece, el, id?, lift, target, keys? }
function lift(slot, extra) {
  if (held || !state.pieces[slot] || state.over) return;
  const piece = state.pieces[slot], wrap = document.createElement('div');
  wrap.innerHTML = pieceEl(piece);
  const el = wrap.firstChild; el.classList.add('float'); document.body.append(el);
  slots[slot].classList.add('held');
  held = { slot, piece, el, target: null, ...extra };
  tone(440, 0, .07);
}
function drop(commit) {
  if (!held) return;
  const { slot, target, el } = held;
  if (held.keys) $('hint').innerHTML = HINT;
  held = null; el.remove(); slots[slot].classList.remove('held');
  if (!(commit && target && play(slot, ...target))) drawBoard();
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
  drawBoard(t && { piece: held.piece, r: t[0], c: t[1] });
}
function drag(e) {
  const s = SHAPES[held.piece.shape], u = board.offsetWidth / SIZE;
  const x = e.clientX - s.w * u / 2, y = e.clientY - (held.touch ? s.h * u + 44 : s.h * u / 2);
  held.el.style.transform = `translate(${x}px,${y}px)`;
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
  else if (!held && e.pointerType === 'mouse' && !state.over) lookAt(e.clientX, e.clientY);
  awake();
});
addEventListener('pointerup', e => { if (held?.id === e.pointerId) { drag(e); drop(true); } });
addEventListener('pointercancel', e => { if (held?.id === e.pointerId) drop(); });
addEventListener('blur', () => drop());
addEventListener('pointerdown', awake, true);
board.addEventListener('pointerdown', e => {
  if (held || state.over || e.button) return;
  const i = cells.indexOf(e.target.closest('.cell'));
  if (i >= 0) poke(i);
});
addEventListener('keydown', e => {
  awake();
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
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
const drawSound = () => { $('sound').textContent = soundOn ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', soundOn); };
$('sound').onclick = () => { soundOn = !soundOn; store.set('sound', soundOn); drawSound(); tone(523); };
let sure;
const unsure = () => { clearTimeout(sure); sure = null; $('new').textContent = 'New game'; };
$('new').onclick = () => {
  if (state.over || !state.score || sure) { unsure(); return restart(); }
  $('new').textContent = 'Start over?'; sure = setTimeout(unsure, 2500);
};
let waiting = false; // an ad is on its way or on screen
$('again').onclick = async () => {
  if (waiting) return;
  waiting = true; await Ads.between(); waiting = false;
  restart();
};
$('revive').onclick = async () => {
  if (waiting) return;
  waiting = true; const earned = await Ads.reward(); waiting = false;
  const next = earned && E.revive(state);
  if (!next) { $('final').textContent = 'That ad didn’t finish, so no second chance this time.'; return drawRevive(); }
  const old = state.board;
  state = next; store.set('game', state); drawAll();
  old.forEach((v, i) => { if (v >= 0 && state.board[i] < 0) popCells([i], v, 7, 3); });
  shout('Second chance!'); tune([330, 392, 523, 659], .09);
};
$('bunting').onclick = () => {
  $('list').innerHTML = GUESTS.map(([id, name, riddle], i) => {
    const got = found.includes(id);
    return `<li class="${got ? 'found' : ''}">${block(i, got ? 'cheer' : 'sleep')}<div><strong>${got ? name : 'Still hiding'}</strong>${riddle}</div></li>`;
  }).join('');
  $('guests').showModal();
};
addEventListener('resize', drawBunting);

document.body.classList.toggle('hats', store.get('hats') === true);
drawSound(); drawBunting(); drawAll(); awake();
Ads.start(drawRevive);

// Save the web version for offline play. The Android app already has its files inside it.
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
