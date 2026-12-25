// Player-made levels: a small JSON format, checked strictly because it can come from anyone, and turned
// into the same kind of definition the built-in missions use. Goals are data, never code.
import { COLORS, isWord } from './nlp.js';
import { World, boot, PARTS } from './sim.js';

export const SIZE = { min: 3, maxW: 16, maxH: 14 }, MAX_THINGS = 120, MAX_HELPERS = 4;
export const FAULTS = { mirror: 'mixes up left and right', stutter: 'does everything twice', short: 'only hears the first four words', contrary: 'does the opposite of what it is told', liar: 'always lies' };
const TINTS = [0x4dabf7, 0xf06595, 0x9b5de5, 0x2dd4bf];
const HELPER_PARTS = ['wheels', 'camera', 'speaker', 'arm', 'sequencer', 'coref', 'spatial', 'logic', 'radio'];
// which options each kind of thing has; “none” means it may also be colourless
export const THINGS = {
  ball: { color: true, size: true }, crate: { color: true, weight: true }, battery: {}, bin: { color: 'none' }, pad: { color: true }, plate: { color: true, switch: true },
  button: { color: true, switch: true }, door: {}, lamp: { color: 'none' }, plant: {}, robot: {},
};
export const GOALS = {
  in: { label: 'Things in the bin', t: ['ball', 'crate', 'battery'], c: true, to: 'bin' },
  on: { label: 'Things on a pad', t: ['crate', 'ball', 'battery'], c: true, to: 'pad' },
  stand: { label: 'A robot on a pad', who: true, to: 'pad' },
  out: { label: 'Things NOT in the bin', t: ['ball', 'crate', 'battery'], c: true },
  paint: { label: 'Things painted', t: ['crate', 'ball', 'pad', 'bin'], paint: true },
  door: { label: 'Doors open or closed', yes: ['open', 'closed'], thing: 'door' },
  lamp: { label: 'Lamps on or off', yes: ['on', 'off'], c: true, thing: 'lamp' },
};
const plural = (t) => (t === 'battery' ? 'batteries' : t + 's');
export const blank = () => ({ v: 1, title: 'My level', by: '', brief: '', map: Array(6).fill('.'.repeat(8)), start: { x: 1, y: 4, dir: 0 }, things: [], goals: [], parts: Object.keys(PARTS), sight: false, radio: 0, energy: 0, par: 1, sol: [] });

export class LevelError extends Error {}
const text = (s, max) => String(typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max);
const int = (n, lo, hi, dflt) => (Number.isInteger(n) && n >= lo && n <= hi ? n : dflt);
const color = (c) => (COLORS.includes(c) ? c : null);
export const nameProblem = (n, others = []) => (!/^[A-Za-z]{2,12}$/.test(n) ? 'Use 2 to 12 plain letters.' : /^(everyone|everybody|bolt|me|you)$/i.test(n) || isWord(n.toLowerCase()) ? `“${n}” already means something to the robots — pick another name.` : others.some((o) => o.toLowerCase() === n.toLowerCase()) ? 'Two robots can’t share a name.' : '');

