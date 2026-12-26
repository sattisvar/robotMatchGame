// World simulation + the robot's "brain" that turns parsed instructions into actions.
import { parse, parseFragment, ruleWords } from './nlp.js';

export const PARTS = {
  wheels: { name: 'Wheels', icon: '⚙️', kind: 'body', desc: 'Lets me move and turn.', try: 'go forward 3 · turn left · go north 2' },
  camera: { name: 'Camera Eye', icon: '👁️', kind: 'body', desc: 'Object recognition: I can tell what “the red crate” is.', try: 'go to the blue pad' },
  arm: { name: 'Gripper Arm', icon: '🦾', kind: 'body', desc: 'Pick up, drop, press and switch things.', try: 'put the battery in the bin' },
  speaker: { name: 'Speaker', icon: '🔊', kind: 'body', desc: 'Question answering: I can talk back.', try: 'what do you see? · where is the ball? · how many crates are there?' },
  sprayer: { name: 'Paint Sprayer', icon: '🎨', kind: 'body', desc: 'Change the color of things.', try: 'paint the crate blue' },
  sequencer: { name: 'Sequencer Chip', icon: '🔗', kind: 'chip', desc: 'Clause splitting: several actions in one sentence (“and”, “then”, “after”).', try: 'press the button then go to the green pad' },
  coref: { name: 'Coreference Chip', icon: '🧷', kind: 'chip', desc: 'Pronoun resolution: “it”, “them”, “there”, “the other one”.', try: 'pick up the battery, take it to the pad and drop it there' },
  spatial: { name: 'Spatial Reasoner', icon: '🧭', kind: 'chip', desc: 'Relations between things: “next to”, “in”, “nearest”, “left of”.', try: 'go to the crate next to the lamp' },
  quant: { name: 'Quantifier Unit', icon: '🔢', kind: 'chip', desc: 'Sets of things: “all”, “every”, “both”, “two”, “except”.', try: 'put all the red balls in the bin' },
  logic: { name: 'Logic Core', icon: '🧠', kind: 'chip', desc: 'Conditions, loops and negation: “if … otherwise”, “repeat 3 times”, “not red”.', try: 'if the lamp is on, go to the red pad, otherwise go to the blue pad' },
  memory: { name: 'Memory Bank', icon: '💾', kind: 'chip', desc: 'Learn new words and names: “tidy means …”, “call the crate bob”, “again”.', try: 'tidy means put all the balls in the bin' },
  gauge: { name: 'Energy Gauge', icon: '⚡', kind: 'chip', desc: 'Self-monitoring: I can reason about my own energy and compare numbers (“below 30”).', try: 'how much energy do you have? · if your energy is below 30, charge' },
  radio: { name: 'Radio', icon: '📡', kind: 'body', desc: 'Talk to other robots: pass on orders, questions and even new words. Put the message in quotes to say where it ends.', try: 'tell Screw to press the red button · Screw, what do you see? · tell Screw "go forward" and turn left' },
  rank: { name: 'Comparator', icon: '⚖️', kind: 'chip', desc: 'Ranking and comparing. I can’t measure weight or size, but I can compare two things — and count in order: “second”, “last”, “heaviest”, “for each”.', try: 'put the second ball from the left in the bin · is the red crate heavier than the blue one? · for each ball, put it in the bin · are there more red balls than blue ones?' },
  fuzzy: { name: 'Fuzzy Matcher', icon: '🩹', kind: 'chip', desc: 'Spell correction by edit distance: I can survive typos.', try: 'piant all the craets bleu' },
};

export const DIRS = [{ x: 0, y: -1, name: 'north' }, { x: 1, y: 0, name: 'east' }, { x: 0, y: 1, name: 'south' }, { x: -1, y: 0, name: 'west' }];
const CARRY = new Set(['ball', 'battery', 'crate']);
// energy price of each primitive action, in kWh (only on missions that have an energy budget)
export const COST = { step: 1, heavyStep: 2, turn: 1, pick: 3, pickCrate: 8, drop: 2, speak: 2, press: 4, lamp: 5, paint: 15, dance: 30 };
export const MAX_ENERGY = 100;
const FLAT = new Set(['pad', 'button', 'plate', 'lift']);
const plural = (t) => (t === 'battery' ? 'batteries' : t + 's');

export class World {
  constructor(def) {
    // an upper floor is a second map stacked behind a hidden wall row; only the lift joins the two
    const rows = def.upper ? [...def.map, '#'.repeat(def.map[0].length), ...def.upper] : def.map;
    this.gh = def.map.length;
    this.def = def; this.steps = 0;
    this.h = rows.length; this.w = rows[0].length;
    this.walls = new Set(); this.ents = []; this.parts = new Set();
    this.robot = { id: 'bot:main', type: 'robot', name: 'Bolt', x: 0, y: 0, dir: def.dir ?? 1, holding: null, energy: def.energy ?? null, parts: this.parts, known: new Set(), cells: new Set() };
    this.others = []; // helper robots, each with its own parts and brain
    this.radioRange = def.radioRange ?? Infinity;
    let id = 1;
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '#') this.walls.add(x + ',' + y);
      else if (ch === 'R') { this.robot.x = x; this.robot.y = y; }
      else if (ch !== '.') {
        const d = ch === '=' ? { type: 'window', color: null } : def.legend[ch];
        if (!d) throw new Error('bad map char ' + ch);
        if (d.type === 'robot') {
          this.others.push({ id: 'bot:' + d.name.toLowerCase(), type: 'robot', key: ch, fault: d.fault || null, rogue: d.rogue || null, name: def.alias?.[d.name] || d.name, tint: d.tint, x, y, dir: d.dir ?? 2, holding: null, energy: null, parts: new Set(d.parts), home: { x, y }, known: new Set(), cells: new Set() });
          return;
        }
        this.ents.push({ id: id++, key: ch, x, y, color: null, ...d, ...(d.type === 'bin' ? { contents: [] } : {}) });
      }
    }));
    this.robot.home = { x: this.robot.x, y: this.robot.y };
    const lifts = this.ents.filter((e) => e.type === 'lift');
    if (lifts.length === 2) { const [g, u] = lifts; this.ents = this.ents.filter((e) => e !== u); g.up = false; this.lift = { ent: g, g: { x: g.x, y: g.y }, u: { x: u.x, y: u.y } }; }
    def.init?.(this);
    // doors and windows turn to sit in the wall they belong to
    const wallish = (x, y) => this.walls.has(x + ',' + y) || this.ents.some((e) => (e.type === 'window' || e.type === 'door') && e.x === x && e.y === y);
    for (const e of this.ents) if (e.type === 'window' || e.type === 'door') e.vert = (wallish(e.x, e.y - 1) || wallish(e.x, e.y + 1)) && !(wallish(e.x - 1, e.y) && wallish(e.x + 1, e.y));
    this.update();
    for (const e of this.ents) if (e.type === 'button') e.link = this.ents.find((d) => d.key === e.door)?.id;
  }
  ent(id) { return this.ents.find((e) => e.id === id); }
  byKey(k) { return this.ents.find((e) => e.key === k) || this.others.find((b) => b.key === k); }
  solid(e) { return !(FLAT.has(e.type) || (e.type === 'door' && e.open) || e.held || e.inBin); }
  at(x, y) { return this.ents.filter((e) => e.x === x && e.y === y && !e.held && !e.inBin); }
  all() { return [this.robot, ...this.others]; }
  // a radio senses every robot within its range, walls or not
  hears(r, t) { return r !== t && r.parts.has('radio') && Math.max(Math.abs(t.x - r.x), Math.abs(t.y - r.y)) <= this.radioRange; }
  // the word robots use for a robot: names like “Mahé” or “R2-D2” are not plain words
  key(b) { return b.name.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '') || 'bolt'; }
  plain(text) {
    for (const b of this.all()) if (!/^[a-z]+$/i.test(b.name)) text = text.normalize('NFC').replace(new RegExp(`(?<![\\p{L}\\p{N}])${b.name.normalize('NFC').replace(/'/g, "['’]")}(?![\\p{L}\\p{N}])`, 'giu'), this.key(b));
    return text;
  }
  bot(name) { const n = String(name).toLowerCase(); return this.all().find((b) => b.name.toLowerCase() === n) || this.all().find((b) => this.key(b) === n); }
  occupied(x, y) { return this.all().some((b) => b.x === x && b.y === y) || this.at(x, y).some((e) => this.solid(e)); }
  // doors that depend on switches or pressure plates follow them; a door never closes on someone
  // line of sight: walls and closed doors hide what is behind them, windows don't
  opaque(x, y) { return this.walls.has(x + ',' + y) || this.at(x, y).some((e) => e.type === 'door' && !e.open); }
  sees(r, tx, ty) {
    const dx = tx - r.x, dy = ty - r.y, n = Math.max(Math.abs(dx), Math.abs(dy)) * 4;
    for (let i = 1; i < n; i++) {
      const x = Math.round(r.x + (dx * i) / n), y = Math.round(r.y + (dy * i) / n);
      if ((x === r.x && y === r.y) || (x === tx && y === ty)) continue;
      if (this.opaque(x, y)) return false;
    }
    return true;
  }
  // can r see robot t? The lift shaft is open: whoever sees its foot also sees its top
  spots(r, t) {
    if (!r.parts.has('camera')) return false;
    const L = this.lift;
    return !this.def.sight || this.sees(r, t.x, t.y) || (!!L && t.x === L.u.x && t.y === L.u.y && this.sees(r, L.g.x, L.g.y));
  }
  // on missions with limited sight, each robot only knows what its camera has shown it so far
  look() {
    if (!this.def.sight) return;
    for (const b of this.all()) {
      if (!b.parts.has('camera')) continue;
      for (const e of this.ents) if (!b.known.has(e.id) && (e.holder === b || this.sees(b, e.x, e.y))) b.known.add(e.id);
      if (b === this.robot) for (let x = 0; x < this.w; x++) for (let y = 0; y < this.h; y++) if (!b.cells.has(x + ',' + y) && this.sees(b, x, y)) b.cells.add(x + ',' + y);
    }
  }
  update() {
    this.look();
    for (const e of this.ents) if (e.type === 'plate') e.pressed = this.occupied(e.x, e.y);
    for (const d of this.ents) {
      // airlock: this door is always the opposite of its twin
      if (d.type === 'door' && d.not) { const open = !this.byKey(d.not).open; if (open || !this.occupied(d.x, d.y)) d.open = open; continue; }
      if (d.type !== 'door' || !(d.needs || d.any)) continue;
      const on = (sw) => (sw.type === 'plate' ? sw.pressed : !!sw.on);
      // needs: every switch; any: one switch among several is enough
      const ok = d.any ? this.ents.some((sw) => d.any.includes(sw.key) && on(sw)) : d.needs.every((k) => on(this.byKey(k)));
      if (ok) d.open = true; else if (!this.occupied(d.x, d.y)) d.open = false;
    }
  }
  // the lift carries whatever stands on it to the other floor
  moveLift(up) {
    const L = this.lift, e = L.ent;
    if (e.up === up) return null;
    const to = up ? L.u : L.g, riders = this.all().filter((b) => b.x === e.x && b.y === e.y), cargo = this.ents.filter((o) => o !== e && !o.inBin && o.x === e.x && o.y === e.y);
    for (const o of [e, ...riders, ...cargo]) { o.x = to.x; o.y = to.y; }
    e.up = up;
    return riders;
  }
  upstairs(o) { return o.y > this.gh; }
  blocker(x, y, ignore, self) {
    if (this.lift && ((x === this.lift.g.x && y === this.lift.g.y) || (x === this.lift.u.x && y === this.lift.u.y)) && !(x === this.lift.ent.x && y === this.lift.ent.y)) return 'wall';
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || this.walls.has(x + ',' + y)) return 'wall';
    const other = this.all().find((b) => b !== self && b.x === x && b.y === y);
    if (other) return other;
    return this.at(x, y).find((e) => this.solid(e) && e !== ignore) || null;
  }
  // BFS from the robot; returns the list of cells to walk through, [] if already there, null if unreachable
  // lamps matter only on missions that say so
  dark() { return !!this.def.needsLight && !this.ents.some((e) => e.type === 'lamp' && e.on); }
  // give every other robot the chance to act on its own rules
  async react(actor) {
    if (this.reacting) return 0;
    this.reacting = true;
    let n = 0;
    // robots whose rules fire at the same moment all move at once
    try { n = (await Promise.all(this.all().filter((b) => b !== actor && b.brain && (b.rogue || b.brain.ctx.rules.length)).map((b) => (b.rogue ? b.brain.sabotage() : b.brain.idle())))).reduce((a, x) => a + x, 0); } finally { this.reacting = false; }
    return n;
  }
  path(goal, ignore, r = this.robot, avoid = null) {
    const start = r.x + ',' + r.y;
    if (goal(r.x, r.y)) return [];
    const prev = new Map([[start, null]]);
    const q = [[r.x, r.y]];
    while (q.length) {
      const [x, y] = q.shift();
      for (const d of DIRS) {
        const nx = x + d.x, ny = y + d.y, k = nx + ',' + ny;
        if (prev.has(k) || this.blocker(nx, ny, ignore, r) || (avoid && avoid(nx, ny))) continue;
        prev.set(k, x + ',' + y);
        if (goal(nx, ny)) {
          const out = [];
          for (let c = k; c !== start; c = prev.get(c)) out.unshift({ x: +c.split(',')[0], y: +c.split(',')[1] });
          return out;
        }
        q.push([nx, ny]);
      }
    }
    return null;
  }
}

