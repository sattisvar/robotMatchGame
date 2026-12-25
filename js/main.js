import { World, boot, PARTS, COST, MAX_ENERGY } from './sim.js';
import { LEVELS } from './levels.js';
import { outline } from './nlp.js';
import { View } from './render.js';
import { platform } from './platform.js';
import { fragments, clauses, insertPhrase } from './hints.js';
import { STORY, CHAPTERS, docWin, docLost } from './story.js';
import { DOC_IMG } from './doc-image.js';
import { compile, decode, library, LevelError } from './custom.js';

const $ = (id) => document.getElementById(id);
const DOC = (cls = 'doc') => `<img class="${cls}" src="${DOC_IMG}" alt="Doc, the inventor" width="256" height="256">`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TAG_COLOR = { BOT: '#4dabf7', VERB: '#ff8a3d', NOUN: '#3dd68c', ADJ: '#60a5fa', SUPER: '#60a5fa', CMPADJ: '#60a5fa', ORD: '#f5c518', EDGE: '#f5c518', MORE: '#f5c518', THAN: '#8b93b8', FOREACH: '#a78bfa', VAR: '#ffe08a', DET: '#8b93b8', QUANT: '#f5c518', NUM: '#f5c518', PREP: '#c084fc', DIR: '#2dd4bf', SEP: '#f472b6', PRON: '#f472b6', LOGIC: '#a78bfa', OR: '#a78bfa', SEE: '#ff8a3d', WH: '#fb7185', COND: '#a78bfa', UNK: '#ff6b6b', MACRO: '#f76b15', NAME: '#f76b15', FILLER: '#5f6788', SOCIAL: '#fb7185', PART: '#ff8a3d', NEG: '#ff6b6b' };

// the bonus show opens once the sandbox is reached, or earlier with 75 stars
const SB = LEVELS.findIndex((l) => l.sandbox), BONUS_STARS = 75;
const starSum = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
// the second round opens once every mission of the first one is solved
const roundOne = () => LEVELS.every((l) => l.bonus !== true || save.stars[l.id]);
const isOpen = (i) => (LEVELS[i].bonus === 2 ? !!save.stars[LEVELS[i].id] || roundOne() : i <= save.done || (!!LEVELS[i].bonus && (save.done >= SB || starSum() >= BONUS_STARS)));
const fresh = () => ({ stars: {}, done: 0, name: '', coins: 20, sols: {}, clues: {}, cstars: {} });
let save = fresh();
// electrons: earned by solving missions (and by new, different solutions), spent on clues
const CLUE = 15, SOLUTION = 40, AD = 20, COIN = '⚛';
let runSig = []; // structure of each instruction of this attempt — two attempts with the same structure are the same solution
const botName = () => save.name || 'Bolt';
// mission texts are written with the default name; show the player's own
// a helper robot that shares the player's robot's name gets a spare name on that mission
const SPARE = ['Rivet', 'Cog'];
let alias = {};
const nm = (s) => Object.entries(alias).reduce((t, [a, b]) => t.replace(new RegExp('\\b' + a + '\\b', 'g'), b), s).replace(/\bBolt\b/g, botName());
const persist = () => platform.store('bolt-save', JSON.stringify(save));

const view = new View($('view'));
// a player-made level being played: { id, L, mine, kept }; li stays on the last mission
let custom = null, typed = [];
// player-made levels are not part of the portal version: there is no editor page next to it
const MAKER = !document.documentElement.hasAttribute('data-portal');
const starsOf = () => (custom ? save.cstars : save.stars);
let level, li = 0, world, brain, busy = false, won = false, speed = 1, bubbleTimer, playing = false, warned = false;
const setPlaying = (on) => { if (on !== playing) { playing = on; if (on) platform.gameplayStart(); else platform.gameplayStop(); } };
const history = []; let hpos = 0;
let heard = []; // what helper robots made of the messages they were sent

function log(text, kind, who) {
  const d = document.createElement('div');
  if (kind.startsWith('radio:')) { text = `📡 ${who || world.robot.name} → ${kind.slice(6)}: “${text}”`; kind = 'radio'; who = null; }
  d.className = 'msg ' + kind + (who ? ' other' : ''); d.textContent = (who ? who + ': ' : '') + (kind === 'speech' ? '🔊 ' : kind === 'error' ? '⚠️ ' : kind === 'ask' ? '❓ ' : '') + text;
  $('log').append(d); $('log').scrollTop = 1e9;
}
function bubble(text, kind) {
  const b = $('bubble');
  b.textContent = text; b.className = kind; b.hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => { b.hidden = true; }, Math.min(9000, 2500 + text.length * 45));
}
(function follow() { if (!$('bubble').hidden && view.robot) { const p = view.headScreen(); const hw = $('bubble').offsetWidth / 2 + 6; $('bubble').style.left = Math.max(hw, Math.min(p.x, $('stage').clientWidth - hw)) + 'px'; $('bubble').style.top = Math.max(60, p.y) + 'px'; } requestAnimationFrame(follow); })();

