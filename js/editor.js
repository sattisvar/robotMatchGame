// The level editor page: paint a room, set up its things and goals, test it in the game, share it.
import { COLORS } from './nlp.js';
import { World, PARTS } from './sim.js';
import { View } from './render.js';
import { SIZE, MAX_HELPERS, MAX_THINGS, FAULTS, THINGS, GOALS, blank, clean, compile, problems, solved, nameProblem, goalLine, encode, decode, library, LevelError } from './custom.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HEX = { red: '#e5484d', blue: '#3b82f6', green: '#30a46c', yellow: '#f5c518', purple: '#8e4ec6', orange: '#f76b15', white: '#f2f2f2', black: '#26262b', pink: '#f472b6', gray: '#8b8d98' };
const LABEL = { select: 'Select', erase: 'Erase', wall: 'Wall', window: 'Window', start: 'Player', ball: 'Ball', crate: 'Crate', battery: 'Battery', bin: 'Bin', pad: 'Pad', plate: 'Plate', button: 'Button', door: 'Door', lamp: 'Lamp', plant: 'Plant', robot: 'Helper' };
const TIP = { select: 'Tap a thing to set it up. Drag it to move it.', erase: 'Tap or drag to clear tiles.', wall: 'Tap or drag to paint walls.', window: 'Robots see through windows, but can’t pass.', start: 'Tap where the player’s robot starts.', plate: 'Opens its door while something stands on it.', button: 'Opens and closes its door when pressed.', door: 'Then select a button or a plate to link it.', robot: 'A helper robot, reached by radio.' };
const DIRS = ['north ↑', 'east →', 'south ↓', 'west ←'];

let L, id, tool = 'select', ink = 'red', sel = null, undo = [], redo = [], win = null, view = null, saved = true;

// ---------- drawings
function icon(t) {
  const c = HEX[t.c] || '#8f98b8', s = (b) => `<svg viewBox="0 0 40 40" aria-hidden="true">${b}</svg>`, ln = 'stroke="#1b1f33" stroke-width="1.6"';
  const face = (fill, dir) => `<g transform="rotate(${(dir ?? 0) * 90} 20 20)"><rect x="8" y="9" width="24" height="23" rx="6" fill="${fill}" ${ln}/><circle cx="20" cy="17" r="4.5" fill="#22e3f5" ${ln}/><path d="M20 1l5 7H15z" fill="${fill}" ${ln}/><path d="M6 14v14M34 14v14" stroke="#1b1f33" stroke-width="4" stroke-linecap="round"/></g>`;
  switch (t.t) {
    case 'ball': { const r = t.s === 'big' ? 15 : t.s === 'small' ? 7 : 11; return s(`<circle cx="20" cy="20" r="${r}" fill="${c}" ${ln}/><circle cx="${20 - r / 3}" cy="${20 - r / 3}" r="${r / 4}" fill="#fff8"/>`); }
    case 'crate': return s(`<rect x="7" y="7" width="26" height="26" rx="2" fill="${c}" ${ln}/><path d="M7 20h26" stroke="#1b1f33" stroke-width="4"/>${t.wt ? `<text x="20" y="17" font-size="10" text-anchor="middle" font-weight="700" fill="#1b1f33">${t.wt === 'heavy' ? 'kg+' : 'kg−'}</text>` : ''}`);
    case 'battery': return s(`<rect x="13" y="9" width="14" height="25" rx="3" fill="#1f9d55" ${ln}/><rect x="13" y="13" width="14" height="5" fill="#f5c518"/><rect x="17" y="5" width="6" height="4" fill="#ccc" ${ln}/>`);
    case 'bin': return s(`<path d="M8 11h24l-4 23H12z" fill="${t.c ? c : '#4f5670'}" ${ln}/><ellipse cx="20" cy="11" rx="12" ry="3.5" fill="#1b1f33"/>`);
    case 'pad': return s(`<rect x="4" y="4" width="32" height="32" rx="4" fill="${c}" ${ln}/>`);
    case 'plate': return s(`<rect x="4" y="4" width="32" height="32" rx="3" fill="#3a3f55"/><rect x="8" y="8" width="24" height="24" rx="2" fill="${c}" ${ln}/>`);
    case 'button': return s(`<circle cx="20" cy="20" r="13" fill="#555b75" ${ln}/><circle cx="20" cy="20" r="7.5" fill="${c}" ${ln}/>`);
    case 'door': return s(`<rect x="3" y="12" width="34" height="16" rx="2" fill="#6b7299" ${ln}/>${t.open ? '<rect x="9" y="15" width="22" height="10" fill="#cfd6ea"/>' : '<rect x="9" y="12" width="22" height="16" fill="#f5a524"/>'}`);
    case 'lamp': return s(`<path d="M20 20v12M13 34h14" stroke="#3a3f55" stroke-width="4" stroke-linecap="round"/>${t.on ? `<circle cx="20" cy="13" r="12" fill="${t.c ? c : '#ffd76a'}55"/>` : ''}<circle cx="20" cy="13" r="8" fill="${t.on || t.c ? (t.c ? c : '#ffd76a') : '#777'}" ${ln}/>`);
    case 'plant': return s(`<circle cx="20" cy="14" r="10" fill="#2f9e44" ${ln}/><path d="M13 23h14l-2 12H15z" fill="#b5651d" ${ln}/>`);
    case 'robot': return s(face(['#4dabf7', '#f06595', '#9b5de5', '#2dd4bf'][Math.max(0, L.things.filter((x) => x.t === 'robot').indexOf(t)) % 4], t.dir));
    case 'start': return s(face('#ff8a3d', t.dir));
  }
  return '';
}