export class RobotError extends Error {}
// how a liar bends an answer: colours and directions are swapped
const LIE = { red: 'blue', blue: 'red', green: 'yellow', yellow: 'green', north: 'south', south: 'north', east: 'west', west: 'east' };
const fib = (t) => t.replace(/\b(red|blue|green|yellow|north|south|east|west)\b/g, (w) => LIE[w]);
const FORBIDDEN = { forbidden: true };
const SIGHT = new Set(['pick', 'put', 'goto', 'find', 'face', 'paint', 'press', 'name']);
// errors that stop the whole job, even when they come up inside a rule
class Halt extends RobotError {}
class Quiet extends Error { constructor(status) { super('quiet'); this.status = status; } }
// something I have no way of knowing right now
class Unknown extends RobotError {}
class Clarify extends Error { constructor(np, cands) { super('clarify'); this.np = np; this.cands = cands; } }

export class Brain {
  constructor(world, hooks = {}, robot = world.robot) {
    this.w = world;
    this.r = robot; robot.brain = this;
    const h = hooks, me = robot;
    // every callback also says which robot it concerns
    this.hooks = {
      say: (t, k) => h.say?.(t, k, me), trace: (t) => h.trace?.(t, me), event: (n, d) => h.event?.(n, d, me),
      parsed: (p) => h.parsed?.(p, me), energy: (...a) => h.energy?.(...a), tick: h.tick ? (ms) => h.tick(ms) : null,
      beforeRun: () => h.beforeRun?.(),
    };
    this.ctx = { lastEnts: [], lastPlace: null, lastType: null, macros: {}, names: {}, vars: {}, lastCommand: null, pending: null, rules: [], forbids: [], acl: { only: null, never: new Set() } };
    this.dead = false;
    this.main = robot === world.robot;
    this.stats = { commands: 0, asked: new Set(), macroUsed: false, taught: 0, clarified: 0, used: new Set() };
    this.speed = 1;
  }
  get name() { return this.r.name; }
  set name(v) { this.r.name = v; }
  blk(x, y, ignore) { return this.w.blocker(x, y, ignore, this.r) || (this.ctx.forbids.length && this.banSet().has(x + ',' + y) ? FORBIDDEN : null); }
  // tiles a "never go …" rule keeps me off
  banSet() {
    const set = new Set();
    for (const f of this.ctx.forbids) {
      const a = f.inner;
      if (a.act !== 'goto' || !a.np || a.np.pron) continue;
      const rad = a.prep === 'near' ? 2 : a.prep === 'next_to' ? 1 : 0;
      for (const e of this.resolve(a.np, { any: true, allowEmpty: true })) for (let dx = -rad; dx <= rad; dx++) for (let dy = -rad; dy <= rad; dy++) set.add((e.x + dx) + ',' + (e.y + dy));
    }
    return set;
  }
  route(goal, ignore) {
    const ban = this.ctx.forbids.length ? this.banSet() : null;
    return this.w.path(goal, ignore, this.r, ban && ban.size ? (x, y) => ban.has(x + ',' + y) : null);
  }
  // refuse what a "never …" rule forbids
  veto(act, e, extra) {
    for (const f of this.ctx.forbids) {
      const a = f.inner;
      if (a.act !== act) continue;
      if (act === 'paint' && a.color && extra && a.color !== extra) continue;
      if (a.np && e && !this.resolve(a.np, { any: true, allowEmpty: true, contained: true }).includes(e)) continue;
      throw new RobotError(`You told me never to ${f.text}. (Say “forget rules” to lift that.)`);
    }
  }
  // my own rules, checked while I'm not busy; problems are reported, not thrown
  async idle() {
    if (this.dead || this.level != null || !this.ctx.rules.length) return 0;
    if (!this.running) this.pulls = 0;
    try { return await this.reflexes(); } catch (e) {
      if (e instanceof RobotError) { this.out(e.message, 'error'); this.hooks.event?.('error'); return 0; }
      if (e instanceof Clarify) { this.stuckRule(e); return 0; }
      if (e instanceof Quiet) return 0;
      throw e;
    }
  }
  stepped() { if (this.main) { this.w.steps++; this.w.def.onStep?.(this.w, (t) => this.out(t, 'sys')); } }
  has(p) { return this.r.parts.has(p); }
  need(p, why) { this.stats.used.add(p); if (!this.has(p)) throw new RobotError(`${why} — but I have no ${PARTS[p].name} ${PARTS[p].icon} installed.`); }
  out(text, kind = 'info') { this.hooks.say?.(text, kind); }
  trace(text) { this.hooks.trace?.(text); }
  async tick(ms = 220) { this.w.update(); if (this.hooks.tick) await this.hooks.tick(ms / (this.w.robot.brain?.speed || this.speed)); await this.w.react(this.r); this.w.update(); if (this.preempted) { const by = this.preempted; this.preempted = null; throw new Halt(`${by.name} gave me a new order, so I stopped what I was doing.`); } }
  speak(text) { if (this.r.liar) text = fib(text); this.need('speaker', 'I worked out an answer'); this.spend(COST.speak, 'speaking'); this.out(text, 'speech'); }
  // pay for an action; refuses if the robot can't afford it, shuts down at zero
  spend(n, what) {
    const r = this.r;
    if (r.energy == null) return;
    if (r.energy < n) throw new RobotError(`Not enough energy for ${what}: it needs ${n} kWh and I only have ${r.energy}. I must find a battery and charge!`);
    r.energy -= n;
    this.hooks.energy?.(r.energy, -n, what);
    if (r.energy === 0) this.dead = true;
  }
  alive() { if (this.dead) throw new RobotError('Energy depleted… shutting… down… 🪫'); }
  // my rules, most important first; while one is at work only a more important one may cut in
  async reflexes() {
    let fired = 0;
    const now = this.level ?? -Infinity;
    for (const rule of this.byRank().filter((x) => x.rank > now)) if (this.ctx.rules.includes(rule)) fired += await this.fire(rule);
    return fired;
  }
  byRank() { return [...this.ctx.rules].sort((a, b) => b.rank - a.rank); }
  async fire(rule) {
    // a rule fires when its condition becomes true, then waits until it has been false again
    if (!this.holds(rule.cond)) { rule.armed = true; return 0; }
    if (rule.armed === false) return 0;
    rule.armed = false;
    if (rule.once) this.ctx.rules = this.ctx.rules.filter((x) => x !== rule);
    this.trace(`${rule.once ? 'The moment came' : 'Standing rule fired'}: “${rule.cond.text}” → ${rule.text}`);
    if (!this.main || rule.once) this.out(`(${rule.once ? 'Now' : 'Rule'}: ${rule.cond.text} → ${rule.text})`);
    const was = this.level; this.level = rule.rank;
    // a rule that fails says so, but doesn't cancel the job it interrupted
    try { await this.runList(rule.body); } catch (e) {
      if (!(e instanceof RobotError) || e instanceof Halt || this.dead) throw e;
      this.out(e.message, 'error'); this.hooks.event?.('error');
      return 1;
    } finally { this.level = was; }
    if (!rule.once && !this.holds(rule.cond)) rule.armed = true;
    return 1;
  }
  // after every step: let the rules cut in, then pick up the thread again
  async interrupt() {
    if (this.dead || !this.ctx.rules.length) return 0;
    const c = this.ctx, { lastEnts, lastPlace, lastType } = c;
    let fired = 1;
    try { fired = await this.reflexes(); } catch (e) {
      if (e instanceof Clarify) { this.stuckRule(e); } else if (!(e instanceof Quiet)) throw e;
    }
    Object.assign(c, { lastEnts, lastPlace, lastType }); // “it” still means what it meant before
    if (fired && (this.pulls = (this.pulls || 0) + 1) > 30) throw new Halt('My rules keep pulling me away from this job, so I gave up. (Say “forget rules” to clear them.)');
    return fired;
  }
  // a rule can't stop to ask “which one?” — say so instead of freezing silently
  stuckRule(e) { this.out(`My rule got stuck: which ${e.np.type === 'one' || e.np.type === 'any' ? 'one' : e.np.type}? I see ${this.listing(e.cands)}.`, 'error'); this.hooks.event?.('error'); }
  ruleText(x) { return `${x.once ? 'when' : 'whenever'} ${x.cond.text}, ${x.text}`; }
  // “this rule”, “rule 2”, “the energy rule”
  findRule(ref) {
    const list = this.ctx.rules, how = ' Ask “what are your rules?” to see them.';
    if (!list.length) throw new RobotError('I have no rules yet. Give me one first, like “whenever the lamp is off, turn it on”.');
    if (ref.last) return list.at(-1);
    if (ref.n != null) { if (!list[ref.n - 1]) throw new RobotError(`I don't have a rule ${ref.n}.${how}`); return list[ref.n - 1]; }
    const hit = list.filter((x) => { const w = ruleWords(this.ruleText(x)); return ref.topic.every((t) => w.includes(t)); });
    if (!hit.length) throw new RobotError(`I have no rule about “${ref.text}”.${how}`);
    if (hit.length > 1) throw new RobotError(`${hit.length} of my rules are about “${ref.text}”. Use a number, like “rule ${list.indexOf(hit[0]) + 1}”.${how}`);
    return hit[0];
  }
  setRank(rule, how, than) {
    const others = this.ctx.rules.filter((x) => x !== rule).map((x) => x.rank);
    if (!others.length) others.push(0);
    if (than === rule) throw new RobotError('That is one and the same rule — it can\'t come before itself.');
    if (how === 'more') rule.rank = than ? Math.max(rule.rank, than.rank + 1) : Math.max(...others) + 1;
    else rule.rank = than ? Math.min(rule.rank, than.rank - 1) : Math.min(...others) - 1;
    this.trace(`Rules by importance: ${this.byRank().map((x) => this.ruleText(x)).join('  >  ')}`);
  }
  async charge(np) {
    const r = this.r;
    if (r.energy == null) return this.out("I'm on mains power here — no need to charge.");
    let b;
    if (np) b = this.refer(np)[0];
    else {
      this.need('camera', "I can't look for a battery");
      const full = this.w.ents.filter((e) => e.type === 'battery' && !e.empty && !e.inBin).sort((x, y) => this.dist(x) - this.dist(y));
      b = full[0];
      if (!b) throw new RobotError('I can\'t see any charged battery here.');
      this.trace(`Planning: “charge” → nearest charged battery, ${this.dist(b)} tiles away`);
    }
    if (b.type !== 'battery') throw new RobotError(`I can't charge from ${this.desc(b)} — I need a battery.`);
    if (b.empty) throw new RobotError('That battery is already empty.');
    if (!b.held) await this.approachCell(b.x, b.y, false);
    this.alive();
    const got = MAX_ENERGY - r.energy;
    r.energy = MAX_ENERGY; b.empty = true; this.dead = false;
    this.hooks.energy?.(r.energy, got, 'charging');
    this.hooks.event?.('happy');
    this.out(`Bzzzt! Charged +${got} kWh — back to ${MAX_ENERGY}. The battery is now empty.`);
    await this.tick(400);
  }

