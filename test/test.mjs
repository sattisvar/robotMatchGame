// node test/test.mjs — solves every mission through the NLP pipeline and checks a batch of sentences.
import { parse } from '../js/nlp.js';
import { World, Brain, PARTS } from '../js/sim.js';
import { LEVELS } from '../js/levels.js';

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL', msg); } };
const SOLUTIONS = {
  steps: [['go forward 4', 'go north 2']],
  eyes: [['go to the blue pad']],
  hand: [['put the battery in the bin'], ['grab the battery', 'drop the battery into the basket']],
  speak: [['what do you see?', 'where is the battery?'], ['how many balls are there', 'is the lamp on?']],
  chain: [['press the button then go to the green pad'], ['go to the green pad after you open the door']],
  it: [['pick up the ball', 'the red one', 'put it in the bin', 'pick up the battery, take it to the yellow pad and drop it there'],
    ['put the red ball in the bin and bring the battery to the yellow pad']],
  where: [['put the crate next to the lamp on the green pad'], ['take the farthest crate to the green pad']],
  all: [['put all the red balls in the bin'], ['put every ball except the blue ones in the bin']],
  if: [['if the lamp is on, go to the red pad, otherwise go to the blue pad'], ['go to the blue pad unless the lamp is on', 'if the lamp is lit then go to the red pad']],
  learn: [['tidy means put all the balls in the bin', 'tidy'], ['when I say cleanup, put every ball in the bin', 'please cleanup']],
  charge: [['charge then go to the green pad'], ['if your energy is below 30, recharge', 'go to the green pad'], ['use the battery', 'go to the green pad']],
  haul: [['whenever your energy is below 35, charge', 'put all the balls in the bin'], ['charge', 'put two balls in the bin', 'charge yourself with the full battery', 'put all the balls in the bin']],
  paint: [['piant all the craets blue'], ['paint the nearest crate blue', 'paint the other ones blue']],
};
async function play(level, cmds, verbose) {
  const w = new World(level);
  const upto = LEVELS.indexOf(level);
  LEVELS.slice(0, upto + 1).forEach((l) => l.part.forEach((p) => w.parts.add(p)));
  if (level.sandbox) Object.keys(PARTS).forEach((p) => w.parts.add(p));
  const log = [];
  const b = new Brain(w, { say: (t, k) => log.push(`[${k}] ${t}`), trace: (t) => log.push('  ~ ' + t) });
  b.hooks.beforeRun = () => { if (b.stats.commands === 1 && level.onFirstCommand) level.onFirstCommand(w); };
  for (const c of cmds) { log.push('> ' + c); await b.command(c); }
  if (verbose) console.log(log.join('\n'));
  return { w, b, log };
}
for (const level of LEVELS) {
  for (const sol of SOLUTIONS[level.id] || []) {
    for (let rep = 0; rep < (level.id === 'if' ? 6 : 1); rep++) {
      const { w, b, log } = await play(level, sol);
      const won = level.goal(w, b.stats);
      if (!won) { fails++; console.log(`FAIL level ${level.id}: ${JSON.stringify(sol)}\n${log.join('\n')}`); }
    }
  }
  console.log('level', level.id, 'ok');
}
// sandbox behaviours
const sb = LEVELS.at(-1);
const checks = [
  [['open the door and go to the purple pad'], (w) => w.robot.x === w.byKey('p').x && w.robot.y === w.byKey('p').y],
  [['put every ball except the blue ones in the bin then paint the bin pink'], (w) => w.byKey('n').color === 'pink' && w.byKey('n').contents.length === 2],
  [['turn on the lamp', 'is the lamp on?'], (w, b, log) => w.byKey('l').on && log.at(-1).includes('Yes')],
  [['switch the light on then turn it off'], (w) => !w.byKey('l').on],
  [['call the yellow crate bob', 'paint bob green', 'where is bob?'], (w) => w.byKey('c').color === 'green'],
  [['pick up the ball', 'the big one', 'what are you holding?'], (w, b, log) => log.at(-1).includes('blue big ball')],
  [['repeat 2 times: turn left'], (w) => w.robot.dir === 3],
  [['go east 2 and go north twice'], (w) => w.robot.x === 3 && w.robot.y === 3],
  [['how many balls are there?'], (w, b, log) => log.at(-1).includes('3')],
  [['put the yellow crate next to the lamp'], (w) => Math.abs(w.byKey('c').x - w.byKey('l').x) + Math.abs(w.byKey('c').y - w.byKey('l').y) === 1],
  [["don't paint the bin red"], (w) => w.byKey('n').color === null],
  [['paint all the balls that are not blue green'], (w) => w.ents.filter((e) => e.type === 'ball' && e.color === 'green').length === 2],
  [['pick up the nearest battery', 'go home', 'drop it', 'again'], (w, b, log) => /not holding/.test(log.at(-1))],
  [['party means dance and say woohoo', 'party'], (w, b, log) => log.some((l) => l.includes('[speech] woohoo'))],
  [['what is in the bin?', 'open the door then put the farthest battery in the bin', 'what is in the bin?'], (w, b, log) => log.at(-1).includes('battery')],
  [['if there is a ball next to the bin, paint it purple'], (w) => true],
  [['open the door', 'grab the red crate, then put it left of the plant'], (w) => w.byKey('k').x === w.byKey('t').x - 1 && w.byKey('k').y === w.byKey('t').y],
  [['fetch the yellow crate and drop it'], (w) => !w.robot.holding],
  [['hello bolt', 'good robot', 'who are you?'], (w, b, log) => log.at(-1).includes('Bolt')],
  [['open the door, then paint both crates white'], (w) => w.byKey('c').color === 'white' && w.byKey('k').color === 'white'],
  [['go to the door'], (w, b, log) => true],
  [['go to the pad'], (w, b, log) => log.at(-1).includes('[error]')],
];
for (const [cmds, fn] of checks) {
  const { w, b, log } = await play(sb, cmds);
  if (!fn(w, b, log)) { fails++; console.log('FAIL sandbox', JSON.stringify(cmds), '\n' + log.join('\n')); }
}
// energy: running dry shuts the robot down; costs are charged
{
  const lv = LEVELS.find((l) => l.id === 'charge');
  const { w, b, log } = await play(lv, ['go to the green pad', 'charge']);
  ok(b.dead && w.robot.energy === 0 && !lv.goal(w, b.stats), 'robot should die without charging: ' + log.join(' / '));
  const r2 = await play(lv, ['how much energy do you have?', 'charge', 'energy level', 'paint the pad red']);
  ok(r2.log.some((l) => l.includes('5 of 100')), 'energy answer: ' + r2.log.join(' / '));
  ok(r2.w.robot.energy < 100 && r2.w.byKey('q').empty, 'battery emptied');
  const r3 = await play(LEVELS.find((l) => l.id === 'haul'), ['put all the balls in the bin']);
  ok(r3.b.dead, 'long haul without rule should deplete');
  const r4 = await play(LEVELS.at(-1), ['dance', 'dance', 'dance', 'dance']);
  ok(r4.w.robot.energy === 10 && /Not enough energy/.test(r4.log.at(-1)), 'unaffordable action refused: ' + r4.log.at(-1));
}
// missing-module feedback
{
  const { log } = await play(LEVELS[2], ['pick up the ball and drop it']);
  ok(log.at(-1).includes('Sequencer') || log.at(-1).includes('Coreference'), 'missing module msg: ' + log.at(-1));
}
ok(!parse('flibber the wotsit').ok, 'nonsense rejected');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