// ---------- changing the level
const at = (x, y) => L.things.find((t) => t.x === x && t.y === y);
const isStart = (x, y) => L.start.x === x && L.start.y === y;
const cur = () => (sel === 'start' ? L.start : L.things.find((t) => t.i === sel) || null);
// one step the player can undo; paint strokes and typing in one field count as one step
let group = null;
function change(fn, tag = null, soft = false) {
  const before = JSON.stringify(L);
  if (fn() === false || JSON.stringify(L) === before) return;
  if (!tag || group !== tag) { undo.push(before); if (undo.length > 100) undo.shift(); }
  group = tag; redo = [];
  store(); draw(!soft);
}
let first = true, saveTimer;
function store() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}
function flush() {
  clearTimeout(saveTimer); saveTimer = null;
  let good; try { good = clean(L); } catch { return; }
  saved = library.put(id, good, true);
  if (first) { first = false; history.replaceState(null, '', '#edit=' + id); }
  recheck();
}
window.addEventListener('pagehide', () => { if (saveTimer) flush(); });
function step(from, to) { if (!from.length) return; to.push(JSON.stringify(L)); L = JSON.parse(from.pop()); group = null; if (!cur()) sel = null; store(); draw(); }
const setTile = (x, y, ch) => { L.map[y] = L.map[y].slice(0, x) + ch + L.map[y].slice(x + 1); };
const nextId = () => Math.max(0, ...L.things.map((t) => t.i)) + 1;
function helperName() { const used = L.things.map((t) => t.name); return ['Screw', 'Nail', 'Rivet', 'Cog', 'Washer', 'Gizmo'].find((n) => !used.includes(n) && !nameProblem(n)) || 'Robo'; }
function removeThing(t) { L.things = L.things.filter((o) => o !== t); for (const o of L.things) if (o.d === t.i) o.d = 0; if (sel === t.i) sel = null; if (t.name) L.goals.forEach((g) => { if (g.who === t.name) g.who = ''; }); }
function paint(x, y) {
  if (isStart(x, y)) return tool === 'erase' ? say('The player’s robot can’t be erased — place it somewhere else instead.') : say('The player’s robot stands there.');
  const t = at(x, y); if (t) removeThing(t);
  setTile(x, y, tool === 'wall' ? '#' : tool === 'window' ? '=' : '.');
}
function placeAt(x, y) {
  const t = at(x, y);
  if (tool === 'start') { if (t) return say('That tile is taken.'); setTile(x, y, '.'); L.start.x = x; L.start.y = y; sel = 'start'; return; }
  if (L.things.length >= MAX_THINGS) return say('That’s as many things as a level can hold.');
  const n = { t: tool, i: nextId(), x, y }, o = THINGS[tool];
  if (o.color === true) n.c = ink;
  if (o.switch) { const doors = L.things.filter((d) => d.t === 'door'); n.d = doors.length === 1 ? doors[0].i : 0; }
  if (tool === 'door') { n.m = 'any'; for (const s of L.things) if (THINGS[s.t].switch && !s.d && !L.things.some((d) => d.t === 'door')) s.d = n.i; }
  if (tool === 'robot') { if (L.things.filter((r) => r.t === 'robot').length >= MAX_HELPERS) return say(`A level can have ${MAX_HELPERS} helpers at most.`); Object.assign(n, { name: helperName(), dir: 2, parts: ['wheels', 'camera', 'speaker', 'arm', 'sequencer', 'coref', 'spatial', 'logic', 'radio'] }); }
  setTile(x, y, '.'); L.things.push(n); sel = n.i;
}
function resize(w, h) {
  if (L.start.x >= w || L.start.y >= h) return say('The player’s robot stands there — move it first.'), false;
  for (const t of [...L.things]) if (t.x >= w || t.y >= h) removeThing(t);
  L.map = Array.from({ length: h }, (_, y) => (L.map[y] || '').slice(0, w).padEnd(w, '.'));
}
let tipTimer;
function say(m) { $('tip').textContent = m; clearTimeout(tipTimer); tipTimer = setTimeout(() => { $('tip').textContent = TIP[tool] || ''; }, 3500); return false; }