function availableParts() { if (custom) return level.parts; return LEVELS.slice(0, li + 1).flatMap((l) => l.part).concat(level.sandbox ? Object.keys(PARTS) : []).filter((p, i, a) => a.indexOf(p) === i); }

function load(i) {
  custom = typeof i === 'object' ? i : null;
  if (!custom) li = Math.max(0, Math.min(LEVELS.length - 1, i));
  if (!custom && location.hash) window.history.replaceState(null, '', location.pathname + location.search);
  typed = [];
  $('prev').disabled = $('next').disabled = !!custom;
  level = custom ? compile(custom.L, custom.id) : LEVELS[li]; won = false; busy = false;
  alias = {};
  const helpers = Object.values(level.legend).filter((d) => d.type === 'robot').map((d) => d.name);
  for (const h of helpers) if (h.toLowerCase() === botName().toLowerCase()) alias[h] = SPARE.find((s) => !helpers.includes(s));
  world = new World({ ...level, alias });
  for (const p of availableParts()) if (!level.part.includes(p)) world.parts.add(p);
  world.update(); // first look: what the camera sees from the start is known right away
  world.robot.name = botName();
  const helper = (b) => (b && b !== world.robot ? b.name : null);
  brain = boot(world, {
    say: (t, k, b) => { log(t, k, helper(b)); if (!helper(b) && !k.startsWith('radio') && (k !== 'info' || t.length < 90)) bubble(t, k); },
    trace: (t, b) => traces.push(helper(b) ? `${b.name} · ${t}` : t),
    tick: (ms) => new Promise((r) => setTimeout(r, ms)),
    event: (n, d, b) => view.event(n, d, b),
    energy: (e) => { renderGoal(); if (e > 0 && e < 20 && !warned) { warned = true; log('🪫 Energy is getting low — find a battery and charge!', 'sys'); } if (e >= 20) warned = false; },
    parsed: (p, b) => { if (helper(b)) { heard.push({ name: b.name, p }); return; } lastParse = p; traces = []; heard = []; if (p.ok) runSig.push(outline(p.actions).join(';')); renderBrain(); },
    beforeRun: () => { if (brain.stats.commands === 1 && level.onFirstCommand) { level.onFirstCommand(world); log('⚡ The lamp flickers…', 'sys'); } },
  });
  brain.speed = speed;
  $('botname').textContent = botName(); $('input').placeholder = `Tell ${botName()} what to do…`;
  view.load(world);
  $('log').innerHTML = ''; $('win').hidden = true; $('levels').hidden = true; $('bubble').hidden = true;
  $('levelbtn').textContent = `${custom ? '✏️' : level.sandbox ? '∞' : level.bonus ? '★ Bonus' : li + 1 + '/' + SB}${custom ? '' : ' ·'} ${level.title} ▾`;
  const [chapter, brief] = custom ? [`Made by ${level.by || 'a player'}`, level.brief || `${level.goalText}. That’s all the note says!`] : STORY[level.id];
  const says = `<div><small class="chapter">${esc(custom ? chapter : CHAPTERS[chapter])}</small><h3>${esc(level.title)}</h3><p>${esc(nm(brief))}</p></div>`;
  $('mission').innerHTML = DOC() + says; $('docsay').innerHTML = says; $('docbtn').innerHTML = DOC();
  // a restart keeps the message folded: it has just been read
  foldDoc(foldedOn === level.id);
  openDrawer(null);
  runSig = [];
  renderHints();
  lastParse = null; traces = []; heard = [];
  renderGoal(); renderInstall(); renderShop(); renderBrain();
  log(level.part.length ? `New part${level.part.length > 1 ? 's' : ''} delivered! Install ${level.part.length > 1 ? 'them' : 'it'} to continue.` : 'Type an instruction in plain English.', 'sys');
}
// Doc's message is open when a mission starts and folds into her portrait on the first instruction
let foldedOn = null;
function foldDoc(folded) {
  foldedOn = folded ? level.id : null;
  $('mission').hidden = folded; $('docbtn').hidden = !folded;
  docSay(false);
  $('log').scrollTop = $('log').scrollHeight;
}
function docSay(open) { $('docsay').hidden = !open; $('docbtn').setAttribute('aria-expanded', open); }
// Mission 5 onward: the suggestions are cut into phrases to assemble. Clues and solutions cost electrons.
function renderHints() {
  const frag = custom || (li >= 4 && !level.sandbox), tier = save.clues[level.id] || 0;
  const chip = (t, cls) => `<button type="button" class="${cls}">${esc(t)}</button>`;
  let html = '';
  if (!frag) html = level.hints.map((h) => chip(nm(h), 'whole')).join('');
  else {
    const sol = (typeof level.sol === 'function' ? level.sol(world) : level.sol).map(nm);
    if (tier >= 2) html += sol.map((s, i) => chip(s, 'whole paid')).join('');
    else if (tier === 1) html += clauses(sol, level.id).map((c) => chip(c, 'part paid')).join('');
    html += fragments(level.hints.map(nm), level.id).map((f) => chip(f, 'part')).join('');
  }
  $('hints').innerHTML = html; $('hints').scrollTop = 0;
  renderWallet();
}
// Electron chip in the corner of the 3D view; the bulb opens the help menu (clue, solution, ad).
let helpOpen = false;
function renderWallet() {
  const frag = custom ? level.sol.length > 0 : li >= 4 && !level.sandbox, tier = save.clues[level.id] || 0, solCost = SOLUTION - tier * CLUE;
  const item = (buy, icon, title, text, price, off) => `<button type="button" data-buy="${buy}" ${off ? 'disabled' : ''}><i>${icon}</i><span><b>${title}</b><small>${text}</small></span><em>${price}</em></button>`;
  const items = (tier < 1 ? item(1, '💡', 'Clue', 'The pieces of a working answer, as chips. The order is up to you.', `${CLUE} ${COIN}`, save.coins < CLUE) : '')
    + (tier < 2 ? item(2, '🔑', 'Solution', 'A working answer, in order.', `${solCost} ${COIN}`, save.coins < solCost) : '')
    + (platform.active ? item('ad', '🎬', 'Watch an ad', 'Get free electrons.', `+${AD} ${COIN}`, false) : '');
  if (!frag || !items) helpOpen = false;
  $('wallet').innerHTML = `<span class="coins" title="Electrons — earned by solving missions">${COIN} <b>${save.coins}</b></span>`
    + (frag && items ? `<button type="button" id="helpbtn" class="${helpOpen ? 'on' : ''}" title="Stuck? Buy a clue or the solution" aria-expanded="${helpOpen}">💡</button>` : '')
    + (helpOpen ? `<div class="helpmenu"><h3>Stuck?</h3>${items}<p>Solve missions to earn electrons. A new, different solution pays again.</p></div>` : '');
}
async function buy(what) {
  if (what === 'ad') {
    if (await platform.rewarded()) { save.coins += AD; log(`${COIN} +${AD} electrons. Thanks for watching!`, 'sys'); } else log('No ad available right now — try again later.', 'sys');
  } else {
    const tier = +what, cost = tier === 2 ? SOLUTION - (save.clues[level.id] || 0) * CLUE : CLUE; // a clue already paid for counts towards the solution
    if (save.coins < cost || (save.clues[level.id] || 0) >= tier) return;
    save.coins -= cost; save.clues[level.id] = tier;
    log(tier === 2 ? `🔑 Solution bought for ${cost} ${COIN}: the highlighted chips are a working answer, in order.` : `💡 Clue bought for ${cost} ${COIN}: the highlighted chips are the pieces of a working answer — the order is up to you.`, 'sys');
  }
  persist(); renderHints();
}
function renderGoal() {
  const stars = starsOf()[level.id];
  $('goal').innerHTML = `<span class="pill">🎯 <b>${esc(nm(level.goalText))}</b></span>` + (level.sandbox ? '' : `<span class="pill">Instructions: <b>${brain.stats.commands}</b> · par ${level.par}</span>`) + (stars ? `<span class="pill">${'★'.repeat(stars)}</span>` : '')
    + (world.robot.energy == null ? '' : `<span class="pill energy${world.robot.energy < 20 ? ' low' : ''}${world.robot.energy < 15 ? ' critical' : ''}" style="animation-delay:-${Date.now() % 900}ms">⚡ <b>${world.robot.energy}</b> / ${MAX_ENERGY} kWh <i><u style="width:${world.robot.energy}%"></u></i></span>`);
}
function renderInstall() {
  const todo = level.part.filter((p) => !world.parts.has(p));
  $('install').hidden = !todo.length;
  $('install').innerHTML = todo.map((p) => `<button data-p="${p}">${PARTS[p].icon} Install ${PARTS[p].name}<small>${esc(PARTS[p].desc)}</small></button>`).join('');
}
function install(p, on = true) {
  if (on) world.parts.add(p); else world.parts.delete(p);
  world.update();
  view.syncParts(); view.event(on ? 'happy' : 'sad');
  log(on ? `${PARTS[p].icon} ${PARTS[p].name} installed. ${PARTS[p].desc} Try: ${PARTS[p].try}` : `${PARTS[p].icon} ${PARTS[p].name} removed.`, 'sys');
  renderInstall(); renderShop();
  if (on && $('mission').hidden) focusInput(); // while Doc's message is open, let the player read it first
}
function renderShop() {
  const avail = availableParts();
  $('shop').innerHTML = `<div class="stage-h">${esc(botName())}'s parts — switch one off to see what breaks</div>` + Object.entries(PARTS).map(([k, p]) => {
    const st = !avail.includes(k) ? 'locked' : world.parts.has(k) ? 'on' : 'off';
    return `<div class="part ${st}"><span class="ic">${p.icon}</span><div><b>${p.name} <span>· ${p.kind === 'chip' ? 'language chip' : 'body part'}</span></b><span>${esc(p.desc)}</span></div>${st === 'locked' ? '<span>🔒</span>' : `<button data-p="${k}">${st === 'on' ? '● On' : 'Install'}</button>`}</div>`;
  }).join('') + world.others.map((b) => `<div class="stage-h">📡 ${esc(b.name)} — helper robot (its parts are fixed)</div><div class="costs">${[...b.parts].map((k) => `${PARTS[k].icon} ${PARTS[k].name}`).join(' · ')}</div>`).join('') + (world.robot.energy == null ? '' : `<div class="stage-h">Energy price list (kWh) — tank holds ${MAX_ENERGY}</div><div class="costs">step ${COST.step} · step carrying a crate ${COST.heavyStep} · turn ${COST.turn} · lift ${COST.pick} (crate ${COST.pickCrate}) · put down ${COST.drop} · speak ${COST.speak} · press ${COST.press} · lamp ${COST.lamp} · paint ${COST.paint} · dance ${COST.dance}</div>`);
}
let lastParse = null, traces = [];
const tokRow = (p) => p.tokens.map((t, i) => `<span class="tok${p.at === i || t.tag === 'UNK' ? ' bad' : ''}" style="--c:${TAG_COLOR[t.tag] || '#888'}">${typeof t.fixedFrom === 'string' ? `<s>${esc(t.fixedFrom)}</s>` : ''}${esc(t.text)}<small>${t.tag}</small></span>`).join('');
function renderBrain() {
  const p = lastParse;
  if (!p) { $('brain').innerHTML = `<div class="empty">Send an instruction to watch ${esc(botName())}’s language pipeline: tokens → word classes → sentence structure → references.</div>`; return; }
  const toks = tokRow(p);
  const notes = [...p.notes, ...traces];
  $('brain').innerHTML = `<div class="stage-h">1 · Tokens &amp; word classes</div><div class="toks">${toks}</div>`
    + (p.ok ? `<div class="stage-h">2 · Structure (what ${esc(botName())} thinks you mean)</div><pre>${esc(outline(p.actions).join('\n'))}</pre>` : `<div class="stage-h">2 · Structure</div><pre style="color:#ffb4b4">✗ ${esc(p.error)}</pre>`)
    + heard.map((h) => `<div class="stage-h">📡 What ${esc(h.name)} understood</div><div class="toks">${tokRow(h.p)}</div>` + (h.p.ok ? `<pre>${esc(outline(h.p.actions).join('\n'))}</pre>` : `<pre style="color:#ffb4b4">✗ ${esc(h.p.error)}</pre>`)).join('')
    + (notes.length ? `<div class="stage-h">3 · Reasoning trace</div><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '')
    + (p.needs && p.needs.size ? `<div class="stage-h">Modules used</div><div>${[...p.needs.keys()].map((k) => `${PARTS[k].icon} ${PARTS[k].name}`).join(' · ')}</div>` : '');
}

async function submit(text) {
  text = text.trim();
  if (!text || busy) return;
  if (level.part.some((p) => !world.parts.has(p)) && world.parts.size === 0) { log(`Install the new part first — ${botName()} is just a box right now!`, 'sys'); return; }
  busy = true; $('form').classList.add('busy');
  history.push(text); hpos = history.length;
  foldDoc(true);
  log(text, 'you');
  setPlaying(true);
  const e0 = world.robot.energy;
  const list = typed, n0 = brain.stats.commands, m0 = brain.stats.clarified;
  try { const res = await brain.command(text); if (res !== 'error' || brain.stats.commands > n0 || brain.stats.clarified > m0) list.push(text); } catch (e) { console.error(e); log('Internal robot fault: ' + e.message, 'error'); }
  if (e0 != null && world.robot.energy !== e0) traces.push(`Energy: ${e0} → ${world.robot.energy} kWh`);
  renderBrain(); renderGoal();
  busy = false; $('form').classList.remove('busy');
  if (!won && !level.sandbox && level.goal(world, brain.stats)) win();
  else if (brain.dead) shutdown();
}
function win() {
  won = true;
  const n = brain.stats.commands;
  // the third star is for solving the mission with the part it introduces
  const idle = (level.must || level.part).filter((m) => !brain.stats.used.has(m));
  const stars = Math.min(n <= level.par ? 3 : n <= level.par + 2 ? 2 : 1, idle.length ? 2 : 3);
  const tip = n > level.par ? 'Richer sentences need fewer instructions — try again for 3 stars!'
    : idle.length ? `Solved without the new ${idle.map((m) => PARTS[m].icon + ' ' + PARTS[m].name).join(' and ')} — the third star is for using ${idle.length > 1 ? 'them' : 'it'}. Try “${PARTS[idle[0]].try}”.` : 'Perfectly phrased.';
  starsOf()[level.id] = Math.max(starsOf()[level.id] || 0, stars);
  if (custom) return winCustom(n, stars);
  save.done = Math.max(save.done, li + 1);
  // electrons: a first clear pays most; later only a solution with a different structure pays, up to three per mission
  const sig = runSig.join('|'), known = save.sols[level.id] || (save.sols[level.id] = []);
  let gain = 0, why;
  if (!known.length) { gain = 10 + 5 * stars; why = 'first clear'; }
  else if (known.includes(sig)) why = 'You already used this solution here — a different one earns electrons again.';
  else if (known.length >= 3) why = 'This mission has paid out all its electrons.';
  else if (stars < 2) why = 'A new solution — but only tidy ones (2★ or better) earn electrons.';
  else { gain = 8; why = 'a new, different solution'; }
  if (gain || (!known.includes(sig) && known.length < 3 && stars >= 2)) known.push(sig);
  save.coins += gain;
  persist(); renderHints();
  view.event('win');
  if (level.reveal) log('🔧 ' + nm(level.reveal), 'sys');
  setPlaying(false); platform.happytime();
  const next = LEVELS[li + 1] && isOpen(li + 1) ? LEVELS[li + 1] : null;
  $('win').innerHTML = `<div class="card"><h2>Mission complete!</h2><div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div>
    <p class="docsays">${DOC('doc small')}<span>“${esc(nm(docWin(level.id, stars)))}”</span></p>
    <p>${n} instruction${n === 1 ? '' : 's'} (par ${level.par}). ${esc(tip)}</p>
    <p class="gain">${gain ? `<b>+${gain} ${COIN}</b> for ${why} · you have ${save.coins} ${COIN}` : esc(why)}</p>
    ${next ? `<p>Next: <b>${esc(next.title)}</b>${next.part.length ? ' — new part: ' + next.part.map((p) => PARTS[p].icon + ' ' + PARTS[p].name).join(' + ') : ''}</p>` : ''}
    <button id="again">↺ Replay</button><button id="keep">Keep playing here</button>${next ? '<button class="primary" id="go">Next mission →</button>' : ''}</div>`;
  $('win').hidden = false; renderGoal();
}
// a player-made level: no electrons and no mission progress — but the author's own win becomes the level's solution
function winCustom(n, stars) {
  persist();
  let note = '';
  const own = custom.mine && library.get(custom.id);
  if (own && (!own.L.sol.length || n < own.L.par)) {
    // written down with the default names, so it works whatever the next player's robot is called
    const back = (t) => Object.entries(alias).reduce((s, [a, b]) => s.replace(new RegExp(`\\b${b}\\b`, 'gi'), a), world.plain(t).replace(new RegExp(`\\b${world.key(world.robot)}\\b`, 'gi'), 'Bolt'));
    custom.L = { ...own.L, sol: typed.map(back), par: Math.min(n, 20) };
    library.put(custom.id, custom.L, true);
    // the best answer so far sets the par, so it earns all the stars
    level.par = custom.L.par; stars = save.cstars[level.id] = 3; persist();
    note = `Your solution is saved with the level, and par is now ${n}.`;
  }
  view.event('win'); setPlaying(false); platform.happytime();
  $('win').innerHTML = `<div class="card"><h2>Level complete!</h2><div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div>
    <p class="docsays">${DOC('doc small')}<span>“${esc(nm(docWin(level.id, stars)))}”</span></p>
    <p>${n} instruction${n === 1 ? '' : 's'} (par ${custom.L.par}). ${esc(note)}</p>
    <button id="again">↺ Replay</button>${custom.mine ? `<a class="btn primary" href="editor.html#edit=${encodeURIComponent(custom.id)}">✏️ Back to the editor</a>` : `<button id="keeplv" ${custom.kept ? 'disabled' : ''}>${custom.kept ? '✓ In your levels' : '💾 Keep this level'}</button>`}<button id="missions"${custom.mine ? '' : ' class="primary"'}>All missions</button></div>`;
  $('win').hidden = false; renderGoal();
}
function keepLevel() {
  if (!library.put(custom.id, custom.L, false)) return log('This browser refused to save the level (storage is full or switched off).', 'error');
  custom.kept = true; log(`💾 “${custom.L.title}” is in your levels now. Open it from the missions list.`, 'sys');
}
// the same shared level always gets the same id, so its stars are found again
const codeId = (L) => { let h = 5381; for (const ch of JSON.stringify([L.title, L.by, L.map, L.start, L.things, L.goals])) h = (Math.imul(h, 33) ^ ch.codePointAt(0)) >>> 0; return 's' + h.toString(36); };
const fromLibrary = (e) => ({ id: e.id, L: e.L, mine: e.mine, kept: true });
async function openShared(input) {
  const L = await decode(input), id = codeId(L);
  load({ id, L, mine: false, kept: !!library.get(id) });
}
// #level=… is a shared level, #play=… one of my own; returns false when the address asks for neither
let notice = ''; // why a link didn't open; said again after a newcomer has named the robot
async function openAddress() {
  if (!MAKER) return false;
  const h = location.hash;
  try {
    if (h.startsWith('#level=')) { await openShared(h); return true; }
    if (h.startsWith('#play=')) { const e = library.get(decodeURIComponent(h.slice(6))); if (!e) throw new LevelError('That level isn’t in this browser any more.'); load(fromLibrary(e)); return true; }
  } catch (e) { load(Math.min(save.done, SB)); notice = e instanceof LevelError ? e.message : 'That level could not be opened.'; log(notice, 'error'); return true; }
  return false;
}
async function nextMission() {
  if (busy) return;
  // natural break between missions: the portal may show an ad here (never before the first two missions)
  if (platform.active && li >= 2) { busy = true; await platform.adBreak(); busy = false; }
  load(li + 1);
}
function shutdown() {
  view.dead = true; setPlaying(false);
  $('win').innerHTML = `<div class="card"><h2>🪫 Out of energy</h2><p class="docsays">${DOC('doc small')}<span>“${esc(docLost(level.id))}”</span></p><p>${esc(botName())} ran its battery down to zero and shut off. Plan a charge before the tank is empty — a step costs ${COST.step} kWh, lifting ${COST.pick}–${COST.pickCrate}, painting ${COST.paint}.</p><button class="primary" id="again">↺ Try again</button></div>`;
  $('win').hidden = false;
}
function makerList() {
  const own = library.list();
  return `<h3 class="made" id="made">Player-made levels</h3>${custom && custom.mine ? `<a class="btn" href="editor.html#edit=${encodeURIComponent(custom.id)}">✏️ Edit “${esc(custom.L.title)}”</a>` : ''}${custom && !custom.kept ? `<button id="keeplv">💾 Keep “${esc(custom.L.title)}”</button>` : ''}
    <div class="lvlgrid">${own.map((e) => `<button data-c="${esc(e.id)}">✏️ ${esc(e.L.title)}<small>${save.cstars['custom:' + e.id] ? '★'.repeat(save.cstars['custom:' + e.id]) : e.mine ? 'made by you' : 'by ' + esc(e.L.by || 'a player')}</small></button>`).join('')}</div>
    <p><a class="btn" href="editor.html">✏️ Create a level</a> <button id="openlv" aria-expanded="false">📂 Open a level</button></p>
    <form id="openform" hidden><label for="opentext">Paste a level link, or choose a level file</label><input id="opentext" autocomplete="off" spellcheck="false" placeholder="https://…#level=…"><div><button class="primary">Open</button> <input type="file" id="openfile" accept=".json,application/json" aria-label="Level file"></div><p id="openerr" role="alert"></p></form>`;
}
async function tryOpen(get) { try { if (busy) return; await openShared(await get()); } catch (e) { const o = $('openerr'); if (o) o.textContent = e instanceof LevelError ? e.message : 'That level could not be opened.'; } }
function showLevels() {
  $('levels').innerHTML = `<div class="card"><h2>Missions</h2>${MAKER ? '<button id="tomade">✏️ Player-made levels ↓</button>' : ''}<div class="lvlgrid">${LEVELS.map((l, i) => `<button data-i="${i}" ${isOpen(i) ? '' : 'disabled'}>${l.sandbox ? '∞' : l.bonus ? '★ Bonus' : i + 1}. ${esc(l.title)}<small>${l.sandbox ? (isOpen(i) ? 'free play' : '🔒') : save.stars[l.id] ? '★'.repeat(save.stars[l.id]) : !isOpen(i) ? (l.bonus === 2 ? '🔒 solve the first four bonus missions' : l.bonus ? `🔒 finish the missions or reach ${BONUS_STARS} ★` : '🔒') : '—'}</small></button>`).join('')}</div>${MAKER ? makerList() : ''}<button class="primary" id="closelv">Close</button><button class="wipe" id="wipe">Erase all progress…</button></div>`;
  $('levels').hidden = false;
}
// Wiping the save takes three deliberate steps: a small link, a warning that lists what goes, and typing a word.
function showWipe() {
  const stars = Object.values(save.stars).reduce((a, b) => a + b, 0), n = Object.keys(save.stars).length;
  $('levels').innerHTML = `<div class="card danger"><h2>⚠️ Erase all progress?</h2>
    <p>This <b>cannot be undone</b>. You will lose:</p>
    <ul class="losses"><li>${n} solved mission${n === 1 ? '' : 's'} and ${stars} ★</li><li>${save.coins} ${COIN} electrons</li><li>every clue and solution you bought</li><li>your robot’s name, <b>${esc(botName())}</b></li></ul>${MAKER && library.list().length ? '<p>Player-made levels are kept.</p>' : ''}
    <p>The game goes back to mission 1. To confirm, type <b>ERASE</b> below.</p>
    <input id="wipeword" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="type ERASE">
    <div><button class="primary" id="wipeno">Keep my progress</button><button class="wipe go" id="wipeyes" disabled>Erase everything</button></div></div>`;
  $('wipeword').addEventListener('input', (e) => { $('wipeyes').disabled = e.target.value.trim().toUpperCase() !== 'ERASE'; });
}
function wipe() {
  save = fresh(); persist();
  $('levels').hidden = true; load(0); askName();
}

// Doc makes room as soon as the player gets going: a tap on her message, the message field, or moving the camera
const makeRoom = () => { if (!$('mission').hidden) foldDoc(true); };
$('mission').addEventListener('click', makeRoom);
for (const ev of ['focus', 'click', 'input']) $('input').addEventListener(ev, makeRoom);
$('view').addEventListener('pointermove', (e) => { if (e.buttons) makeRoom(); });
$('view').addEventListener('wheel', makeRoom, { passive: true });
document.addEventListener('click', (e) => { docSay(!!e.target.closest('#docbtn') && $('docsay').hidden); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') docSay(false); });
$('form').addEventListener('submit', (e) => { e.preventDefault(); const v = $('input').value; $('input').value = ''; submit(v); });
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && hpos > 0) { $('input').value = history[--hpos]; e.preventDefault(); }
  else if (e.key === 'ArrowDown') { hpos = Math.min(history.length, hpos + 1); $('input').value = history[hpos] || ''; }
});
$('clear').addEventListener('click', () => { $('input').value = ''; focusInput(); });
// on touch screens focusing the field opens the keyboard, so only the player does that
const focusInput = () => { if (!matchMedia('(hover: none), (pointer: coarse)').matches) $('input').focus(); };
// pressing a chip or ✕ must not take the focus, and the cursor, away from the field
for (const id of ['hints', 'clear']) $(id).addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
$('hints').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const inp = $('input'), t = b.textContent;
  const typing = document.activeElement === inp, all = inp.value.length;
  // a whole sentence replaces the input; a phrase goes in at the cursor, or at the end when the field isn't in use
  const r = b.classList.contains('whole') ? { text: t, caret: t.length } : insertPhrase(inp.value, typing ? inp.selectionStart : all, typing ? inp.selectionEnd : all, t);
  inp.value = r.text;
  makeRoom();
  focusInput();
  if (document.activeElement === inp) inp.setSelectionRange(r.caret, r.caret); else inp.scrollLeft = inp.scrollWidth;
});
$('wallet').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'helpbtn') { helpOpen = !helpOpen; renderWallet(); } else if (b.dataset.buy && !b.disabled) { helpOpen = false; buy(b.dataset.buy); }
});
document.addEventListener('pointerdown', (e) => { if (helpOpen && !e.target.closest('#wallet')) { helpOpen = false; renderWallet(); } });
$('install').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) install(b.dataset.p); });
$('shop').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !busy) install(b.dataset.p, !world.parts.has(b.dataset.p)); });
$('win').addEventListener('click', (e) => { if (e.target.id === 'go') nextMission(); else if (e.target.id === 'again') load(custom || li); else if (e.target.id === 'missions') showLevels(); else if (e.target.id === 'keeplv') { keepLevel(); if (custom.kept) { e.target.disabled = true; e.target.textContent = '✓ In your levels'; } } else if (e.target.id === 'keep') $('win').hidden = true; });
$('levels').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'closelv') $('levels').hidden = true; else if (b.id === 'wipe') showWipe(); else if (b.id === 'wipeno') showLevels(); else if (b.id === 'wipeyes') { if (!b.disabled) wipe(); }
  else if (b.id === 'tomade') $('made').scrollIntoView({ behavior: 'smooth' });
  else if (b.id === 'openlv') { const f = $('openform'); f.hidden = !f.hidden; b.setAttribute('aria-expanded', !f.hidden); if (!f.hidden) f.scrollIntoView({ block: 'nearest' }); }
  else if (b.id === 'keeplv') { keepLevel(); showLevels(); }
  else if (b.dataset.c) { const l = library.get(b.dataset.c); if (l) load(fromLibrary(l)); }
  else if (b.dataset.i) load(+b.dataset.i); });
$('levels').addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'openform') tryOpen(() => $('opentext').value); });
$('levels').addEventListener('change', (e) => { if (e.target.id === 'openfile' && e.target.files[0]) tryOpen(() => { if (e.target.files[0].size > 100000) throw new LevelError('This file is too big to be a level.'); return e.target.files[0].text(); }); });
window.addEventListener('hashchange', () => { if (!busy) openAddress(); });
function askName() {
  $('nameinput').value = save.name || '';
  $('naming').hidden = false;
  $('nameinput').focus();
}
$('nameform').addEventListener('submit', (e) => {
  e.preventDefault();
  // letters, digits, spaces and a few marks only; empty keeps the default
  save.name = $('nameinput').value.replace(/[^\p{L}\p{N} '\-]/gu, '').trim().slice(0, 16);
  save.named = true; // the name is chosen once; only erasing all progress asks again
  persist();
  $('naming').hidden = true;
  if (!busy) load(custom || li); // the field is not focused here, so Doc's first message stays open
  if (notice) log(notice, 'error');
  notice = '';
});
$('levelbtn').addEventListener('click', showLevels);
$('prev').addEventListener('click', () => { if (!busy && !custom && li > 0) load(li - 1); });
$('next').addEventListener('click', () => { if (!busy && !custom && li < LEVELS.length - 1 && isOpen(li + 1)) load(li + 1); });
$('reset').addEventListener('click', () => { if (!busy) load(custom || li); });
$('speed').addEventListener('click', () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; brain.speed = speed; $('speed').textContent = speed + '×'; });
// Brain view and Workshop live in a drawer over the 3D view, opened by the two icons under the electrons
function openDrawer(tab) {
  $('drawer').hidden = !tab;
  if (tab) { $('brain').hidden = tab !== 'brain'; $('shop').hidden = tab !== 'shop'; $('dtitle').textContent = tab === 'brain' ? '🧠 Brain view' : '🔧 Workshop'; }
  document.querySelectorAll('#tools button').forEach((x) => { const on = x.dataset.tab === tab; x.classList.toggle('on', on); x.setAttribute('aria-expanded', on); });
}
document.addEventListener('click', (e) => {
  const path = e.composedPath(), icon = path.find((x) => x.dataset && x.dataset.tab);
  if (icon) return openDrawer(icon.classList.contains('on') ? null : icon.dataset.tab);
  // it stays open while the player types and sends, so the brain can be watched at work
  if (path.includes($('dclose')) || !path.some((x) => x.id === 'drawer' || x.id === 'form' || x.id === 'hints')) openDrawer(null);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openDrawer(null); });

window.__bolt = { submit, load, get world() { return world; }, get brain() { return brain; }, install, get busy() { return busy; } };
platform.init().then(async () => {
  try { save = { ...save, ...JSON.parse(platform.load('bolt-save') || '{}') }; } catch { /* no save yet */ }
  if (!(await openAddress())) load(Math.min(save.done, SB));
  platform.loadingStop();
  if (!('named' in save)) askName();
});