// anything → a clean level with only known fields, or a LevelError that says what is wrong
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new LevelError('This is not a RobotMatch level.');
  if (raw.v !== 1) throw new LevelError(raw.v > 1 ? 'This level was made with a newer version of the game.' : 'This is not a RobotMatch level.');
  if (!Array.isArray(raw.map) || raw.map.length < SIZE.min || raw.map.length > SIZE.maxH) throw new LevelError('The room of this level has an impossible size.');
  const h = raw.map.length, w = typeof raw.map[0] === 'string' ? raw.map[0].length : 0;
  if (w < SIZE.min || w > SIZE.maxW || raw.map.some((r) => typeof r !== 'string' || r.length !== w || /[^.#=]/.test(r))) throw new LevelError('The room of this level is damaged.');
  const map = [...raw.map], free = new Set();
  const place = (o) => { const x = int(o?.x, 0, w - 1, -1), y = int(o?.y, 0, h - 1, -1), k = x + ',' + y; if (x < 0 || y < 0 || map[y][x] !== '.' || free.has(k)) throw new LevelError('Two things are on the same tile, or one is outside the room.'); free.add(k); return { x, y }; };
  const start = { ...place(raw.start), dir: int(raw.start.dir, 0, 3, 0) };
  if (!Array.isArray(raw.things) || raw.things.length > MAX_THINGS) throw new LevelError('This level has too many things in it.');
  const ids = new Set(), things = [], names = [];
  for (const r of raw.things) {
    const o = Object.hasOwn(THINGS, r?.t) && THINGS[r.t];
    if (!o) throw new LevelError('This level contains something this version doesn’t know.');
    const t = { t: r.t, i: int(r.i, 1, 9999, 0), ...place(r) };
    if (!t.i || ids.has(t.i)) throw new LevelError('This level is damaged.');
    ids.add(t.i);
    if (o.color) { const c = color(r.c); if (c) t.c = c; else if (o.color !== 'none') t.c = 'red'; }
    if (o.size && (r.s === 'big' || r.s === 'small')) t.s = r.s;
    if (o.weight && (r.wt === 'light' || r.wt === 'heavy')) t.wt = r.wt;
    if (o.switch) t.d = int(r.d, 1, 9999, 0);
    if (r.t === 'lamp' && r.on === true) t.on = true;
    if (r.t === 'door') { if (r.open === true) t.open = true; t.m = r.m === 'all' ? 'all' : 'any'; }
    if (r.t === 'robot') {
      t.name = text(r.name, 12);
      const bad = nameProblem(t.name, names);
      if (bad) throw new LevelError(`Helper robot “${t.name}”: ${bad}`);
      names.push(t.name);
      if (names.length > MAX_HELPERS) throw new LevelError(`A level can have ${MAX_HELPERS} helper robots at most.`);
      t.dir = int(r.dir, 0, 3, 2);
      t.parts = Object.keys(PARTS).filter((p) => (Array.isArray(r.parts) ? r.parts : HELPER_PARTS).includes(p));
      if (Object.hasOwn(FAULTS, r.fault)) t.fault = r.fault;
    }
    things.push(t);
  }
  for (const t of things) if (t.d && !things.some((d) => d.t === 'door' && d.i === t.d)) t.d = 0;
  const goals = (Array.isArray(raw.goals) ? raw.goals : []).slice(0, 8).filter((g) => g && Object.hasOwn(GOALS, g.k)).map((g) => {
    const o = GOALS[g.k], out = { k: g.k };
    if (o.t) out.t = o.t.includes(g.t) ? g.t : o.t[0];
    if (o.c) out.c = color(g.c);
    if (o.paint) out.c = color(g.c) || 'blue';
    if (o.to) out.to = color(g.to);
    if (o.who) out.who = names.includes(g.who) ? g.who : '';
    if (o.yes) out.yes = g.yes !== false;
    return out;
  });
  return {
    v: 1, title: text(raw.title, 40) || 'Untitled level', by: text(raw.by, 24), brief: text(raw.brief, 500), map, start, things, goals,
    parts: Object.keys(PARTS).filter((p) => (Array.isArray(raw.parts) ? raw.parts : Object.keys(PARTS)).includes(p)),
    sight: raw.sight === true, radio: int(raw.radio, 0, 20, 0), energy: int(raw.energy, 0, 100, 0), par: int(raw.par, 1, 20, 1),
    sol: (Array.isArray(raw.sol) ? raw.sol : []).slice(0, 20).map((s) => text(s, 400)).filter(Boolean),
  };
}

const picks = (L, t, c) => L.things.filter((x) => x.t === t && (!c || x.c === c));
export function goalLine(L, g) {
  const n = (t, c) => picks(L, t, c).length, what = (t, c) => { const k = [c, t].filter(Boolean).join(' '); return n(t, c) === 1 ? `the ${k}` : `every ${k}`; }, one = (t, c) => (c || n(t) === 1 ? `the ${c ? c + ' ' : ''}${t}` : `a ${t}`);
  switch (g.k) {
    case 'in': return `${what(g.t, g.c)} in ${one('bin', g.to)}`;
    case 'on': return `${what(g.t, g.c)} on ${one('pad', g.to)}`;
    case 'stand': return `${g.who || 'Bolt'} on ${one('pad', g.to)}`;
    case 'out': return `no ${[g.c, g.t].filter(Boolean).join(' ')} in the bin`;
    case 'paint': return `${what(g.t)} painted ${g.c}`;
    case 'door': return `${what('door')} ${g.yes ? 'open' : 'closed'}`;
    case 'lamp': return `${what('lamp', g.c)} ${g.yes ? 'on' : 'off'}`;
  }
}

// clean level → definition for the game
export function compile(L, id = 'x') {
  const key = (t) => String.fromCharCode(0xe000 + L.things.indexOf(t)), rows = L.map.map((r) => [...r]), legend = {};
  rows[L.start.y][L.start.x] = 'R';
  let tint = 0;
  for (const t of L.things) {
    rows[t.y][t.x] = key(t);
    const d = legend[key(t)] = { type: t.t, color: t.c || null };
    if (t.s) d.size = t.s;
    if (t.wt) d.weight = t.wt === 'heavy' ? 14 : 4;
    if (t.t === 'lamp') d.on = !!t.on;
    if (t.t === 'robot') Object.assign(d, { name: t.name, tint: TINTS[tint++ % TINTS.length], parts: t.parts, dir: t.dir, fault: t.fault === 'liar' ? null : t.fault || null });
    if (t.t === 'door') {
      const sw = L.things.filter((s) => s.d === t.i), plates = sw.some((s) => s.t === 'plate');
      d.open = !!t.open;
      // buttons alone toggle the door; plates (or “all of them”) hold it open
      if (sw.length && (plates || (t.m === 'all' && sw.length > 1))) { d[t.m === 'all' ? 'needs' : 'any'] = sw.map(key); d.open = false; }
    }
    if (t.d && t.t === 'button') d.door = key(L.things.find((x) => x.i === t.d));
  }
  for (const d of Object.values(legend)) if (d.needs || d.any) for (const k of d.needs || d.any) delete legend[k].door;
  const line = L.goals.map((g) => goalLine(L, g)).join(' · ');
  return {
    id: 'custom:' + id, custom: true, title: L.title, part: [], must: [], par: L.par, parts: L.parts, legend, map: rows.map((r) => r.join('')), dir: L.start.dir,
    goalText: line ? line[0].toUpperCase() + line.slice(1) : 'Free play', sandbox: !L.goals.length, by: L.by, brief: L.brief, sol: L.sol, hints: L.sol,
    sight: L.sight, radioRange: L.radio || undefined, energy: L.energy || undefined,
    init: (w) => {
      for (const t of L.things) if (t.fault === 'liar') w.byKey(key(t)).liar = true;
      // goals are about the things that were there at the start: repainting one doesn't make it another
      const ids = (t, c) => picks(L, t, c).map((x) => w.byKey(key(x)));
      w.aims = L.goals.map((g) => ({ g, what: g.t ? ids(g.t, g.k === 'paint' ? null : g.c) : GOALS[g.k].thing ? ids(GOALS[g.k].thing, g.c) : [], to: GOALS[g.k].to ? ids(GOALS[g.k].to, g.to) : [], bot: g.k === 'stand' ? (g.who ? w.byKey(key(L.things.find((x) => x.name === g.who))) : w.robot) : null }));
    },
    goal: (w) => w.aims.length > 0 && w.aims.every(({ g, what, to, bot }) => {
      const at = (e, p) => e.x === p.x && e.y === p.y;
      switch (g.k) {
        case 'in': return what.length > 0 && what.every((e) => to.some((b) => e.inBin === b.id));
        case 'on': return what.length > 0 && what.every((e) => !e.held && !e.inBin && to.some((p) => at(e, p)));
        case 'stand': return to.some((p) => at(bot, p));
        case 'out': return what.every((e) => !e.inBin);
        case 'paint': return what.length > 0 && what.every((e) => e.color === g.c);
        case 'door': return what.length > 0 && what.every((e) => !!e.open === g.yes);
        case 'lamp': return what.length > 0 && what.every((e) => !!e.on === g.yes);
      }
      return false;
    }),
  };
}

const world = (L) => { const def = compile(L), w = new World(def); L.parts.forEach((p) => w.parts.add(p)); w.update(); return { def, w }; };
// what stops a level from being played (error), or is probably a mistake (warning)
export function problems(L) {
  const out = [], err = (m) => out.push({ bad: true, m }), warn = (m) => out.push({ bad: false, m }), n = (t, c) => picks(L, t, c).length;
  if (!L.goals.length) warn('No goal yet: the level is free play and can’t be won.');
  for (const g of L.goals) {
    const o = GOALS[g.k], t = g.t || o.thing, c = g.k === 'paint' ? null : g.c;
    if (t && !n(t, c)) err(`Goal “${goalLine(L, g)}”: there is no ${[c, t].filter(Boolean).join(' ')} in the room.`);
    if (o.to && !n(o.to, g.to)) err(`Goal “${goalLine(L, g)}”: there is no ${[g.to, o.to].filter(Boolean).join(' ')} in the room.`);
    else if (g.k === 'on' && n(g.t, g.c) > n('pad', g.to)) err(`Goal “${goalLine(L, g)}”: a pad holds one thing, and there are more things than pads.`);
  }
  if (!out.some((x) => x.bad) && L.goals.length) { const { def, w } = world(L); if (def.goal(w)) err('The goal is already reached at the start.'); }
  for (const t of L.things) {
    if (THINGS[t.t].switch && !t.d) warn(`A ${t.c} ${t.t} doesn’t open any door. Select it to choose one.`);
    if (t.t === 'door' && !t.open && !L.things.some((s) => s.d === t.i)) warn('A closed door has no button or plate, so nothing can open it.');
  }
  if (L.things.some((t) => t.t === 'robot') && !L.parts.includes('radio')) warn('There are helper robots, but the player has no Radio to talk to them.');
  return out;
}
// does the recorded solution still solve the level?
export async function solved(L) {
  if (!L.sol.length || !L.goals.length) return false;
  try { const { def, w } = world(L), b = boot(w); for (const c of L.sol) await b.command(c); return def.goal(w); } catch { return false; }
}

// ---------- share codes: JSON, compressed, in URL-safe letters
const LIMIT = 60000;
const b64 = (u8) => { let s = ''; for (const c of u8) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function pipe(u8, stream) {
  const out = [], r = new Blob([u8]).stream().pipeThrough(stream).getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > LIMIT) { r.cancel().catch(() => {}); throw new LevelError('This level is too big.'); } // a tiny code can unpack into gigabytes
    out.push(value);
  }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}
export async function encode(L) {
  const u8 = new TextEncoder().encode(JSON.stringify(clean(L)));
  return typeof CompressionStream === 'undefined' ? '0' + b64(u8) : '1' + b64(await pipe(u8, new CompressionStream('deflate-raw')));
}
// accepts a share link, a bare code, or the contents of a level file
export async function decode(input) {
  const s = String(input).trim();
  if (s.length > LIMIT * 2) throw new LevelError('This level is too big.');
  try {
    if (s[0] === '{') return clean(JSON.parse(s));
    const code = (s.match(/[#&]level=([\w-]+)/) || s.match(/^([\w-]{20,})$/) || [])[1];
    if (!code) throw new LevelError('This doesn’t look like a level link or a level file.');
    const u8 = unb64(code.slice(1));
    return clean(JSON.parse(new TextDecoder().decode(code[0] === '1' ? await pipe(u8, new DecompressionStream('deflate-raw')) : u8)));
  } catch (e) {
    if (e instanceof LevelError) throw e;
    throw new LevelError('This level is damaged — maybe the link was cut off.');
  }
}

// ---------- “my levels”, kept in this browser: id → { L, mine, t }
const KEY = 'bolt-levels';
const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } };
const write = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch { return false; } };
export const library = {
  list() { return Object.entries(read()).map(([id, e]) => { try { return { id, mine: !!e.mine, t: +e.t || 0, L: clean(e.L) }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.t - a.t); },
  get(id) { return this.list().find((e) => e.id === id) || null; },
  put(id, L, mine) { return write({ ...read(), [id]: { L, mine, t: Date.now() } }); },
  remove(id) { const o = read(); delete o[id]; return write(o); },
  newId: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
};