// ---------- drawing the page
const opt = (v, t, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(t)}</option>`;
const swatches = (now, none, key) => `<div class="sw" data-sw="${key}">${none ? `<button type="button" class="none" data-col="" title="no colour" aria-label="no colour" aria-pressed="${!now}"></button>` : ''}${COLORS.map((c) => `<button type="button" data-col="${c}" style="background:${HEX[c]}" title="${c}" aria-label="${c}" aria-pressed="${now === c}"></button>`).join('')}</div>`;
function drawPalette() {
  const glyph = { select: '👆', erase: '🧽' };
  $('palette').innerHTML = Object.keys(LABEL).map((k) => `<button type="button" data-tool="${k}" aria-pressed="${tool === k}">${glyph[k] ? `<i>${glyph[k]}</i>` : k === 'wall' ? '<svg viewBox="0 0 40 40"><rect x="4" y="4" width="32" height="32" fill="#4a5280" stroke="#8b94c4"/></svg>' : k === 'window' ? '<svg viewBox="0 0 40 40"><rect x="4" y="4" width="32" height="32" fill="#4a5280"/><rect x="4" y="13" width="32" height="14" fill="#8fd3ff"/></svg>' : icon({ t: k, c: THINGS[k]?.color === true ? ink : undefined, on: true })}${LABEL[k]}</button>`).join('') + swatches(ink, false, 'ink');
}
function tileSize() {
  const w = L.map[0].length, h = L.map.length, small = matchMedia('(max-width: 760px)').matches, box = $('plan');
  const aw = (small ? innerWidth - 24 : box.clientWidth - 34) - 2 * w, ah = small ? innerHeight * 0.6 : box.clientHeight - 24 - 2 * h;
  return Math.max(16, Math.min(64, Math.floor(aw / w), Math.floor(ah / h)));
}
const what = (x, y) => { const t = at(x, y); return isStart(x, y) ? 'player’s robot' : t ? [t.c, t.name || t.t].filter(Boolean).join(' ') : { '#': 'wall', '=': 'window', '.': 'floor' }[L.map[y][x]]; };
function drawGrid() {
  const w = L.map[0].length, h = L.map.length, px = tileSize(), t = cur(), g = $('grid'), focus = document.activeElement?.dataset?.xy;
  g.style.gridTemplateColumns = `repeat(${w}, ${px}px)`; g.style.gridAutoRows = px + 'px';
  let html = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = isStart(x, y) ? { t: 'start', dir: L.start.dir } : at(x, y), ch = L.map[y][x];
    const linked = t && o && o !== t && ((t.d && o.i === t.d) || (t.t === 'door' && o.d === t.i));
    html += `<button type="button" data-xy="${x},${y}" class="${ch === '#' ? 'wall' : ch === '=' ? 'win' : (x + y) % 2 ? 'odd' : ''}${(sel === 'start' ? isStart(x, y) : t && o === t) ? ' sel' : ''}${linked ? ' link' : ''}" aria-label="row ${y + 1}, column ${x + 1}: ${esc(what(x, y))}">${o ? icon(o) : ''}</button>`;
  }
  g.innerHTML = html;
  if (focus) g.querySelector(`[data-xy="${focus}"]`)?.focus();
}
const partBoxes = (list, key) => `<div class="parts" data-parts="${key}">${Object.entries(PARTS).map(([k, p]) => `<label><input type="checkbox" value="${k}" ${list.includes(k) ? 'checked' : ''}>${p.icon} ${esc(p.name)}</label>`).join('')}</div>`;
function thingPanel() {
  const t = cur();
  if (!t) return `<h2>Nothing selected</h2><p class="note">Pick a tool, then tap a tile. Tap a thing to change its colour, its door and more.</p>`;
  const dir = `<div class="row"><label for="f-dir">Facing</label><select id="f-dir" data-f="dir">${DIRS.map((d, i) => opt(i, d, t.dir === i)).join('')}</select></div>`;
  if (sel === 'start') return `<h2>Player’s robot</h2>${dir}`;
  const o = THINGS[t.t], doors = L.things.filter((d) => d.t === 'door'), sw = L.things.filter((s) => s.d === t.i);
  const spot = (d) => `door at row ${d.y + 1}, column ${d.x + 1}`;
  return `<h2>${LABEL[t.t]}</h2>`
    + (o.color ? `<div class="row"><span class="lb">Colour</span>${swatches(t.c, o.color === 'none', 'thing')}</div>` : '')
    + (o.size ? `<div class="row"><label for="f-s">Size</label><select id="f-s" data-f="s">${opt('', 'normal', !t.s)}${opt('big', 'big', t.s === 'big')}${opt('small', 'small', t.s === 'small')}</select></div>` : '')
    + (o.weight ? `<div class="row"><label for="f-wt">Weight</label><select id="f-wt" data-f="wt">${opt('light', 'light', t.wt === 'light')}${opt('', 'normal', !t.wt)}${opt('heavy', 'heavy', t.wt === 'heavy')}</select></div>` : '')
    + (o.switch ? `<div class="row"><label for="f-d">Opens</label><select id="f-d" data-f="d">${opt(0, doors.length ? 'nothing' : 'nothing — add a door first', !t.d)}${doors.map((d) => opt(d.i, spot(d), t.d === d.i)).join('')}</select></div>` : '')
    + (t.t === 'lamp' ? `<div class="row"><label for="f-on">At the start</label><select id="f-on" data-f="on">${opt('', 'off', !t.on)}${opt('1', 'on', t.on)}</select></div>` : '')
    + (t.t === 'door' ? `<div class="row"><label for="f-open">At the start</label><select id="f-open" data-f="open">${opt('', 'closed', !t.open)}${opt('1', 'open', t.open)}</select></div>
      ${sw.length > 1 ? `<div class="row"><label for="f-m">Opens with</label><select id="f-m" data-f="m">${opt('any', 'any one of its switches', t.m !== 'all')}${opt('all', 'all of its switches', t.m === 'all')}</select></div>` : ''}
      <p class="note">${sw.length ? `Linked to: ${sw.map((s) => `${s.c} ${s.t}`).join(', ')}.` : 'Not linked yet. Select a button or a plate and choose this door.'}${sw.some((s) => s.t === 'plate') ? ' A door with a plate starts closed.' : ''}</p>` : '')
    + (t.t === 'robot' ? `<div class="row"><label for="f-name">Name</label><input id="f-name" data-f="name" maxlength="12" value="${esc(t.name)}" spellcheck="false" autocomplete="off"></div><p id="nameerr" class="note" role="alert"></p>${dir}
      <div class="row"><label for="f-fault">Behaviour</label><select id="f-fault" data-f="fault">${opt('', 'works perfectly', !t.fault)}${Object.entries(FAULTS).map(([k, v]) => opt(k, v, t.fault === k)).join('')}</select></div><details${openParts ? ' open' : ''} id="hparts"><summary>Its parts (${t.parts.length})</summary>${partBoxes(t.parts, 'thing')}</details>` : '')
    + `<div class="row"><button type="button" id="del" class="danger">🗑 Remove</button></div>`;
}
let openParts = false, openSet = false;
function goalPanel() {
  const cols = (g, k, any) => `<select data-g="${k}" aria-label="colour">${any ? opt('', 'any colour', !g[k]) : ''}${COLORS.map((c) => opt(c, c, g[k] === c)).join('')}</select>`;
  return `<h2>Goals <small>${L.goals.length > 1 ? '(all of them must be true)' : ''}</small></h2>` + L.goals.map((g, i) => {
    const o = GOALS[g.k], bots = L.things.filter((t) => t.t === 'robot');
    return `<div class="goalrow" data-goal="${i}"><b>🎯 ${esc(goalLine(L, g))}</b><button type="button" data-delgoal="${i}" title="Remove this goal" aria-label="Remove this goal">✕</button><select class="kind" data-g="k" aria-label="kind of goal">${Object.entries(GOALS).map(([k, v]) => opt(k, v.label, k === g.k)).join('')}</select>`
      + (o.t ? `<select data-g="t" aria-label="thing">${o.t.map((t) => opt(t, t === 'battery' ? 'batteries' : t + 's', g.t === t)).join('')}</select>` : '') + (o.who ? `<select data-g="who" aria-label="robot">${opt('', 'player’s robot', !g.who)}${bots.map((b) => opt(b.name, b.name, g.who === b.name)).join('')}</select>` : '')
      + (o.c ? cols(g, 'c', true) : '') + (o.paint ? cols(g, 'c', false) : '') + (o.yes ? `<select data-g="yes" aria-label="state">${opt('1', o.yes[0], g.yes)}${opt('', o.yes[1], !g.yes)}</select>` : '')
      + (o.to ? `<span class="note">${o.to}:</span>${cols(g, 'to', true)}` : '') + '</div>';
  }).join('') + (L.goals.length < 8 ? `<button type="button" id="addgoal">+ Add a goal</button>` : '');
}
function levelPanel() {
  const w = L.map[0].length, h = L.map.length, seq = (a, b, now) => Array.from({ length: b - a + 1 }, (_, i) => opt(a + i, a + i, now === a + i)).join('');
  return `<h2>Level</h2><div class="row"><label for="l-w">Room size</label><select id="l-w" data-l="w" aria-label="columns">${seq(SIZE.min, SIZE.maxW, w)}</select>×<select id="l-h" data-l="h" aria-label="rows">${seq(SIZE.min, SIZE.maxH, h)}</select></div>
    <div class="row"><label for="l-by">Made by</label><input id="l-by" data-l="by" maxlength="24" value="${esc(L.by)}" placeholder="a nickname — it’s public" autocomplete="off"></div>
    <label for="l-brief" class="note">What Doc says at the start</label><textarea id="l-brief" data-l="brief" maxlength="500" placeholder="Tell the story, and give a hint…">${esc(L.brief)}</textarea>
    <div class="row"><label for="l-par">3 stars within</label><input type="number" id="l-par" data-l="par" min="1" max="20" value="${L.par}"><small>instructions</small></div>
    <details id="more"${openSet ? ' open' : ''}><summary>More rules</summary>
      <div class="row"><label><input type="checkbox" data-l="sight" ${L.sight ? 'checked' : ''}> Walls hide what is behind them</label></div>
      <div class="row"><label for="l-radio">Radio reach</label><input type="number" id="l-radio" data-l="radio" min="0" max="20" value="${L.radio}"><small>tiles, 0 = everywhere</small></div>
      <div class="row"><label for="l-energy">Energy</label><input type="number" id="l-energy" data-l="energy" min="0" max="100" value="${L.energy}"><small>kWh, 0 = no limit</small></div>
      <p class="note">Parts of the player’s robot. Leave some out to make it harder.</p>${partBoxes(L.parts, 'level')}</details>`;
}
function drawSide() {
  const a = document.activeElement, keep = a && $('side').contains(a) ? a.id : null, top = $('side').scrollTop;
  $('side').innerHTML = thingPanel() + `<div id="goals">${goalPanel()}</div>` + levelPanel();
  $('side').scrollTop = top; if (keep) $(keep)?.focus();
}
function draw(side = true) {
  drawPalette(); drawGrid(); if (side) drawSide(); draw3d();
  if (document.activeElement !== $('title')) $('title').value = L.title;
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
}
function draw3d() {
  if ($('view3d').hidden) return;
  view ||= new View($('view3d'));
  const def = { ...compile(clean(L)), sight: false }, w = new World(def), keep = view.world && { ...view.orbit };
  L.parts.forEach((p) => w.parts.add(p)); w.update();
  view.load(w); if (keep) { view.orbit.az = keep.az; view.orbit.pol = keep.pol; }
}
let checks = 0;
async function recheck() {
  const n = ++checks, good = clean(L), list = problems(good), ok = await solved(good);
  if (n !== checks) return;
  win = ok; const bad = list.some((p) => p.bad);
  $('test').disabled = $('share').disabled = bad;
  $('check').innerHTML = list.map((p) => `<p class="${p.bad ? 'bad' : 'warn'}">${p.bad ? '⛔' : '⚠️'} ${esc(p.m)}</p>`).join('')
    + (bad || !L.goals.length ? '' : ok ? `<p class="good">✓ You solved it in ${L.sol.length} line${L.sol.length === 1 ? '' : 's'}.</p>` : `<p class="note">${L.sol.length ? 'Your earlier solution no longer works. Test the level again to prove it can be solved.' : 'Not solved yet. Press Test and solve it: your solution is saved with the level.'}</p>`)
    + (saved ? '' : '<p class="bad">⛔ This browser refuses to save. Use Share → Download so you don’t lose the level.</p>');
}

// ---------- pointer and keyboard on the room
let drag = null;
const tileAt = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#grid [data-xy]'); return b ? b.dataset.xy.split(',').map(Number) : null; };
const PAINT = ['wall', 'window', 'erase'];
function tap(x, y) {
  const t = at(x, y);
  if (PAINT.includes(tool)) return change(() => paint(x, y), drag && 'stroke' + drag.n);
  if (isStart(x, y) || t || tool === 'select') { sel = isStart(x, y) ? 'start' : t ? t.i : null; group = null; return draw(); }
  change(() => placeAt(x, y));
}
let strokes = 0;
$('grid').addEventListener('pointerdown', (e) => {
  if (e.button) return;
  const p = tileAt(e); if (!p) return;
  e.preventDefault();
  drag = { n: ++strokes, last: p.join(), from: p, move: !PAINT.includes(tool) && (isStart(...p) || !!at(...p)) };
  try { $('grid').setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  tap(...p);
});
$('grid').addEventListener('pointermove', (e) => {
  if (!drag) return;
  const p = tileAt(e); if (!p || p.join() === drag.last) return;
  drag.last = p.join();
  if (PAINT.includes(tool)) tap(...p);
  else if (drag.move) { $('grid').querySelector('.over')?.classList.remove('over'); $('grid').querySelector(`[data-xy="${drag.last}"]`).classList.add('over'); }
});
$('grid').addEventListener('pointerup', (e) => {
  const d = drag; drag = null;
  $('grid').querySelector('.over')?.classList.remove('over');
  const p = d && d.move && tileAt(e); if (!p || p.join() === d.from.join()) return;
  if (at(...p) || isStart(...p)) return say('That tile is taken.');
  change(() => { const t = cur(); setTile(...p, '.'); t.x = p[0]; t.y = p[1]; });
});
$('grid').addEventListener('pointercancel', () => { drag = null; });
$('grid').addEventListener('click', (e) => { if (e.detail === 0) { const b = e.target.closest('[data-xy]'); if (b) tap(...b.dataset.xy.split(',').map(Number)); } }); // Enter or Space
$('grid').addEventListener('keydown', (e) => {
  const v = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], b = e.target.closest('[data-xy]');
  if (!v || !b) return;
  e.preventDefault(); const [x, y] = b.dataset.xy.split(',').map(Number); $('grid').querySelector(`[data-xy="${x + v[0]},${y + v[1]}"]`)?.focus();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('pop').hidden) return closePop();
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); step(redo, undo); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && cur() && sel !== 'start') change(() => removeThing(cur()));
});
$('palette').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.col) ink = b.dataset.col; else { tool = b.dataset.tool; say(TIP[tool] || 'Tap a tile to place it.'); }
  group = null; const x = $('palette').scrollLeft; drawPalette(); $('palette').scrollLeft = x;
});

// ---------- the settings on the right
$('side').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'del') change(() => removeThing(cur()));
  else if (b.id === 'addgoal') change(() => { L.goals.push(suggestGoal()); });
  else if (b.dataset.delgoal) change(() => { L.goals.splice(+b.dataset.delgoal, 1); });
  else if (b.dataset.col != null) change(() => { if (b.dataset.col) { cur().c = ink = b.dataset.col; } else delete cur().c; });
});
// start from something that fits what is already in the room
function suggestGoal() {
  const has = (t) => L.things.find((x) => x.t === t), carry = has('ball') || has('crate') || has('battery');
  const g = has('bin') && carry ? { k: 'in', t: carry.t, c: null, to: null } : has('pad') && L.goals.every((x) => x.k !== 'stand') ? { k: 'stand', who: '', to: has('pad').c } : carry ? { k: 'in', t: carry.t, c: null, to: null } : { k: 'stand', who: '', to: null };
  return g;
}
$('side').addEventListener('toggle', (e) => { if (e.target.id === 'more') openSet = e.target.open; if (e.target.id === 'hparts') openParts = e.target.open; }, true);
function field(e) {
  const el = e.target, live = e.type === 'input', d = el.dataset;
  if (live !== (el.type === 'text' || el.tagName === 'TEXTAREA')) return; // text saves while typing, the rest once chosen
  const box = el.closest('[data-parts]');
  if (box) return change(() => { const o = box.dataset.parts === 'level' ? L : cur(); o.parts = Object.keys(PARTS).filter((p) => (p === el.value ? el.checked : o.parts.includes(p))); }, null, true);
  if (d.f === 'name') {
    const t = cur(), v = el.value.trim(), bad = nameProblem(v, L.things.filter((o) => o.name && o !== t).map((o) => o.name));
    $('nameerr').textContent = bad ? `${bad} (Still called ${t.name}.)` : '';
    if (!bad) change(() => { L.goals.forEach((g) => { if (g.who === t.name) g.who = v; }); t.name = v; }, 'name' + t.i, true), $('goals').innerHTML = goalPanel();
  } else if (d.f) change(() => { const t = cur(), v = el.value; if (d.f === 'dir' || d.f === 'd') t[d.f] = +v; else if (d.f === 'on' || d.f === 'open') { if (v) t[d.f] = true; else delete t[d.f]; } else if (v) t[d.f] = v; else delete t[d.f]; });
  else if (d.g) {
    const g = L.goals[+el.closest('[data-goal]').dataset.goal];
    change(() => { if (d.g === 'k') { for (const k of Object.keys(g)) delete g[k]; g.k = el.value; Object.assign(g, clean({ ...L, goals: [{ k: el.value }] }).goals[0]); } else g[d.g] = d.g === 'yes' ? !!el.value : d.g === 't' || d.g === 'who' ? el.value : el.value || null; });
  } else if (d.l === 'w' || d.l === 'h') { change(() => resize(d.l === 'w' ? +el.value : L.map[0].length, d.l === 'h' ? +el.value : L.map.length)); drawSide(); }
  else if (d.l === 'sight') change(() => { L.sight = el.checked; }, null, true);
  else if (d.l === 'by' || d.l === 'brief') change(() => { L[d.l] = el.value; }, d.l, true);
  else if (d.l) { const v = Math.max(+el.min, Math.min(+el.max, Math.round(+el.value) || 0)); el.value = v; change(() => { L[d.l] = v; }, null, true); }
}
$('side').addEventListener('input', field); $('side').addEventListener('change', field);
$('title').addEventListener('input', () => change(() => { L.title = $('title').value; }, 'title', true));

// ---------- my levels, sharing, testing
function pop(html) { const c = $('pop').firstElementChild; c.innerHTML = html; $('pop').hidden = false; c.querySelector('button, input')?.focus(); }
function closePop() { $('pop').hidden = true; }
function openLevel(level, key) { L = level; id = key; sel = null; undo = []; redo = []; group = null; first = false; history.replaceState(null, '', '#edit=' + id); draw(); recheck(); closePop(); }
function newLevel() { L = blank(); id = library.newId(); sel = null; undo = []; redo = []; group = null; first = true; history.replaceState(null, '', location.pathname); draw(); recheck(); closePop(); }
let asking = null;
function showMine() {
  const all = library.list();
  pop(`<h2 id="poptitle">My levels</h2><p class="note">Saved in this browser only. Download a level to keep a copy elsewhere.</p>${all.map((e) => `<div class="lv"><b>${esc(e.L.title)}<small>${e.mine ? (e.id === id ? 'open now' : e.L.goals.length ? 'made by you' : 'made by you, no goal yet') : 'by ' + esc(e.L.by || 'a player')}</small></b>${asking === e.id ? `<button data-rm="${esc(e.id)}" class="danger">Delete for good</button><button data-no>Keep</button>` : `<button data-open="${esc(e.id)}">${e.mine ? 'Open' : 'Copy & edit'}</button><button data-ask="${esc(e.id)}" title="Delete" aria-label="Delete ${esc(e.L.title)}">🗑</button>`}</div>`).join('') || '<p>No levels yet.</p>'}
    <div class="btns"><button class="go" data-new>+ New level</button><button data-copy>Duplicate this one</button><button data-file>📂 Open a level file</button><button data-close>Close</button></div><input type="file" id="file" accept=".json,application/json" hidden><p id="poperr" class="bad" role="alert"></p>`);
}
const copyOf = (l) => ({ ...clean(l), title: (l.title + ' (copy)').slice(0, 40) });
const link = async (l) => new URL('index.html', location.href).href.split('#')[0] + '#level=' + await encode(l);
async function showShare() {
  flush();
  const url = await link(L);
  pop(`<h2 id="poptitle">Share “${esc(clean(L).title)}”</h2>${L.goals.length && !win ? '<p class="note">⚠️ You haven’t solved this level yet, so players can’t be sure it is possible, and they get no clues.</p>' : ''}
    <p>Anyone with this link can play it. The whole level is inside the link, so changes you make later need a new one.</p><div class="link"><input id="url" readonly value="${esc(url)}" aria-label="Level link"><button class="go" data-cp>Copy link</button></div>
    <div class="btns"><button data-dl>⬇ Download as a file</button><button data-close>Close</button></div><p id="poperr" class="note" role="status"></p>`);
}
$('pop').addEventListener('click', async (e) => {
  if (e.target === $('pop')) return closePop();
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if ('close' in d) closePop();
  else if ('new' in d) { if (saveTimer) flush(); newLevel(); }
  else if ('copy' in d) { flush(); const k = library.newId(), c = copyOf(L); library.put(k, c, true); openLevel(c, k); }
  else if (d.open) { if (saveTimer) flush(); const l = library.get(d.open); if (l?.mine) openLevel(l.L, l.id); else if (l) { const k = library.newId(), c = copyOf(l.L); library.put(k, c, true); openLevel(c, k); } }
  else if (d.ask) { asking = d.ask; showMine(); } else if ('no' in d) { asking = null; showMine(); }
  else if (d.rm) { asking = null; library.remove(d.rm); if (d.rm === id) { clearTimeout(saveTimer); saveTimer = null; newLevel(); } showMine(); }
  else if ('file' in d) $('file').click();
  else if ('cp' in d) { try { await navigator.clipboard.writeText($('url').value); $('poperr').textContent = '✓ Link copied.'; } catch { $('url').focus(); $('url').select(); $('poperr').textContent = 'Press Ctrl+C (or ⌘C) to copy the selected link.'; } }
  else if ('dl' in d) { const l = clean(L), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(l, null, 1)], { type: 'application/json' })); a.download = (l.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'level') + '.robotmatch.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('poperr').textContent = '✓ Saved to your downloads. Open it from the missions list in the game, or from My levels here.'; }
});
$('pop').addEventListener('change', async (e) => {
  const f = e.target.id === 'file' && e.target.files[0]; if (!f) return;
  try { if (f.size > 100000) throw new LevelError('This file is too big to be a level.'); const l = await decode(await f.text()); if (saveTimer) flush(); const k = library.newId(); library.put(k, l, true); openLevel(l, k); } catch (err) { $('poperr').textContent = err instanceof LevelError ? err.message : 'That file could not be opened.'; }
});
$('mine').addEventListener('click', () => { asking = null; if (saveTimer) flush(); showMine(); });
$('share').addEventListener('click', showShare);
$('undo').addEventListener('click', () => step(undo, redo)); $('redo').addEventListener('click', () => step(redo, undo));
$('test').addEventListener('click', () => { flush(); if (saved) location.href = 'index.html#play=' + encodeURIComponent(id); });
function show(three) { $('plan').hidden = three; $('view3d').hidden = !three; $('t2d').setAttribute('aria-pressed', !three); $('t3d').setAttribute('aria-pressed', three); draw3d(); if (!three) drawGrid(); }
$('t2d').addEventListener('click', () => show(false)); $('t3d').addEventListener('click', () => show(true));
window.addEventListener('resize', () => { if (!$('plan').hidden) drawGrid(); });
// coming back with the browser's back button must show the solution the game just saved
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

const asked = decodeURIComponent((location.hash.match(/^#edit=(.+)$/) || [])[1] || ''), found = asked && library.get(asked);
if (found && found.mine) openLevel(found.L, found.id);
else {
  newLevel();
  // a small room that already works, to change or to clear
  L = clean({ ...blank(), brief: 'Can you bring the ball home?', things: [{ t: 'ball', i: 1, x: 2, y: 1, c: 'red' }, { t: 'bin', i: 2, x: 6, y: 1 }, { t: 'button', i: 3, x: 1, y: 2, c: 'blue', d: 4 }, { t: 'door', i: 4, x: 4, y: 3 }], map: ['....#...', '....#...', '....#...', '........', '....#...', '....#...'], goals: [{ k: 'in', t: 'ball', c: null, to: null }] });
  draw(); recheck();
  if (asked) say('That level isn’t in this browser. Here is a new one.');
}
window.__editor = { get level() { return L; }, get id() { return id; }, get solved() { return win; } };
