import { World, boot, PARTS, COST, MAX_ENERGY } from './sim.js';
import { LEVELS } from './levels.js';
import { outline } from './nlp.js';
import { View } from './render.js';
import { platform } from './platform.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TAG_COLOR = { BOT: '#4dabf7', VERB: '#ff8a3d', NOUN: '#3dd68c', ADJ: '#60a5fa', SUPER: '#60a5fa', DET: '#8b93b8', QUANT: '#f5c518', NUM: '#f5c518', PREP: '#c084fc', DIR: '#2dd4bf', SEP: '#f472b6', PRON: '#f472b6', LOGIC: '#a78bfa', WH: '#fb7185', COND: '#a78bfa', UNK: '#ff6b6b', MACRO: '#f76b15', NAME: '#f76b15', FILLER: '#5f6788', SOCIAL: '#fb7185', PART: '#ff8a3d', NEG: '#ff6b6b' };

let save = { stars: {}, done: 0, name: '' };
const botName = () => save.name || 'Bolt';
// mission texts are written with the default name; show the player's own
// a helper robot that shares the player's robot's name gets a spare name on that mission
const SPARE = ['Rivet', 'Cog'];
let alias = {};
const nm = (s) => Object.entries(alias).reduce((t, [a, b]) => t.replace(new RegExp('\\b' + a + '\\b', 'g'), b), s).replace(/\bBolt\b/g, botName());
const persist = () => platform.store('bolt-save', JSON.stringify(save));

const view = new View($('view'));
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

function availableParts() { return LEVELS.slice(0, li + 1).flatMap((l) => l.part).concat(level.sandbox ? Object.keys(PARTS) : []).filter((p, i, a) => a.indexOf(p) === i); }