  // ---------- language generation
  desc(e, art = 'the') {
    if (e.name) return e.name;
    const s = [e.empty ? 'empty' : null, e.color, e.size, e.type].filter(Boolean).join(' ');
    return art === 'a' ? (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s : art ? art + ' ' + s : s;
  }
  listing(ents) {
    const groups = new Map();
    for (const e of ents) { const k = [e.color, e.size, e.type].filter(Boolean).join(' '); groups.set(k, (groups.get(k) || []).concat(e)); }
    const bits = [...groups].map(([k, g]) => (g.length === 1 ? (/^[aeiou]/.test(k) ? 'an ' : 'a ') + k : `${g.length} ${k.replace(/\w+$/, (t) => plural(t))}`));
    return bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits.at(-1) : bits[0] || 'nothing';
  }
  whereText(e) {
    const r = this.r;
    if (e.held) return 'in my gripper';
    if (e.inBin) return `inside ${this.desc(this.w.ent(e.inBin))}`;
    const dx = e.x - r.x, dy = e.y - r.y, bits = [];
    if (dy) bits.push(`${Math.abs(dy)} ${dy < 0 ? 'north' : 'south'}`);
    if (dx) bits.push(`${Math.abs(dx)} ${dx > 0 ? 'east' : 'west'}`);
    let s = bits.length ? `${bits.join(' and ')} of me` : 'right under me';
    const lm = this.w.ents.find((o) => o !== e && !o.held && !o.inBin && Math.max(Math.abs(o.x - e.x), Math.abs(o.y - e.y)) <= 1 && o.type !== e.type);
    if (lm) s += `, ${lm.x === e.x && lm.y === e.y ? 'on' : 'next to'} ${this.desc(lm)}`;
    return s;
  }

  // ---------- reference resolution
  // weight and size can't be read off a thing, only compared between two
  metric(e, key, ref) {
    if (key === 'nearest' || key === 'farthest') { const o = ref || this.r; return Math.abs(e.x - o.x) + Math.abs(e.y - o.y); }
    if (key === 'heaviest' || key === 'lightest') return e.weight ?? ({ crate: 8, ball: 2, battery: 3 }[e.type] ?? 20) * (e.size === 'big' ? 2 : e.size === 'small' ? 0.5 : 1);
    return e.size === 'big' ? 2 : e.size === 'small' ? 0 : 1;
  }
  rank(list, key, ref) {
    const sign = key === 'nearest' || key === 'lightest' || key === 'smallest' ? 1 : -1;
    return list.slice().sort((a, b) => sign * (this.metric(a, key, ref) - this.metric(b, key, ref)));
  }
  varColor(name) {
    const v = this.ctx.vars[name];
    if (!v) throw new RobotError(`“${name}” doesn't hold a colour yet — say “${name} is its color” first.`);
    return v;
  }
  adjMatch(e, a) {
    let m;
    if (a.k === 'abs') throw new RobotError("I can't measure weight or size — I can only compare two things. Try “the heaviest crate” or “is the red crate heavier than the blue one?”.");
    if (a.k === 'var') m = e.color === this.varColor(a.v);
    else if (a.k === 'color') m = e.color === a.v;
    else if (a.k === 'size') m = e.size === a.v;
    else if (a.v === 'open' || a.v === 'closed') m = e.type === 'door' && e.open === (a.v === 'open');
    else if (a.v === 'on' || a.v === 'off') m = e.type === 'lamp' && !!e.on === (a.v === 'on');
    else if (e.type === 'battery') m = !!e.empty === (a.v === 'empty');
    else m = e.type === 'bin' && (e.contents.length === 0) === (a.v === 'empty');
    return a.neg ? !m : m;
  }
  related(prep, e, ref) {
    if (e === ref) return false;
    const dx = e.x - ref.x, dy = e.y - ref.y, cheb = Math.max(Math.abs(dx), Math.abs(dy));
    switch (prep) {
      case 'in': return e.inBin === ref.id;
      case 'at': return (dx === 0 && dy === 0) || (this.w.solid(ref) && Math.abs(dx) + Math.abs(dy) === 1);
      case 'on': return !e.inBin && !ref.inBin && dx === 0 && dy === 0;
      case 'next_to': return !e.inBin && cheb <= 1;
      case 'near': return !e.inBin && cheb <= 2;
      case 'left_of': return dx < 0 && Math.abs(dy) <= -dx;
      case 'right_of': return dx > 0 && Math.abs(dy) <= dx;
      case 'north_of': return dy < 0 && Math.abs(dx) <= -dy;
      case 'south_of': return dy > 0 && Math.abs(dx) <= dy;
      case 'east_of': return dx > 0 && Math.abs(dy) <= dx;
      case 'west_of': return dx < 0 && Math.abs(dy) <= -dx;
    }
    return false;
  }
  dist(e) { return Math.abs(e.x - this.r.x) + Math.abs(e.y - this.r.y); }
  resolve(np, o = {}) {
    const c = this.ctx;
    if (np.and) return [...new Set(np.and.flatMap((n) => this.resolve(n, o)))];
    if (np.pron) {
      if (np.pron === 'there' || np.pron === 'here') throw new RobotError('“There” is a place, not a thing I can act on.');
      const ents = c.lastEnts.filter((e) => this.w.ents.includes(e) || this.w.all().includes(e));
      if (!ents.length) { if (o.allowEmpty) return []; throw new RobotError(`I don't know what “${np.text}” refers to — we haven't talked about anything yet.`); }
      const r = np.pron === 'it' ? [ents[0]] : ents;
      this.trace(`Coreference: “${np.text}” → ${r.map((e) => this.desc(e)).join(', ')}`);
      return r;
    }
    if (np.bot) {
      const b = this.w.bot(np.bot);
      if (!b) throw new RobotError(`I don't know a robot called “${np.bot}”.`);
      if (b === this.r) throw new RobotError("That's me!");
      return [b];
    }
    if (np.name) {
      const e = this.w.ent(c.names[np.name]);
      if (!e) throw new RobotError(`I don't know anything called “${np.name}”.`);
      return [e];
    }
    this.need('camera', `I can't tell what “${np.text}” is`);
    const type = np.type === 'one' ? c.lastType || 'any' : np.type;
    if (type !== 'any' && np.type !== 'one') c.lastType = type;
    let cand = this.w.ents.filter((e) => (type === 'any' || e.type === type) && np.adjs.every((a) => this.adjMatch(e, a)));
    if (this.w.def.sight) cand = cand.filter((e) => this.r.known.has(e.id));
    if (!(np.rel && np.rel.prep === 'in') && !o.contained) cand = cand.filter((e) => !e.inBin);
    if (np.other) cand = cand.filter((e) => !c.lastEnts.includes(e));
    if (np.rel) {
      const refs = this.resolve(np.rel.np, { any: true, allowEmpty: true, contained: true });
      cand = cand.filter((e) => refs.some((r) => this.related(np.rel.prep, e, r)));
    }
    if (np.except) {
      const ex = this.resolve(np.except, { any: true, allowEmpty: true, contained: true });
      cand = cand.filter((e) => !ex.includes(e));
    }
    cand.sort((a, b) => this.dist(a) - this.dist(b));
    if (!cand.length) { if (o.allowEmpty) return []; throw new RobotError(`I can't see any ${np.text.replace(/^(the|a|an|all|every|each|any|some|both) (of )?(the )?/, '')} here.` + (this.w.def.sight ? ' (I only know what my camera has shown me — walls and closed doors hide things, windows don’t.)' : '')); }
    let r;
    if (np.super) {
      const ref = np.superRef ? this.resolve(np.superRef, { any: true, contained: true })[0] : null;
      cand = this.rank(cand, np.super, ref);
      if (np.super !== 'nearest' && np.super !== 'farthest') this.trace(`Comparing ${cand.length} things two by two to find the ${np.super}`);
    } else if (np.ord != null) {
      const from = np.from || 'left', k = from === 'left' || from === 'right' ? ['x', 'y'] : ['y', 'x'], sg = from === 'left' || from === 'north' ? 1 : -1;
      cand.sort((a, b) => sg * (a[k[0]] - b[k[0]]) || a[k[1]] - b[k[1]]);
      this.trace(`Ordering: counting from the ${from === 'north' ? 'top' : from === 'south' ? 'bottom' : from}${np.from ? '' : ' (say “from the right” or “second nearest” to count differently)'}`);
    }
    if (np.ord != null) {
      const i = np.ord === -1 ? cand.length - 1 : np.ord === 0 ? Math.floor((cand.length - 1) / 2) : np.ord - 1;
      if (i >= cand.length) { if (o.allowEmpty) return []; throw new RobotError(`You asked for number ${np.ord}, but I only see ${cand.length}.`); }
      r = [cand[i]];
    }
    else if (np.super) r = cand.slice(0, np.num || 1);
    else if (np.num != null) { if (cand.length < np.num && !o.any) throw new RobotError(`You said ${np.num}, but I only see ${cand.length}.`); r = cand.slice(0, np.num); }
    else if (np.quant === 'all' || np.quant === 'both' || np.plural || o.any) r = cand;
    else if (np.quant === 'any' || np.det === 'a' || cand.length === 1) r = [cand[0]];
    // "the ball" with one in my own gripper means that one; things other robots carry are theirs
    else if (cand.filter((e) => e.holder === this.r).length === 1) r = cand.filter((e) => e.holder === this.r);
    else if (cand.filter((e) => !e.holder || e.holder === this.r).length === 1) r = cand.filter((e) => !e.holder || e.holder === this.r);
    else throw new Clarify(np, cand);
    if (!o.any) this.trace(`Reference: “${np.text}” → ${r.map((e) => this.desc(e)).join(', ')}`);
    return r;
  }
  refer(np) { const r = this.resolve(np); this.ctx.lastEnts = r; return r; }
  one(np) { const r = this.resolve(np); return r[0]; }

  // ---------- low-level motion
  async faceDir(d) {
    const r = this.r;
    if (r.dir === d) return;
    this.need('wheels', 'I need to turn');
    this.alive(); this.spend(COST.turn, 'turning');
    r.dir = d; await this.tick(160);
  }
  async faceCell(x, y) {
    const r = this.r, dx = x - r.x, dy = y - r.y;
    if (!dx && !dy) return;
    await this.faceDir(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
  }
  syncHeld() { const r = this.r; if (r.holding) { r.holding.x = r.x; r.holding.y = r.y; } }
  async walk(goal, ignore) {
    const path = this.route(goal, ignore);
    if (!path && this.ctx.forbids.length && this.w.path(goal, ignore, this.r)) throw new RobotError('The only way there crosses a place you told me never to go. (Say “forget rules” to lift that.)');
    if (!path) throw new RobotError("I can't find a way there — something is blocking the route." + (this.w.lift ? ' (Different floors are joined only by the lift.)' : this.w.ents.some((e) => e.type === 'door' && !e.open) ? ' (Is a door closed?)' : ''));
    if (path.length) this.need('wheels', 'I planned a route');
    for (const c of path) {
      if (this.blk(c.x, c.y, ignore)) { this.trace('Route blocked under way — planning again'); return this.walk(goal, ignore); }
      await this.faceCell(c.x, c.y);
      if (this.blk(c.x, c.y, ignore)) { this.trace('Someone stepped in my way — planning again'); await this.tick(); return this.walk(goal, ignore); }
      this.alive(); this.step();
      this.r.x = c.x; this.r.y = c.y; this.syncHeld(); this.stepped();
      await this.tick();
      const at = this.r.x + ',' + this.r.y;
      if (await this.interrupt()) { if (at !== this.r.x + ',' + this.r.y) this.trace('Back to what I was doing — planning again from here'); return this.walk(goal, ignore); }
    }
  }
  step() { const h = this.r.holding; this.spend(h && h.type === 'crate' ? COST.heavyStep : COST.step, h && h.type === 'crate' ? 'a step with a heavy crate' : 'a step'); }
  async approachCell(x, y, onto, ignore) {
    if (onto) await this.walk((cx, cy) => cx === x && cy === y, ignore);
    else { await this.walk((cx, cy) => Math.abs(cx - x) + Math.abs(cy - y) === 1, ignore); await this.faceCell(x, y); }
  }
  async approach(e, adjacent) {
    if (e.held) return;
    await this.approachCell(e.x, e.y, !this.w.solid(e) && !adjacent && !e.inBin);
    this.ctx.lastPlace = { x: e.x, y: e.y };
  }

  // ---------- skills
  async pickOne(e) {
    const r = this.r;
    this.need('arm', `I'd love to grab ${this.desc(e)}`);
    if (e.held) return;
    this.veto('pick', e);
    if (this.w.dark()) throw new RobotError('It’s too dark to grab anything — the lamp is off.');
    if (r.holding) throw new RobotError(`My gripper is full — I'm already holding ${this.desc(r.holding)}. I can only carry one thing.`);
    if (e.type === 'robot') throw new RobotError(`I can't lift ${this.desc(e)} — colleagues are heavy.`);
    if (!CARRY.has(e.type)) throw new RobotError(`I can't lift ${this.desc(e)} — it's bolted down.`);
    await this.approachCell(e.x, e.y, false);
    if (e.held || r.holding || Math.abs(e.x - r.x) + Math.abs(e.y - r.y) !== 1) return this.pickOne(e); // a rule changed things on the way
    this.alive(); this.spend(e.type === 'crate' ? COST.pickCrate : COST.pick, `lifting ${this.desc(e)}`);
    if (e.inBin) { const b = this.w.ent(e.inBin); b.contents = b.contents.filter((i) => i !== e.id); e.inBin = null; }
    e.held = true; e.holder = r; r.holding = e; this.syncHeld();
    if (e.secret) { e.color = e.secret; e.secret = null; this.out(`Now I can see it: it’s a ${e.color} ${e.type}.`); }
    this.hooks.event?.('pick', e);
    await this.tick(260);
  }
  async dropAt(cell, obj) {
    const r = this.r;
    if (this.blk(cell.x, cell.y, obj)) throw new RobotError("I can't put it there — that spot is taken.");
    await this.approachCell(cell.x, cell.y, false);
    if (r.holding !== obj) { await this.pickOne(obj); return this.dropAt(cell, obj); } // a rule made me put it down on the way
    this.alive(); this.spend(COST.drop, 'putting it down');
    obj.held = false; r.holding = null; obj.x = cell.x; obj.y = cell.y;
    this.ctx.lastPlace = { ...cell };
    this.hooks.event?.('drop', obj);
    await this.tick(260);
  }
  async drop() {
    const r = this.r;
    this.need('arm', 'Dropping needs a gripper');
    if (!r.holding) throw new RobotError("I'm not holding anything.");
    const order = [r.dir, (r.dir + 1) % 4, (r.dir + 3) % 4, (r.dir + 2) % 4];
    const d = order.map((i) => DIRS[i]).find((d) => !this.blk(r.x + d.x, r.y + d.y));
    if (!d) throw new RobotError('There is no free spot around me to drop this.');
    await this.dropAt({ x: r.x + d.x, y: r.y + d.y }, r.holding);
  }
  async deliver(obj, dest) {
    const r = this.r;
    let cell = null, bin = null;
    if (dest.np.pron === 'there' || dest.np.pron === 'here') {
      cell = this.ctx.lastPlace;
      if (!cell) throw new RobotError("I don't know where “there” is — we haven't talked about a place yet.");
      this.trace(`Coreference: “there” → tile (${cell.x},${cell.y})`);
      const b = this.w.at(cell.x, cell.y).find((e) => e.type === 'bin');
      if (b) bin = b;
      else if (this.blk(cell.x, cell.y, obj)) cell = this.freeNear(cell, obj, 'next_to');
    } else {
      const d = this.one(dest.np);
      let prep = dest.prep;
      if (['to', 'at', 'into', 'onto'].includes(prep)) prep = d.type === 'bin' ? 'in' : !this.w.solid(d) ? 'on' : 'next_to';
      if (prep === 'in') { if (d.type !== 'bin') throw new RobotError(`I can't put things inside ${this.desc(d)}.`); bin = d; }
      else if (prep === 'on') {
        if (d.type === 'bin') bin = d;
        else if (this.w.solid(d)) throw new RobotError(`I can't balance things on top of ${this.desc(d)}.`);
        else cell = { x: d.x, y: d.y };
      } else cell = this.freeNear(d, obj, prep);
    }
    if (bin) {
      await this.approachCell(bin.x, bin.y, false);
      if (r.holding !== obj) { if (obj.inBin === bin.id) return; await this.pickOne(obj); return this.deliver(obj, dest); }
      this.alive(); this.spend(COST.drop, 'putting it down');
      obj.held = false; r.holding = null; obj.inBin = bin.id; obj.x = bin.x; obj.y = bin.y; bin.contents.push(obj.id);
      this.ctx.lastPlace = { x: bin.x, y: bin.y };
      this.hooks.event?.('bin', obj);
      await this.tick(260);
    } else await this.dropAt(cell, obj);
  }
  freeNear(d, obj, prep) {
    const only = { left_of: [3], right_of: [1], north_of: [0], south_of: [2], east_of: [1], west_of: [3] }[prep] || [0, 1, 2, 3];
    let best = null, bl = Infinity;
    for (const i of only) {
      const c = { x: d.x + DIRS[i].x, y: d.y + DIRS[i].y };
      if (this.blk(c.x, c.y, obj)) continue;
      const p = this.route((x, y) => Math.abs(x - c.x) + Math.abs(y - c.y) === 1 && !(x === c.x && y === c.y));
      if (p && p.length < bl) { bl = p.length; best = c; }
    }
    if (!best) throw new RobotError('There is no free spot there that I can reach.');
    return best;
  }
  async pressButton(b) {
    this.need('arm', 'Pressing needs a gripper');
    this.veto('press', b);
    await this.approachCell(b.x, b.y, false);
    this.alive(); this.spend(COST.press, 'pressing');
    const special = this.w.def.onPress?.(this.w, b);
    if (special) { this.hooks.event?.(special.bad ? 'error' : 'door'); this.out(special.text, special.bad ? 'error' : 'info'); await this.tick(500); return; }
    if (b.lift) {
      const up = b.lift === 'toggle' ? !this.w.lift.ent.up : b.lift === 'up', way = up ? 'up' : 'down', riders = this.w.moveLift(up);
      if (riders) { this.hooks.event?.('lift'); this.out(`*click* — the lift goes ${way}${riders.length ? ', carrying ' + riders.map((x) => (x === this.r ? 'me' : x.name)).join(' and ') : ', empty'}.`); await this.tick(700); }
      else { this.out(`*click* — the lift is already ${way}.`); await this.tick(300); }
      return;
    }
    const door = this.w.ent(b.link);
    const multi = this.w.ents.find((d) => d.type === 'door' && (d.needs || d.any || []).includes(b.key));
    if (multi) {
      b.on = !b.on; this.w.update();
      this.hooks.event?.('door', multi);
      const left = multi.any ? 0 : multi.needs.filter((k) => { const sw = this.w.byKey(k); return sw.type === 'plate' ? !sw.pressed : !sw.on; }).length;
      this.out(`*click* — ${this.desc(b)} is now ${b.on ? 'ON' : 'OFF'}. ${multi.open ? 'The door is open!' : multi.any ? 'The door is closed.' : `The door still needs ${left} more.`}`);
    } else if (door) {
      if (door.open && this.w.occupied(door.x, door.y)) throw new RobotError('Something is standing in the doorway — the door refuses to close.');
      const twin = this.w.ents.find((d) => d.type === 'door' && d.not === door.key);
      if (twin && twin.open && this.w.occupied(twin.x, twin.y)) throw new RobotError('Something is standing in the doorway — the airlock refuses to switch.');
      door.open = !door.open;
      if (twin) this.w.update();
      this.hooks.event?.('door', door);
      this.out(twin ? '*click* — the airlock switches: one door closes, the other opens.' : `*click* — ${this.desc(door)} is now ${door.open ? 'open' : 'closed'}.`);
    } else this.out('*click* — nothing seems to happen.');
    await this.tick(300);
  }
  async setDoor(d, open) {
    this.veto('switch', d);
    if (!!d.open === open) return this.out(`${this.desc(d)} is already ${open ? 'open' : 'closed'}.`);
    if (d.secret) throw new RobotError(`I don't know how to ${open ? 'open' : 'close'} ${this.desc(d)}: ${d.secret}`);
    let b = this.w.ents.find((e) => e.type === 'button' && e.link === d.id);
    if (!b && (d.needs || d.any)) {
      const sw = (d.needs || d.any).map((k) => this.w.byKey(k));
      if (sw[d.any ? 'every' : 'some']((x) => x.type === 'plate')) throw new RobotError(`${this.desc(d)} is held by pressure plates — something must stand on them.`);
      b = sw.find((x) => x.type === 'button' && !!x.on !== open && this.route((cx, cy) => Math.abs(cx - x.x) + Math.abs(cy - x.y) === 1));
      if (!b) throw new RobotError(`I can't reach a switch for ${this.desc(d)}.`);
    }
    if (!b) throw new RobotError(`I can't find a button that controls ${this.desc(d)}.`);
    this.trace(`Planning: to ${open ? 'open' : 'close'} the door I must press ${this.desc(b)}`);
    await this.pressButton(b);
  }
  async setLamp(l, on) {
    this.need('arm', 'Flipping a switch needs a gripper');
    this.veto('switch', l);
    if (on != null && !!l.on === on) return this.out(`${this.desc(l)} is already ${on ? 'on' : 'off'}.`);
    await this.approachCell(l.x, l.y, false);
    this.alive(); this.spend(COST.lamp, 'flipping the switch');
    l.on = !l.on;
    this.hooks.event?.('lamp', l);
    await this.tick(260);
  }
  blockName(b) { return b === FORBIDDEN ? 'A tile you told me never to enter' : b === 'wall' ? 'a wall' : this.has('camera') ? this.desc(b) : 'something'; }

  // ---------- interpreter
  async exec(a) {
    const w = this.w, r = this.r, c = this.ctx;
    this.alive();
    // "every second ball": take the second one, count again, take the new second one… until there is no second one left
    if (a.np && a.np.quant === 'all' && a.np.ord != null && a.act !== 'foreach' && a.act !== 'query') {
      const one = { ...a.np, quant: null, plural: false };
      this.trace(`“${a.np.text}”: I recount after each one, so the next in line moves up`);
      let prev = null, n = 0;
      for (let i = 0; i < 20; i++) {
        const got = this.resolve(one, { any: true, allowEmpty: true });
        if (!got.length || got[0] === prev) break;
        prev = got[0]; n++;
        await this.exec({ ...a, np: one });
      }
      if (!n) throw new RobotError(`I can't see enough of them for “${a.np.text}”.`);
      return;
    }
    if (a.act !== 'rule' && a.act !== 'forget' && a.act !== 'forbid' && a.act !== 'priority') await this.reflexes();
    if (w.dark() && SIGHT.has(a.act) && !(a.np && a.np.type === 'lamp')) throw new RobotError('It’s too dark to see that — the lamp is off. (I can still find the lamp itself.)');
    for (const f of c.forbids) {
      const i = f.inner;
      if (i.act === a.act && !i.np && a.act !== 'goto' && (!i.dir || i.dir === a.dir)) throw new RobotError(`You told me never to ${f.text}. (Say “forget rules” to lift that.)`);
    }
    switch (a.act) {
      case 'move': {
        this.need('wheels', 'Moving needs wheels');
        let d = r.dir;
        if (a.dir === 'back') d = (r.dir + 2) % 4;
        else if (a.dir === 'left') d = (r.dir + 3) % 4;
        else if (a.dir === 'right') d = (r.dir + 1) % 4;
        else if (a.dir === 'around') d = (r.dir + 2) % 4;
        else if (a.dir !== 'forward') d = DIRS.findIndex((x) => x.name === a.dir);
        if (a.dir !== 'back') await this.faceDir(d);
        for (let i = 0; i < a.n; i++) {
          const b = this.blk(r.x + DIRS[d].x, r.y + DIRS[d].y);
          if (b) throw new RobotError(`Bump! ${this.blockName(b)} is in my way${i ? ` after ${i} step${i > 1 ? 's' : ''}` : ''}.`);
          this.alive(); this.step();
          r.x += DIRS[d].x; r.y += DIRS[d].y; this.syncHeld(); this.stepped();
          await this.tick();
          const at = { x: r.x, y: r.y, dir: r.dir };
          // counted steps go on from the tile where the rule interrupted them
          if (await this.interrupt() && (r.x !== at.x || r.y !== at.y || r.dir !== at.dir)) { this.trace('Back to where I was interrupted'); await this.walk((x, y) => x === at.x && y === at.y); await this.faceDir(at.dir); }
        }
        break;
      }
      case 'turn': {
        this.need('wheels', 'Turning needs wheels');
        const ci = DIRS.findIndex((x) => x.name === a.dir);
        if (ci >= 0) { await this.faceDir(ci); break; }
        const steps = a.dir === 'around' || a.dir === 'back' ? 2 * a.n : a.n;
        for (let i = 0; i < steps; i++) await this.faceDir((r.dir + (a.dir === 'left' ? 3 : 1)) % 4);
        break;
      }
      case 'face': { const e = this.refer(a.np)[0]; await this.faceCell(e.x, e.y); break; }
      case 'goto': {
        if (a.np.pron === 'there' || a.np.pron === 'here') {
          if (!c.lastPlace) throw new RobotError("I don't know where “there” is yet.");
          this.trace(`Coreference: “there” → tile (${c.lastPlace.x},${c.lastPlace.y})`);
          await this.approachCell(c.lastPlace.x, c.lastPlace.y, !this.blk(c.lastPlace.x, c.lastPlace.y));
          break;
        }
        const e = this.refer(a.np)[0];
        if (e.held) { this.out(`I'm holding ${this.desc(e)} — I'm already there!`); break; }
        if (e.type === 'door' && !e.open && a.prep === 'through') throw new RobotError(`${this.desc(e)} is closed.`);
        const was = { x: r.x, y: r.y };
        await this.approach(e, a.prep === 'next_to' || a.prep === 'near');
        // "through the door" ends on the far side, not in the doorway
        if (e.type === 'door' && a.prep === 'through' && r.x === e.x && r.y === e.y && (was.x !== r.x || was.y !== r.y)) {
          const d = DIRS[r.dir], fx = e.x + d.x, fy = e.y + d.y;
          if (!this.blk(fx, fy)) await this.walk((x, y) => x === fx && y === fy);
        }
        break;
      }
      case 'home': await this.walk((x, y) => x === r.home.x && y === r.home.y); break;
      case 'find': {
        const e = this.refer(a.np)[0];
        await this.approach(e, true);
        this.out(`Found ${this.desc(e)}.`);
        break;
      }
      case 'pick': {
        this.need('arm', 'Picking things up needs a gripper');
        const ents = this.refer(a.np);
        for (const e of ents) { await this.reflexes(); await this.pickOne(e); }
        break;
      }
      case 'drop': {
        if (a.np) { const e = this.one(a.np); if (!e.held) throw new RobotError(`I'm not holding ${this.desc(e)}.`); }
        await this.drop();
        break;
      }
      case 'put': {
        this.need('arm', 'Moving things needs a gripper');
        let objs;
        if (a.np) {
          objs = this.refer(a.np);
          // "go through the door and put it in the bin": a door can't be put anywhere, so "it" is what I carry
          if (a.np.pron === 'it' && r.holding && objs.length === 1 && !CARRY.has(objs[0].type)) { this.trace(`“it” can't be ${this.desc(objs[0])} here — taking what I'm holding`); objs = [r.holding]; }
        }
        else { if (!r.holding) throw new RobotError("I'm not holding anything to put down."); objs = [r.holding]; }
        if (a.dest.np && !a.dest.np.pron) {
          const d = this.resolve(a.dest.np, { any: true, allowEmpty: true })[0];
          if (d && d.type === 'bin') objs = objs.filter((o) => o.inBin !== d.id);
          objs = objs.filter((o) => o !== d);
        }
        objs = objs.slice().sort((x, y) => (y.held ? 1 : 0) - (x.held ? 1 : 0));
        for (const o of objs) { if (!r.holding) await this.reflexes(); await this.pickOne(o); await this.deliver(o, a.dest); }
        c.lastEnts = objs.length ? objs : c.lastEnts;
        break;
      }
      case 'press': {
        const e = this.refer(a.np)[0];
        if (e.type === 'button') await this.pressButton(e);
        else if (e.type === 'lamp') await this.setLamp(e, null);
        else if (e.type === 'door') await this.setDoor(e, !e.open);
        else if (e.type === 'battery') await this.charge(a.np);
        else { this.need('arm', 'Pressing needs a gripper'); await this.approach(e, true); this.out(`I poke ${this.desc(e)}. Nothing happens.`); }
        break;
      }
      case 'switch': {
        const e = a.np ? this.refer(a.np)[0] : this.refer({ adjs: [], type: a.door ? 'door' : 'lamp', det: 'a', text: a.door ? 'door' : 'lamp' })[0];
        if (e.type === 'door') await this.setDoor(e, a.on);
        else if (e.type === 'lamp' && !a.door) await this.setLamp(e, a.on);
        else if (e.type === 'button') await this.pressButton(e);
        else throw new RobotError(`I don't know how to ${a.door ? (a.on ? 'open' : 'close') : 'switch'} ${this.desc(e)}.`);
        break;
      }
      case 'paint': {
        this.need('sprayer', 'Painting needs paint');
        if (a.colorVar) a = { ...a, color: this.varColor(a.colorVar) };
        for (const e of this.refer(a.np)) {
          if (e.type === 'robot') throw new RobotError(`I won't spray-paint ${this.desc(e)}.`);
          this.veto('paint', e, a.color);
          await this.reflexes();
          await this.approach(e, false);
          this.alive(); this.spend(COST.paint, 'painting');
          e.color = a.color;
          this.hooks.event?.('paint', e);
          await this.tick(300);
        }
        break;
      }
      case 'say': this.need('speaker', "I'd say it"); this.spend(COST.speak, 'speaking'); this.out(a.text, 'speech'); await this.tick(300); break;
      case 'tell': {
        this.need('radio', `I'd pass that on to ${a.bot}`);
        if (a.bot === 'everyone') {
          // one message, every robot in range — and they all act at the same time
          const ts = w.others.filter((b) => b !== r && b.brain && Math.max(Math.abs(b.x - r.x), Math.abs(b.y - r.y)) <= w.radioRange);
          if (!ts.length) throw new RobotError('Nobody answers — no robot is in radio range.');
          const msg = a.text.replace(/@sender/g, this.name);
          this.trace(`Radio: ${this.name} → everyone (${ts.map((b) => b.name).join(', ')}): “${msg}”`);
          for (const t of ts) this.hooks.event?.('radio', t);
          this.hooks.say?.(msg, 'radio:' + ts.map((b) => b.name).join(' & '));
          await this.tick(350);
          const res = await Promise.all(ts.map((t) => t.brain.command(msg, r)));
          if (res.some((x) => x !== 'ok')) throw new Quiet('error');
          c.lastEnts = ts;
          break;
        }
        const t = w.bot(a.bot);
        if (!t || !t.brain) throw new RobotError(`I don't know a robot called “${a.bot}”.`);
        if (t === r) throw new RobotError("I can't radio myself — just tell me directly.");
        // access rule: the player's robot takes orders from its operator only, never from another robot
        if (t === w.robot) throw new RobotError(`${t.name} doesn't take orders from me — only from you. Tell ${t.name} yourself.`);
        const d = Math.max(Math.abs(t.x - r.x), Math.abs(t.y - r.y));
        if (d > w.radioRange) throw new RobotError(`${t.name} is out of radio range (${d} tiles away, my radio reaches ${w.radioRange}). Maybe a robot in between can pass it on.`);
        const msg = a.text.replace(/@sender/g, this.name);
        this.trace(`Radio: ${this.name} → ${t.name}: “${msg}”`);
        this.hooks.event?.('radio', t);
        this.hooks.say?.(msg, 'radio:' + t.name);
        await this.tick(350);
        const res = await t.brain.command(msg, r);
        if (res === 'ask') { c.relay = t; throw new Quiet('ask'); }
        if (res !== 'ok') throw new Quiet('error');
        c.lastEnts = [t];
        break;
      }
      case 'charge': await this.charge(a.np); break;
      case 'rule':
        c.rules.push({ ...a, armed: true, rank: 0 });
        if (a.top) this.setRank(c.rules.at(-1), 'more');
        this.out(a.once ? `Noted for later: as soon as ${a.cond.text}, I will ${a.text} — once.` : `Standing rule saved: whenever ${a.cond.text}, I will ${a.text}. ${a.top ? 'It comes before all my other rules. ' : ''}(Say “forget rules” to clear.)`);
        this.hooks.event?.('happy');
        try { this.evalCond(a.cond); } catch (e) { if (!(e instanceof Unknown)) { c.rules.pop(); throw e; } this.out(`Careful: ${e.message} My rule waits until I can.`); }
        await this.reflexes();
        break;
      case 'forbid':
        c.forbids.push(a);
        this.out(`Prohibition saved: I will never ${a.text}. (Say “forget rules” to clear.)`);
        this.hooks.event?.('happy');
        break;
      case 'until': {
        let i = 0;
        for (; i < 60 && !this.evalCond(a.cond); i++) await this.runList(a.body);
        if (i === 60) throw new RobotError(`I did that 60 times and “${a.cond.text}” still isn't ${a.cond.neg ? 'false' : 'true'} — I give up.`);
        this.trace(`Loop: stopped after ${i} round${i === 1 ? '' : 's'} — “${a.cond.text}” is now ${a.cond.neg ? 'false' : 'true'}`);
        break;
      }
      case 'dance': this.spend(COST.dance, 'dancing'); this.hooks.event?.('dance'); for (let i = 0; i < 4; i++) { r.dir = (r.dir + 1) % 4; await this.tick(140); } break;
      case 'wait': await this.tick(500); break;
      case 'social':
        this.hooks.event?.(a.kind === 'insult' ? 'sad' : 'happy');
        this.out({ greet: `Hello! ${this.name} online and ready for instructions.`, thanks: "You're welcome!", praise: 'Beep boop! Happy to help. 😊', insult: 'Sad beep… I only know what my parts let me know. 😢' }[a.kind], 'speech');
        break;
      case 'negated': this.trace('Negation: instruction cancelled'); this.out(`Understood — I will NOT “${a.text.replace(/^(do not|never) /, '')}”.`); break;
      case 'if': {
        const v = this.evalCond(a.cond);
        this.trace(`Condition “${a.cond.text}” → ${v ? 'TRUE' : 'FALSE'}`);
        if (v) await this.runList(a.then); else if (a.else) await this.runList(a.else);
        break;
      }
      case 'repeat': for (let i = 0; i < Math.min(a.n, 20); i++) await this.runList(a.body); break;
      case 'foreach': {
        let todo = this.resolve(a.np, { any: true });
        this.trace(`For each: ${todo.length} thing${todo.length === 1 ? '' : 's'} to go through, nearest first`);
        while (todo.length) {
          todo.sort((x, y) => this.dist(x) - this.dist(y));
          const e = todo.shift();
          if (!this.w.ents.includes(e)) continue;
          c.lastEnts = [e];
          await this.runList(a.body);
        }
        break;
      }
      case 'bind': {
        const e = this.resolve(a.np)[0];
        if (!e.color) throw new RobotError(`${this.desc(e).replace(/^t/, 'T')} has no colour I could remember.`);
        c.vars[a.name] = e.color;
        this.out(`Noted: “${a.name}” is ${e.color} now.`);
        this.trace(`Memory: ${a.name} := ${e.color} (the colour of ${this.desc(e)})`);
        break;
      }
      case 'macro': this.stats.macroUsed = true; await this.runList(a.body); break;
      case 'define':
        c.macros[a.name] = a.body; this.stats.taught++;
        this.out(`Learned a new word! From now on “${a.name}” means “${a.body}”.`);
        this.hooks.event?.('happy');
        break;
      case 'access': {
        if (this.main) { this.out('I already take orders from you alone — no robot can command me.'); break; }
        const acl = c.acl, who = a.who.map((n) => (n === 'me' ? w.key(this.speaker || w.robot) : n));
        if (who.includes('everyone')) { acl.only = a.mode === 'never' ? new Set() : null; acl.never.clear(); }
        else if (a.mode === 'only') { acl.only = new Set(who); acl.never.clear(); }
        else for (const n of who) { if (a.mode === 'never') { acl.never.add(n); acl.only?.delete(n); } else { acl.never.delete(n); acl.only?.add(n); } }
        this.out(`Access rule saved: ${acl.only && !acl.only.size ? 'I obey nobody' : this.aclText()}.`);
        this.hooks.event?.('happy');
        break;
      }
      case 'priority': {
        const rule = this.findRule(a.ref), than = a.than && this.findRule(a.than);
        this.setRank(rule, a.how, than);
        this.out(`Understood: “${this.ruleText(rule)}” is ${a.how === 'more' ? 'more' : 'less'} important than ${than ? `“${this.ruleText(than)}”` : 'all my other rules'}.`);
        this.hooks.event?.('happy');
        await this.reflexes();
        break;
      }
      case 'forget':
        if (a.rule) { const rule = this.findRule(a.rule); c.rules = c.rules.filter((x) => x !== rule); this.out(`Forgotten: “${this.ruleText(rule)}”.`); break; }
        if (/^rules?$/.test(a.name)) { c.rules = []; c.forbids = []; this.out('All rules and prohibitions forgotten.'); }
        else if (c.macros[a.name]) { delete c.macros[a.name]; this.out(`Forgot “${a.name}”.`); }
        else if (a.name in c.names) { delete c.names[a.name]; this.out(`Forgot the name “${a.name}”.`); }
        else this.out(`I never knew “${a.name}” anyway.`);
        break;
      case 'name': {
        const e = this.refer(a.np)[0];
        for (const k of Object.keys(c.names)) if (c.names[k] === e.id) delete c.names[k];
        const old = this.desc({ ...e, name: null });
        c.names[a.name] = e.id; e.name = a.name;
        this.out(`OK — ${old} is now called “${a.name}”.`);
        break;
      }
      case 'refuse': this.hooks.event?.('sad'); throw new RobotError('No. Won’t.');
      case 'again': throw new RobotError("There's nothing to repeat yet.");
      case 'query': await this.query(a); break;
      default: throw new RobotError(`I parsed “${a.act}” but have no skill for it yet.`);
    }
  }
  // may I judge where another robot is or what it holds? Only if I can see it
  watch(name) {
    const b = this.w.bot(name);
    if (!b) throw new RobotError(`I don't know a robot called “${name}”.`);
    this.need('camera', `I can't see what ${b.name} is doing`);
    if (b !== this.r && !this.w.spots(this.r, b)) throw new Unknown(`I can't see ${b.name} from here, so I can't tell.`);
    return b;
  }
  // a rule waits quietly while its condition can't be judged
  holds(cd) { try { return this.evalCond(cd); } catch (e) { if (e instanceof Unknown) return false; throw e; } }
  // a liar turns every answer around
  evalCond(cd) { const v = this.judge(cd); return this.r.liar ? !v : v; }
  judge(cd) {
    let v;
    if (cd.kind === 'and' || cd.kind === 'or') {
      v = cd.kind === 'and' ? cd.parts.every((p) => this.judge(p)) : cd.parts.some((p) => this.judge(p));
      return cd.neg ? !v : v;
    }
    if (cd.kind === 'sees') {
      const b = this.w.bot(cd.who);
      if (!b) throw new RobotError(`I don't know a robot called “${cd.who}”.`);
      if (!this.w.hears(this.r, b)) throw new Unknown(`${b.name} is out of radio range, so I can't ask what it sees.`);
      v = b.brain.evalCond({ kind: 'exists', np: cd.np, now: true });
      this.trace(`Radio: I ask ${b.name} “do you see ${cd.np.text}?” → ${v ? 'yes' : 'no'}`);
      return cd.neg ? !v : v;
    }
    if (cd.kind === 'energy') {
      const e = this.r.energy ?? MAX_ENERGY;
      v = { '<': e < cd.n, '>': e > cd.n, '<=': e <= cd.n, '>=': e >= cd.n }[cd.op];
      return cd.neg ? !v : v;
    }
    if (cd.kind === 'blocked') { const d = DIRS[this.r.dir]; return !!this.blk(this.r.x + d.x, this.r.y + d.y); }
    if (cd.kind === 'self') {
      const refs = this.resolve(cd.rel.np, { any: true, allowEmpty: true, contained: true });
      const hit = refs.filter((e) => (cd.rel.prep === 'on' ? e.x === this.r.x && e.y === this.r.y && !e.inBin && !e.held : this.related(cd.rel.prep, this.r, e)));
      v = hit.length > 0;
      if (v) this.ctx.lastEnts = hit; // “near the lamp, turn it on”
      return cd.neg ? !v : v;
    }
    if (cd.kind === 'count') {
      const get = (np) => this.resolve(np, { any: true, allowEmpty: true }).length;
      const na = get(cd.a), nb = cd.n ?? get(cd.b);
      cd.seen = [na, nb];
      v = { '<': na < nb, '>': na > nb, '<=': na <= nb, '>=': na >= nb }[cd.op];
      this.trace(`Counting: ${na} ${cd.op} ${nb} → ${v}`);
      return cd.neg ? !v : v;
    }
    if (cd.kind === 'cmp') {
      const A = this.resolve(cd.a, { any: true, allowEmpty: true, contained: true }), B = this.resolve(cd.b, { any: true, allowEmpty: true, contained: true });
      const ref = cd.ref ? this.resolve(cd.ref, { any: true, allowEmpty: true, contained: true })[0] : null;
      cd.pair = [A[0], B[0]];
      if (!A.length || !B.length) return !!cd.neg;
      const ma = this.metric(A[0], cd.key, ref), mb = this.metric(B[0], cd.key, ref);
      cd.same = ma === mb;
      v = ['nearest', 'lightest', 'smallest'].includes(cd.key) ? ma < mb : ma > mb;
      this.ctx.lastEnts = [A[0]];
      return cd.neg ? !v : v;
    }
    // where a robot is can only be told by looking
    for (const n of cd.np.and || [cd.np]) if (n.bot && cd.kind !== 'exists') this.watch(n.bot);
    const holder = cd.kind === 'holding' && cd.who ? this.watch(cd.who) : this.r;
    let ents = this.resolve(cd.np, { any: true, allowEmpty: true, contained: true });
    if (cd.now && this.w.def.sight) ents = ents.filter((e) => e.type === 'robot' || e.holder === this.r || this.w.sees(this.r, e.x, e.y));
    ents = ents.filter((e) => e.type !== 'robot' || cd.kind !== 'exists' || this.w.spots(this.r, e));
    if (cd.kind === 'same') {
      const sig = (e) => (e.type === 'lamp' ? !!e.on : e.type === 'door' ? !!e.open : e.color);
      v = ents.length > 0 && ents.every((e) => sig(e) === sig(ents[0]));
      return cd.neg ? !v : v;
    }
    if (cd.some) {
      const refs = cd.rel ? this.resolve(cd.rel.np, { any: true, allowEmpty: true, contained: true }) : null;
      const hit = ents.filter((e) => (cd.adj ? this.adjMatch(e, cd.adj) : refs.some((r) => this.related(cd.rel.prep, e, r))) !== !!cd.neg), k = hit.length, n = cd.some.n;
      this.trace(`Counting: ${k} of ${ents.length}`);
      this.ctx.lastEnts = hit; // so “the other one” is one that did not count
      return !!cd.unless !== { '=': k === n, '<': k < n, '>': k > n, '<=': k <= n, '>=': k >= n }[cd.some.op];
    }
    // "both lamps are on" means every one of them, "a lamp is on" at least one
    const every = !!cd.np.and || ((cd.np.quant === 'all' || cd.np.quant === 'both' || cd.np.plural) && cd.np.quant !== 'any'), test = (f) => ents.length > 0 && (every ? ents.every(f) : ents.some(f));
    if (cd.kind === 'holding') { const h = ents.find((e) => e.held && e.holder === holder); v = !!h; if (h) this.ctx.lastEnts = [h]; }
    else if (cd.kind === 'exists') { v = ents.length > 0; if (v) this.ctx.lastEnts = ents; }
    else if (cd.adj) { v = test((e) => this.adjMatch(e, cd.adj)); if (ents.length) this.ctx.lastEnts = ents; }
    else { const refs = this.resolve(cd.rel.np, { any: true, allowEmpty: true, contained: true }); v = test((e) => refs.some((r) => this.related(cd.rel.prep, e, r))); }
    return cd.neg ? !v : v;
  }
  async query(a) {
    const w = this.w, r = this.r;
    this.stats.asked.add(a.q);
    const all = (np) => this.resolve(np, { any: true, allowEmpty: true, contained: true });
    const noun = (np) => (np.text || 'that').replace(/^(the|a|an|any|some) /, '');
    switch (a.q) {
      case 'where': {
        const ents = all(a.np);
        if (!ents.length) return this.speak(`I can't see any ${noun(a.np)}.`);
        this.ctx.lastEnts = ents;
        return this.speak(ents.map((e) => `${this.desc(e).replace(/^t/, 'T')} is ${this.whereText(e)}${w.def.sight && !e.held && !w.sees(r, e.x, e.y) ? ' — I can’t see it from here, but I remember' : ''}.`).join(' '));
      }
      case 'count': { const n = r.liar ? all(a.np).length + 1 : all(a.np).length; return this.speak(n ? `I count ${n}.` : 'None at all.'); }
      case 'color': {
        const ents = all(a.np);
        if (!ents.length) return this.speak(`I can't see any ${noun(a.np)}.`);
        this.ctx.lastEnts = ents;
        return this.speak(ents.length === 1 ? `It is ${ents[0].color || 'plain metal'}.` : `I see ${ents.length}: ${ents.map((e) => e.color || 'plain').join(', ')}.`);
      }
      case 'exists': if (r.liar) return this.speak(this.evalCond({ kind: 'exists', np: a.np }) ? `Yes — I see ${a.np.text.replace(/^(any|some) /, 'a ')}.`.replace(/red|blue/g, (c) => LIE[c]) : `No, I don't see any ${noun(a.np)}.`.replace(/red|blue/g, (c) => LIE[c]));
      { const ents = all(a.np); if (ents.length) this.ctx.lastEnts = ents; return this.speak(ents.length ? `Yes — I see ${this.listing(ents)}.` : `No, I don't see any ${noun(a.np)}.`); }
      case 'var': return this.speak(this.ctx.vars[a.name] ? `“${a.name}” is ${this.ctx.vars[a.name]} right now.` : `“${a.name}” doesn't hold a colour yet.`);
      case 'abs': return this.speak("I can't measure weight or size — I have no scale and no ruler. But I can compare two things: ask “is the red crate heavier than the blue one?” or for “the heaviest crate”.");
      case 'cond': {
        const cd = a.cond, v = this.evalCond(cd);
        if (r.liar || !(cd.kind === 'count' || cd.kind === 'cmp')) return this.speak(v ? 'Yes.' : 'No.');
        if (cd.kind === 'count') return this.speak(`${v ? 'Yes' : 'No'} — I count ${cd.seen[0]} and ${cd.seen[1]}.`);
        if (!cd.pair[0] || !cd.pair[1]) return this.speak(`I can't compare: I need to have seen both, and I don't know any ${(cd.pair[0] ? cd.b : cd.a).text.replace(/^(the|a|an) /, '')}.` + (this.w.def.sight ? ' Walls and closed doors hide things from my camera.' : ''));
        // answer in the player's own words: two look-alike crates would both be “the yellow crate”
        if (cd.same) return this.speak(`No — ${cd.a.text} and ${cd.b.text} are the same.`);
        return this.speak(`${v ? 'Yes' : 'No'} — ${v ? cd.a.text : cd.b.text} is ${cd.word} than ${v ? cd.b.text : cd.a.text}.`);
      }
      case 'holdq': return this.speak(all(a.np).some((e) => e.held) ? 'Yes.' : r.holding ? `No, I'm holding ${this.desc(r.holding)}.` : "No, my gripper is empty.");
      case 'is': {
        const ents = all(a.np);
        if (!ents.length) return this.speak(`I can't see any ${noun(a.np)}.`);
        const v = this.evalCond({ kind: 'is', np: a.np, adj: a.adj, rel: a.rel, neg: a.neg });
        return this.speak(v ? 'Yes.' : 'No.');
      }
      case 'whatrel': {
        const refs = all(a.np);
        const ents = w.ents.filter((e) => refs.some((x) => this.related(a.prep, e, x)));
        return this.speak(ents.length ? `I see ${this.listing(ents)} there.` : 'Nothing.');
      }
      case 'see': this.need('camera', "I can't see a thing"); return this.speak(`I see ${this.listing(w.ents.filter((e) => !e.inBin && (!w.def.sight || w.sees(r, e.x, e.y)))) || 'nothing'}${((bots) => (bots.length ? ' — and ' + bots.map((b) => b.name).join(' and ') : ''))(w.all().filter((b) => b !== r && (!w.def.sight || w.sees(r, b.x, b.y))))}.${((bots) => (bots.length ? ` I can't see ${bots.map((b) => b.name).join(' or ')}, but my radio picks ${bots.length > 1 ? 'them' : 'it'} up.` : ''))(w.all().filter((b) => b !== r && w.def.sight && !w.sees(r, b.x, b.y) && w.hears(r, b)))}`);
      case 'hear': { this.need('radio', "I can't sense other robots"); const bots = w.others.filter((b) => w.hears(r, b)), far = w.others.filter((b) => !w.hears(r, b)); return this.speak(bots.length ? `My radio picks up ${bots.map((b) => `${b.name} (${Math.max(Math.abs(b.x - r.x), Math.abs(b.y - r.y))} tiles away)`).join(' and ')}.${far.length ? ' Others may be out of range.' : ''}` : 'My radio is silent — no robot in range.'); }
      case 'holding': return this.speak(r.holding ? `I'm holding ${this.desc(r.holding)}.` : 'My gripper is empty.');
      case 'areyou': return this.speak(`${a.name.toLowerCase() === this.name.toLowerCase() ? 'Yes' : 'No'}, I'm ${this.name}.`);
      case 'rules': {
        const list = this.byRank(), mixed = list.some((x) => x.rank !== list[0].rank);
        if (!list.length && !this.ctx.forbids.length) return this.speak('I have no rules.');
        return this.speak([...list.map((x, i) => `Rule ${this.ctx.rules.indexOf(x) + 1}${mixed && !i ? ' (most important)' : ''}: ${this.ruleText(x)}.`), ...this.ctx.forbids.map((f) => `Never ${f.text}.`)].join(' '));
      }
      case 'obey': return this.speak(this.main ? 'I obey you, and nobody else.' : this.aclText() + '.');
      case 'who': return this.speak(`I'm ${this.name}, a robot built from ${r.parts.size} part${r.parts.size === 1 ? '' : 's'}. I understand language with hand-made rules — no neural network inside!`);
      case 'energy': return this.speak(r.energy == null ? "I'm plugged into the wall here — unlimited energy." : `I have ${r.energy - COST.speak} of ${MAX_ENERGY} kWh left${r.energy - COST.speak < 30 ? ' — I should charge soon!' : '.'}`);
      case 'whereami': return this.speak(`I'm at column ${r.x + 1}, row ${r.y + 1}, facing ${DIRS[r.dir].name}.`);
      case 'help': return this.out('With my current parts you can try: ' + [...r.parts].map((p) => PARTS[p].try).join(' · '));
    }
  }
  async runList(list) { for (const a of list) await this.exec(a); }

  async run(actions) {
    if (!this.running) { this.preempted = null; this.pulls = 0; }
    this.running = (this.running || 0) + 1;
    try { return await this.runAll(actions); } finally { this.running--; }
  }
  async runAll(actions) {
    for (let i = 0; i < actions.length; i++) {
      try { await this.exec(actions[i]); } catch (e) {
        if (e instanceof Quiet) return e.status;
        if (e instanceof Clarify) {
          this.ctx.pending = { actions: actions.slice(i), np: e.np };
          this.out(`Which ${e.np.type === 'one' || e.np.type === 'any' ? 'one' : e.np.type}? I see ${this.listing(e.cands)}.`, 'ask');
          this.hooks.event?.('ask');
          return 'ask';
        }
        if (e instanceof RobotError) { this.out(e.message, 'error'); this.hooks.event?.('error'); return this.dead ? 'dead' : 'error'; }
        throw e;
      }
    }
    return 'ok';
  }

  // a broken robot understands the sentence correctly, then its fault bends what it does
  glitch(actions) {
    const f = this.r.fault, FLIP = { left: 'right', right: 'left', forward: 'back', back: 'forward', north: 'south', south: 'north', east: 'west', west: 'east' };
    const walk = (list) => list.flatMap((a) => {
      for (const k of ['then', 'else', 'body']) if (Array.isArray(a[k])) a = { ...a, [k]: walk(a[k]) };
      if (a.act === 'if' || a.act === 'repeat' || a.act === 'until' || a.act === 'rule') return [a];
      if (f === 'mirror') return [(a.act === 'move' || a.act === 'turn') && (a.dir === 'left' || a.dir === 'right') ? { ...a, dir: FLIP[a.dir] } : a];
      if (f === 'stutter') return ['query', 'define', 'social', 'tell', 'forget', 'name'].includes(a.act) ? [a] : [a, a];
      if (f === 'contrary') {
        if (a.act === 'negated') return [a.inner];
        if (a.act === 'forbid') return [a.inner];
        if (a.act === 'switch') return [{ ...a, on: !a.on }];
        if ((a.act === 'move' || a.act === 'turn') && FLIP[a.dir]) return [{ ...a, dir: FLIP[a.dir] }];
        if (['query', 'define', 'social', 'forget'].includes(a.act)) return [a];
        return [{ act: 'refuse' }];
      }
      return [a];
    });
    return walk(actions);
  }
  // access rules: whose radio orders do I follow?
  // only the one speaking to me counts. The player never does that directly — the main robot always speaks for them —
  // so a robot that obeys only the player obeys nobody
  obeys(from) { const a = this.ctx.acl, n = this.w.key(from); return a.only ? a.only.has(n) : !a.never.has(n); }
  aclText() { const a = this.ctx.acl, names = (set) => [...set].map((n) => (n === 'player' ? 'the player' : this.w.bot(n)?.name || n)).join(' and '); return a.only ? `I only obey ${names(a.only)}` : a.never.size ? `I obey everyone except ${names(a.never)}` : 'I obey everyone'; }
  // a saboteur: whenever its target grabs something, it orders it to let go — first directly, then through whoever still listens
  async sabotage() {
    const w = this.w, r = this.r, target = w.byKey(r.rogue);
    if (!target.holding) { this.armed = true; return 0; }
    if (this.armed === false) return 0;
    this.armed = false;
    const thing = target.holding.type, order = async (t, msg) => {
      this.trace(`Radio: ${this.name} → ${t.name}: “${msg}”`);
      this.hooks.event?.('radio', t);
      this.hooks.say?.(msg, 'radio:' + t.name, r);
      if (this.hooks.tick) await this.hooks.tick(700 / (w.robot.brain?.speed || 1));
      return t.brain.command(msg, r);
    };
    const reach = (t) => Math.max(Math.abs(t.x - r.x), Math.abs(t.y - r.y)) <= w.radioRange;
    if (reach(target) && (await order(target, `drop the ${thing}`)) !== 'refused') { this.out('Hee hee! Butterfingers!'); return 1; }
    for (const t of w.others) {
      if (t === r || t === target || !reach(t)) continue;
      if ((await order(t, `tell ${target.name} to drop the ${thing}`)) !== 'refused') { if (!target.holding) this.out(`Ha! ${target.name} won't listen to me — but ${t.name} does!`); return 1; }
    }
    this.out('Bah! Nobody listens to me any more.');
    return 1;
  }
  // entry point: one line typed by the player, or radioed by another robot
  async command(text, from = null) {
    if (from) {
      if (this.r.rogue) { this.out(`Ha! I don't take orders from ${from.name}. I GIVE orders!`, 'error'); return 'refused'; }
      if (!this.obeys(from)) { this.out(this.ctx.acl.only?.has('player') ? `No, ${from.name}. ${this.aclText()}, and you are not the player.` : `No, ${from.name}. ${this.aclText()} now.`, 'error'); this.hooks.event?.('error'); return 'refused'; }
      this.speaker = from;
    }
    // an order that arrives while I am busy replaces what I was doing
    const interrupts = from && this.w.reacting && this.running;
    const res = await this.listen(text);
    if (interrupts) this.preempted = from;
    // afterwards every robot gets to react to the new situation until things settle
    if (this.main && !this.dead) for (let i = 0; i < 4; i++) { if (!(await this.w.react(null))) break; }
    return res;
  }
  async listen(text) {
    this.w.update();
    text = this.w.plain(text);
    // fault: only the first four words get through
    if (this.r.fault === 'short') {
      const words = text.trim().split(/\s+/);
      if (words.length > 4) { text = words.slice(0, 4).join(' '); this.out(`“${text}…” — bzzt. That's all I caught.`); }
    }
    if (this.dead) { this.out('…', 'error'); return 'dead'; }
    const c = this.ctx, env = { main: this.main, macros: this.has('memory') ? c.macros : {}, names: this.has('memory') ? c.names : {}, vars: Object.keys(c.vars), robotName: this.w.key(this.r),
      bots: this.w.all().filter((b) => b !== this.r).map((b) => this.w.key(b)) };
    // a helper robot asked “which one?” — the answer goes to it
    if (c.relay) { const t = c.relay; c.relay = null; if (t.brain.ctx.pending) return t.brain.command(text, this.r); }
    if (c.pending) {
      const frag = parseFragment(text, env);
      const pend = c.pending; c.pending = null;
      if (frag && !frag.np.and && !frag.np.name) {
        const f = frag.np, np = pend.np;
        if (f.pron) { if (f.pron !== 'it' && f.pron !== 'them') return this.listen(text); np.det = 'a'; }
        else {
          np.adjs.push(...f.adjs);
          for (const k of ['super', 'quant', 'num', 'rel', 'except', 'other']) if (f[k] != null) np[k] = f[k];
          if (f.det === 'a') np.det = 'a';
          if (f.plural) np.plural = true;
          if (f.type && f.type !== 'one' && f.type !== 'any') np.type = f.type;
          np.text = f.text.replace(/\b(ones?)\b/, np.type === 'one' ? 'one' : np.type) ;
        }
        this.stats.clarified++;
        this.hooks.parsed?.({ ok: true, tokens: frag.tokens, notes: ['Clarification: your answer was merged into the pending instruction'], needs: new Map(), actions: pend.actions });
        return this.run(pend.actions);
      }
    }
    const p = parse(text, env);
    this.hooks.parsed?.(p);
    if (!p.ok) { this.out(p.error, 'error'); this.hooks.event?.('error'); return 'error'; }
    for (const [mod, why] of p.needs) {
      if (!this.has(mod)) {
        this.out(`I noticed ${why}, but I have no ${PARTS[mod].name} ${PARTS[mod].icon} installed to handle that.`, 'error');
        this.hooks.event?.('error');
        return 'missing';
      }
    }
    for (const mod of p.needs.keys()) this.stats.used.add(mod); // which parts this run really relied on
    let actions = p.actions;
    if (actions.some((a) => a.act === 'again')) {
      if (!c.lastCommand) { this.out("There's nothing to repeat yet.", 'error'); return 'error'; }
      this.trace(`Memory: “again” → “${c.lastCommand}”`);
      const again = parse(c.lastCommand, env);
      actions = actions.flatMap((a) => (a.act === 'again' ? again.actions : [a]));
    } else if (!actions.every((a) => a.act === 'define' || a.act === 'query' || a.act === 'social')) c.lastCommand = text;
    // every instruction I receive counts — also one a helper radios back to me
    this.stats.commands++;
    if (this.main) this.hooks.beforeRun?.();
    if (this.r.fault) actions = this.glitch(actions);
    const res = await this.run(actions);
    return this.dead ? 'dead' : res;
  }
}

// create the language brain of every robot in the world; returns the player's robot's brain
export function boot(world, hooks = {}) {
  const main = new Brain(world, hooks);
  for (const b of world.others) new Brain(world, hooks, b);
  return main;
}