function load(i) {
  li = Math.max(0, Math.min(LEVELS.length - 1, i));
  level = LEVELS[li]; won = false; busy = false;
  alias = {};
  const helpers = Object.values(level.legend).filter((d) => d.type === 'robot').map((d) => d.name);
  for (const h of helpers) if (h.toLowerCase() === botName().toLowerCase()) alias[h] = SPARE.find((s) => !helpers.includes(s));
  world = new World({ ...level, alias });
  for (const p of availableParts()) if (!level.part.includes(p)) world.parts.add(p);
  world.robot.name = botName();
  const helper = (b) => (b && b !== world.robot ? b.name : null);
  brain = boot(world, {
    say: (t, k, b) => { log(t, k, helper(b)); if (!helper(b) && !k.startsWith('radio') && (k !== 'info' || t.length < 90)) bubble(t, k); },
    trace: (t, b) => traces.push(helper(b) ? `${b.name} · ${t}` : t),
    tick: (ms) => new Promise((r) => setTimeout(r, ms)),
    event: (n, d, b) => view.event(n, d, b),
    energy: (e) => { renderGoal(); if (e > 0 && e < 20 && !warned) { warned = true; log('🪫 Energy is getting low — find a battery and charge!', 'sys'); } if (e >= 20) warned = false; },
    parsed: (p, b) => { if (helper(b)) { heard.push({ name: b.name, p }); return; } lastParse = p; traces = []; heard = []; renderBrain(); },
    beforeRun: () => { if (brain.stats.commands === 1 && level.onFirstCommand) { level.onFirstCommand(world); log('⚡ The lamp flickers…', 'sys'); } },
  });
  brain.speed = speed;
  $('botname').textContent = botName(); $('input').placeholder = `Tell ${botName()} what to do…`;
  view.load(world);
  $('log').innerHTML = ''; $('win').hidden = true; $('levels').hidden = true; $('bubble').hidden = true;
  $('levelbtn').textContent = `${level.sandbox ? '∞' : li + 1 + '/' + (LEVELS.length - 1)} · ${level.title} ▾`;
  $('mission').innerHTML = `<h3>${esc(level.title)}</h3><p>${esc(nm(level.brief))}</p>`;
  $('hints').innerHTML = level.hints.map((h) => `<button type="button">${esc(nm(h))}</button>`).join('');
  lastParse = null; traces = []; heard = [];
  renderGoal(); renderInstall(); renderShop(); renderBrain();
  log(level.part.length ? `New part${level.part.length > 1 ? 's' : ''} delivered! Install ${level.part.length > 1 ? 'them' : 'it'} to continue.` : 'Type an instruction in plain English.', 'sys');
}
function renderGoal() {
  const stars = save.stars[level.id];
  $('goal').innerHTML = `<span class="pill">🎯 <b>${esc(nm(level.goalText))}</b></span>` + (level.sandbox ? '' : `<span class="pill">Instructions: <b>${brain.stats.commands}</b> · par ${level.par}</span>`) + (stars ? `<span class="pill">${'★'.repeat(stars)}</span>` : '')
    + (world.robot.energy == null ? '' : `<span class="pill energy${world.robot.energy < 20 ? ' low' : ''}">⚡ <b>${world.robot.energy}</b> / ${MAX_ENERGY} kWh <i><u style="width:${world.robot.energy}%"></u></i></span>`);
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
  if (on) $('input').focus();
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
  log(text, 'you');
  setPlaying(true);
  const e0 = world.robot.energy;
  try { await brain.command(text); } catch (e) { console.error(e); log('Internal robot fault: ' + e.message, 'error'); }
  if (e0 != null && world.robot.energy !== e0) traces.push(`Energy: ${e0} → ${world.robot.energy} kWh`);
  renderBrain(); renderGoal();
  busy = false; $('form').classList.remove('busy');
  if (!won && !level.sandbox && level.goal(world, brain.stats)) win();
  else if (brain.dead) shutdown();
}
function win() {
  won = true;
  const n = brain.stats.commands, stars = n <= level.par ? 3 : n <= level.par + 2 ? 2 : 1;
  save.stars[level.id] = Math.max(save.stars[level.id] || 0, stars);
  save.done = Math.max(save.done, li + 1); persist();
  view.event('win');
  if (level.reveal) log('🔧 ' + nm(level.reveal), 'sys');
  setPlaying(false); platform.happytime();
  const next = LEVELS[li + 1];
  $('win').innerHTML = `<div class="card"><h2>Mission complete!</h2><div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div>
    <p>${n} instruction${n === 1 ? '' : 's'} (par ${level.par}). ${stars < 3 ? 'Richer sentences need fewer instructions — try again for 3 stars!' : 'Perfectly phrased.'}</p>
    ${next ? `<p>Next: <b>${esc(next.title)}</b>${next.part.length ? ' — new part: ' + next.part.map((p) => PARTS[p].icon + ' ' + PARTS[p].name).join(' + ') : ''}</p>` : ''}
    <button id="again">↺ Replay</button><button id="keep">Keep playing here</button>${next ? '<button class="primary" id="go">Next mission →</button>' : ''}</div>`;
  $('win').hidden = false; renderGoal();
}
async function nextMission() {
  if (busy) return;
  // natural break between missions: the portal may show an ad here (never before the first two missions)
  if (platform.active && li >= 2) { busy = true; await platform.adBreak(); busy = false; }
  load(li + 1);
}
function shutdown() {
  view.dead = true; setPlaying(false);
  $('win').innerHTML = `<div class="card"><h2>🪫 Out of energy</h2><p>${esc(botName())} ran its battery down to zero and shut off. Plan a charge before the tank is empty — a step costs ${COST.step} kWh, lifting ${COST.pick}–${COST.pickCrate}, painting ${COST.paint}.</p><button class="primary" id="again">↺ Try again</button></div>`;
  $('win').hidden = false;
}
function showLevels() {
  $('levels').innerHTML = `<div class="card"><h2>Missions</h2><div class="lvlgrid">${LEVELS.map((l, i) => `<button data-i="${i}" ${i > save.done ? 'disabled' : ''}>${l.sandbox ? '∞' : i + 1}. ${esc(l.title)}<small>${l.sandbox ? (i > save.done ? '🔒' : 'free play') : save.stars[l.id] ? '★'.repeat(save.stars[l.id]) : i > save.done ? '🔒' : '—'}</small></button>`).join('')}</div><button class="primary" id="closelv">Close</button></div>`;
  $('levels').hidden = false;
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); const v = $('input').value; $('input').value = ''; submit(v); });
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && hpos > 0) { $('input').value = history[--hpos]; e.preventDefault(); }
  else if (e.key === 'ArrowDown') { hpos = Math.min(history.length, hpos + 1); $('input').value = history[hpos] || ''; }
});
$('hints').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') { $('input').value = e.target.textContent; $('input').focus(); } });
$('install').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) install(b.dataset.p); });
$('shop').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !busy) install(b.dataset.p, !world.parts.has(b.dataset.p)); });
$('win').addEventListener('click', (e) => { if (e.target.id === 'go') nextMission(); else if (e.target.id === 'again') load(li); else if (e.target.id === 'keep') $('win').hidden = true; });
$('levels').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'closelv') $('levels').hidden = true; else load(+b.dataset.i); });
function askName() {
  $('nameinput').value = save.name || '';
  $('naming').hidden = false;
  $('nameinput').focus();
}
$('nameform').addEventListener('submit', (e) => {
  e.preventDefault();
  // letters, digits, spaces and a few marks only; empty keeps the default
  save.name = $('nameinput').value.replace(/[^\p{L}\p{N} '\-]/gu, '').trim().slice(0, 16);
  persist();
  $('naming').hidden = true;
  if (!busy) load(li);
  $('input').focus();
});
$('rename').addEventListener('click', () => { if (!busy) askName(); });
$('levelbtn').addEventListener('click', showLevels);
$('prev').addEventListener('click', () => { if (!busy && li > 0) load(li - 1); });
$('next').addEventListener('click', () => { if (!busy && li < save.done && li < LEVELS.length - 1) load(li + 1); });
$('reset').addEventListener('click', () => { if (!busy) load(li); });
$('speed').addEventListener('click', () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; brain.speed = speed; $('speed').textContent = speed + '×'; });
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $('brain').hidden = b.dataset.tab !== 'brain'; $('shop').hidden = b.dataset.tab !== 'shop';
}));

window.__bolt = { submit, load, get world() { return world; }, get brain() { return brain; }, install, get busy() { return busy; } };
platform.init().then(() => {
  try { save = { ...save, ...JSON.parse(platform.load('bolt-save') || '{}') }; } catch { /* no save yet */ }
  load(Math.min(save.done, LEVELS.length - 1));
  platform.loadingStop();
  if (!('named' in save)) { save.named = true; askName(); }
});
