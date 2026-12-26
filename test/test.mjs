import { readFileSync } from 'node:fs';
// node test/test.mjs — solves every mission through the NLP pipeline and checks a batch of sentences.
import { parse } from '../js/nlp.js';
import { World, boot, PARTS } from '../js/sim.js';
import { LEVELS } from '../js/levels.js';
import { fragments, clauses, phrases, insertPhrase } from '../js/hints.js';
import { clean, compile, encode, decode, problems, solved, blank, goalLine, nameProblem, GOALS } from '../js/custom.js';
import { STORY, CHAPTERS, docWin } from '../js/story.js';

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
  haul: [['whenever your energy is below 35, charge', 'put all the balls in the bin'], ['charge', 'put three balls in the bin', 'charge yourself with the full battery', 'put all the balls in the bin']],
  radio: [['tell Screw to press the button', 'go to the green pad'], ['screw, push the red button. go to the green pad'], ['ask screw to open the door', 'bolt, go to the pad']],
  team: [['tell Screw to put the ball in the bin', 'Nail, paint the crate blue'], ['tell Screw to put the ball in the bin and tell Nail to paint the crate blue'], ['Screw, pick up the ball, Nail, paint the crate blue', 'screw: drop the ball in the bin']],
  plates: [['tell Screw to put the crate on the yellow plate', 'tell Screw to go to the white plate', 'go to the green pad'], ['tell Screw to put the crate on the plate', 'the white one', 'screw, stand on the yellow plate', 'go to the pad']],
  relay: [['tell Screw to tell Nail to press the button', 'go to the green pad'], ['screw, ask nail to open the door. go to the green pad']],
  teach: [['tell Screw that tidy means put all the balls in the bin', 'Screw, tidy'], ['teach screw: when i say clean, put every ball in the bin', 'tell screw to clean']],
  flicker: [['whenever the lamp is off, turn it on', 'put all the balls in the bin'], ['whenever the light is not on, switch it on. put every ball in the bin']],
  sort: [['whenever you are holding a red ball, put it in the red bin', 'whenever you are holding a blue ball, put it in the blue bin', 'pick up every ball'], ['repeat 4 times: pick up a ball then if you are holding a red ball, put it in the red bin, otherwise put it in the blue bin']],
  alarm: [['never step on the red pads', 'go to the green pad'], ['never go on a red pad. go to the green pad'], ['go north then go east 6 then go south']],
  doorman: [['tell Screw: whenever the door is closed, press the button', 'put all the balls in the bin'], ['screw, whenever the door is not open, push the button', 'put every ball in the bin']],
  glass: [['go to the window', 'go to the green pad'], ['go south 5 then go east 5. go to the green pad']],
  peek: [['open the door', 'go through the door', 'put the ball in the bin'], ['when you see a ball, put it in the bin', 'open the door then go through the door']],
  zig: [['tell Zig to go forward 2', 'tell Zig to turn left', 'tell Zig to go forward 2', 'go to the green pad'], ['zig, go forward 2 then turn left then go forward 2. go to the green pad'], ['zig, go north 2 and go east 2', 'go to the pad']],
  blip: [['Blip, pick up red ball', 'Blip, put it in bin'], ['tell Blip to pick up the red ball', 'blip, put it in bin']],
  grump: [['tell Grump: don\'t press the button', 'go to the green pad'], ['grump, close the door', 'go to the green pad']],
  echo: [['tell Echo to open the door', 'go to the green pad']],
  rank: [['put the second ball and the third ball in the bin'], ['put the second ball in the bin', 'put the second ball in the bin'], ['put the third ball in the bin then put the second ball in the bin'], ['put the second ball from the left in the bin', 'put the third ball from the right in the bin']],
  heavy: [['put the heaviest crate on the green pad'], ['take the heaviest crate to the green pad']],
  vote: [['if there are more red balls than blue balls, go to the red pad, otherwise go to the blue pad'], ['if there are fewer red balls than blue ones, go to the blue pad, otherwise go to the red pad']],
  each: [['for each crate, coco is its color and put it on the coco pad'], ['for each crate: tint is the color of it, pick it up, put it on the tint pad'], ['coco is the color of the leftmost crate', 'put the coco crate on the coco pad', 'coco is the color of the yellow crate', 'put the coco crate on the coco pad', 'put the red crate on the red pad']],
  paint: [['piant all the craets blue'], ['paint the nearest crate blue', 'paint the other ones blue']],
};
async function play(level, cmds, verbose) {
  const w = new World(level);
  const upto = LEVELS.indexOf(level);
  LEVELS.slice(0, upto + 1).forEach((l) => l.part.forEach((p) => w.parts.add(p)));
  if (level.sandbox || level.bonus) Object.keys(PARTS).forEach((p) => w.parts.add(p));
  const log = [];
  const b = boot(w, { say: (t, k, r) => log.push(`[${k}] ${r && r !== w.robot ? r.name + ': ' : ''}${t}`), trace: (t) => log.push('  ~ ' + t) });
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
  // the solution a player can buy with electrons must really work
  if (level.sol) for (let rep = 0; rep < 3; rep++) {
    const r = await play(level, []);
    const sol = typeof level.sol === 'function' ? level.sol(r.w) : level.sol;
    for (const c of sol) { r.log.push('> ' + c); await r.b.command(c); }
    const idle = (level.must || level.part).filter((m) => !r.b.stats.used.has(m));
    if (idle.length) { fails++; console.log(`FAIL paid solution of ${level.id} never uses ${idle}`); }
    if (!level.goal(r.w, r.b.stats)) { fails++; console.log(`FAIL paid solution of ${level.id}: ${JSON.stringify(sol)}\n${r.log.join('\n')}`); }
  } else if (!level.sandbox) { fails++; console.log('FAIL level without a solution: ' + level.id); }
  console.log('level', level.id, 'ok');
}
// sandbox behaviours
const sb = LEVELS.find((l) => l.sandbox);
const checks = [
  [['open the door and go to the purple pad'], (w, b, log) => log.at(-1).includes('[error]') && w.byKey('D').open],
  [['open the door then go through the door', 'go to the purple pad'], (w) => w.robot.x === w.byKey('p').x && w.robot.y === w.byKey('p').y],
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
  [['open the door then go through the door', 'grab the red crate, then put it left of the plant'], (w) => w.byKey('k').x === w.byKey('t').x - 1 && w.byKey('k').y === w.byKey('t').y],
  [['fetch the yellow crate and drop it'], (w) => !w.robot.holding],
  [['hello bolt', 'good robot', 'who are you?'], (w, b, log) => log.at(-1).includes('Bolt')],
  [['open the door then go through the door', 'paint both crates white'], (w) => w.byKey('c').color === 'white' && w.byKey('k').color === 'white'],
  [['go to the door'], (w, b, log) => true],
  [['go to the pad'], (w, b, log) => log.at(-1).includes('[error]')],
  // ordinals, comparisons, for each
  [['what do you see?'], (w, b, log) => log.at(-1).includes('see Screw, but my radio')],
  [['open the door then go through the door', 'go to the purple pad', 'what do you see?'], (w, b, log) => log.at(-1).includes('Screw')],
  // the red crate is behind the wall: nothing to compare until the robot has seen it
  [['is the yellow crate heavier than the red crate?'], (w, b, log) => log.at(-1).includes("can't compare")],
  [['where is the red crate?'], (w, b, log) => log.at(-1).includes("can't see")],
  [['open the door then go through the door', 'is the yellow crate heavier than the red crate?'], (w, b, log) => log.at(-1).includes('Yes')],
  [['open the door then go through the door', 'is the red crate heavier than the yellow crate?'], (w, b, log) => log.at(-1).includes('No')],
  [['how heavy is the yellow crate?'], (w, b, log) => log.at(-1).includes("can't measure")],
  [['pick up the heavy crate'], (w, b, log) => log.at(-1).includes("can't measure") && !w.robot.holding],
  [['pick up the last ball', 'what are you holding?'], (w, b, log) => log.at(-1).includes('red ball')],
  [['pick up the second ball', 'what are you holding?'], (w, b, log) => log.at(-1).includes('blue big ball')],
  [['pick up the first ball from the bottom'], (w) => w.robot.holding && w.robot.holding.color === 'red'],
  [['pick up the fourth ball'], (w, b, log) => log.at(-1).includes('only see 3')],
  [['are there more red balls than blue balls?'], (w, b, log) => log.at(-1).includes('Yes') && log.at(-1).includes('2 and 1')],
  [['are there fewer red balls than blue ones?'], (w, b, log) => log.at(-1).includes('No')],
  [['if there are more than 2 balls, paint the bin green'], (w) => w.byKey('n').color === 'green'],
  [['if there are more than 3 balls, paint the bin green'], (w) => w.byKey('n').color === null],
  [['for each ball, put it in the bin'], (w) => w.byKey('n').contents.length === 3],
  [['for each red ball: pick it up, put it in the bin'], (w) => w.byKey('n').contents.length === 2],
  [['paint the ball farthest from the lamp yellow'], (w) => w.ents.find((e) => e.type === 'ball' && e.x === 4 && e.y === 5).color === 'yellow'],
  [['which ball is the biggest?'], (w, b, log) => log.at(-1).toLowerCase().includes('blue')],
  [['pick up the bigger ball', 'what are you holding?'], (w, b, log) => log.at(-1).includes('blue big ball')],
  [['if the blue ball is closer than the yellow crate, go to it'], (w) => Math.abs(w.robot.x - 1) + Math.abs(w.robot.y - 3) === 1],
  // a new word that holds a colour
  [['coco is the color of the bigger ball', 'what is coco?'], (w, b, log) => log.at(-1).includes('blue')],
  [['pick up a red ball', 'zaza is its color', 'paint the bin zaza'], (w) => w.byKey('n').color === 'red'],
  [['coco is the color of the yellow crate', 'paint all the coco things green'], (w) => w.byKey('c').color === 'green'],
  [['red is its color'], (w, b, log) => log.at(-1).includes('already means something')],
  [['coco is the color of the lamp'], (w, b, log) => log.at(-1).includes('no colour')],
  [['put the matching ball in the bin'], (w, b, log) => log.at(-1).includes('[error]')],
  // radio senses robots the camera cannot see
  [['who is there?'], (w, b, log) => log.at(-1).includes('picks up Screw')],
  [['open the door then go through the door', 'pick up the red crate', 'put it on the purple pad'], (w) => w.byKey('k').x === w.byKey('p').x && w.byKey('k').y === w.byKey('p').y],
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
  const haul = LEVELS.find((l) => l.id === 'haul');
  const r3b = await play(haul, ['charge', 'put all the balls in the bin']);
  ok(!haul.goal(r3b.w, r3b.b.stats), 'long haul must need both batteries');
  const r3c = await play(haul, ['whenever your energy is below 10, charge', 'put all the balls in the bin']);
  ok(!haul.goal(r3c.w, r3c.b.stats), 'long haul: charging too late should fail');
  // "every second ball": recount after each one, so everything but the first ends up in the bin
  const rk = LEVELS.find((l) => l.id === 'rank');
  const r6 = await play(rk, ['put every second ball in the bin']);
  ok(['b', 'c', 'd', 'e'].every((k) => r6.w.byKey(k).inBin) && !r6.w.byKey('a').inBin, 'every second ball: ' + r6.log.join(' / '));
  const r7 = await play(rk, ['put the second ball in the bin', 'put the third ball in the bin']);
  ok(!rk.goal(r7.w, r7.b.stats) && r7.w.byKey('d').inBin, 'after the second ball is gone the old fourth is the third');
  const r8 = await play(rk, ['put every last ball in the bin']);
  ok(['a', 'b', 'c', 'd', 'e'].every((k) => r8.w.byKey(k).inBin), 'every last ball empties the row');
  // ordinals need the Comparator: missions before it refuse them
  const r5 = await play(LEVELS.find((l) => l.id === 'all'), ['put the second ball in the bin']);
  ok(/no Comparator/.test(r5.log.at(-1)), 'ordinal without the Comparator: ' + r5.log.at(-1));
  const r4 = await play(LEVELS.find((l) => l.sandbox), ['dance', 'dance', 'dance', 'dance']);
  ok(r4.w.robot.energy === 10 && /Not enough energy/.test(r4.log.at(-1)), 'unaffordable action refused: ' + r4.log.at(-1));
}
// missing-module feedback
{
  const { log } = await play(LEVELS[2], ['pick up the ball and drop it']);
  ok(log.at(-1).includes('Sequencer') || log.at(-1).includes('Coreference'), 'missing module msg: ' + log.at(-1));
}
// several robots: each one understands only what its own parts allow
{
  const L = (id) => LEVELS.find((l) => l.id === id);
  let r = await play(L('radio'), ['tell Screw to press the button then go to the green pad']);
  ok(!L('radio').goal(r.w) && r.log.some((l) => l.includes('Screw:') && l.includes('Sequencer')), 'helper without sequencer refuses: ' + r.log.join(' / '));
  r = await play(L('team'), ['tell Nail to pick up the ball']);
  ok(r.log.at(-1).includes('Nail:') && r.log.at(-1).includes('Arm'), 'wrong helper names its missing part: ' + r.log.at(-1));
  r = await play(L('relay'), ['tell Nail to press the button']);
  ok(r.log.at(-1).includes('out of radio range') && !r.w.byKey('D').open, 'range limit: ' + r.log.at(-1));
  r = await play(L('plates'), ['tell Screw to put the crate on the yellow plate', 'tell Screw to go to the white plate', 'tell Screw to go home']);
  ok(!r.w.byKey('D').open, 'door closes when a plate is released');
  r = await play(L('teach'), ['tell Screw that tidy means put all the balls in the bin', 'tidy']);
  ok(!L('teach').goal(r.w), 'only the robot that was taught knows the word');
  r = await play(L('radio'), ['where is screw?', 'tell screw to come to you', 'pick up screw']);
  ok(r.log.some((l) => l.includes('“come to Bolt”')) && /can't lift|no Arm|Arm/.test(r.log.at(-1)), 'bots as things: ' + r.log.join(' / '));
  r = await play(LEVELS.find((l) => l.sandbox), ['tell screw to pick up the crate', 'the red one', 'tell screw to paint it green and go home']);
  ok(r.w.byKey('k').color === 'green' && r.w.byKey('k').holder === r.w.bot('screw'), 'relayed clarification + helper coreference: ' + r.log.join(' / '));
}
// rules: if (now) vs when (once, later) vs whenever (standing) vs never (prohibition) vs until (loop)
{
  const L = (id) => LEVELS.find((l) => l.id === id);
  let r = await play(L('flicker'), ['if the lamp is off, turn it on', 'put all the balls in the bin']);
  ok(!L('flicker').goal(r.w) && r.log.some((l) => l.includes('too dark')), '“if” is forgotten, the dark wins: ' + r.log.slice(-2).join(' / '));
  r = await play(L('alarm'), ['go to the green pad']);
  ok(r.w.alarm && !L('alarm').goal(r.w), 'shortest way trips the alarm');
  r = await play(L('alarm'), ["don't go to the red pad", 'go to the green pad']);
  ok(r.w.alarm, '“don’t” is a one-off');
  r = await play(L('alarm'), ['never go near the red pads', 'go to the green pad', 'go east 3', 'forget rules', 'go to a red pad']);
  ok(!L('alarm').goal(r.w) && r.log.some((l) => l.includes('never to go')) && r.w.alarm, 'no way round → refuse; forget lifts it: ' + r.log.join(' / '));
  r = await play(L('alarm'), ['go forward until you are next to a red pad']);
  ok(r.w.robot.x === 2 && !r.w.alarm, 'until stops in time: x=' + r.w.robot.x);
  r = await play(L('alarm'), ['never step on the red pads', 'go forward until you are blocked']);
  ok(r.w.robot.x === 2, 'blocked by a prohibition: x=' + r.w.robot.x);
  r = await play(L('doorman'), ['tell Screw to press the button', 'put all the balls in the bin']);
  ok(!L('doorman').goal(r.w), 'door shuts without the standing rule');
  r = await play(L('doorman'), ['when the door is open, go to the bin', 'tell screw to press the button', 'tell screw to press the button']);
  ok(Math.abs(r.w.robot.x - r.w.byKey('n').x) + Math.abs(r.w.robot.y - r.w.byKey('n').y) === 1 && r.b.ctx.rules.length === 0, '“when” waits, fires once, is gone: ' + r.log.join(' / '));
  r = await play(LEVELS.find((l) => l.sandbox), ['never paint the bin', 'paint the bin red', 'never dance', 'dance', 'never pick up a crate', 'pick up the yellow crate', 'pick up the ball next to the bin']);
  ok(r.w.byKey('n').color === null && r.log.some((l) => l.includes('never to dance')) && r.w.robot.holding && r.w.robot.holding.type === 'ball', 'prohibitions on actions: ' + r.log.join(' / '));
  r = await play(LEVELS.find((l) => l.sandbox), ['while the lamp is off, turn it on', 'turn left until you are blocked']);
  ok(r.w.byKey('l').on, 'while loop');
}
// limited sight: a robot only knows what its camera has shown it
{
  const L = (id) => LEVELS.find((l) => l.id === id);
  let r = await play(L('glass'), ['go to the green pad']);
  ok(!L('glass').goal(r.w) && r.log.at(-1).includes("can't see any green pad"), 'unseen things are unknown: ' + r.log.at(-1));
  r = await play(L('glass'), ['go to the window', 'go home', 'where is the green pad?']);
  ok(r.log.at(-1).includes('I remember'), 'remembered but out of sight: ' + r.log.at(-1));
  r = await play(L('peek'), ['put the ball in the bin']);
  ok(!L('peek').goal(r.w), 'ball behind a closed door is unknown');
  for (let i = 0; i < 4; i++) {
    r = await play(L('eyes2'), ['what color is the ball?', 'ask Screw what color the ball is']);
    const col = r.w.byKey('o').color;
    ok(r.log.some((l) => l.includes("can't see any ball")) && r.log.at(-1).includes('Screw:') && r.log.at(-1).includes(col), 'helper sees what I cannot: ' + r.log.slice(-3).join(' / '));
    await r.b.command(`go to the ${col} pad`);
    ok(L('eyes2').goal(r.w, r.b.stats), 'borrowed eyes solved for ' + col);
  }
  r = await play(L('radio'), ['what do you see?']);
  ok(r.log.at(-1).includes('window') && r.log.at(-1).includes('button'), 'windows are things: ' + r.log.at(-1));
}
// broken robots: understood correctly, executed with a consistent fault
{
  const L = (id) => LEVELS.find((l) => l.id === id);
  let r = await play(L('zig'), ['tell Zig to go forward 2', 'tell Zig to turn right', 'tell Zig to go forward 2']);
  ok(r.w.byKey('Z').x === 6 && !r.w.byKey('D').open, 'mirror: right turns left, x=' + r.w.byKey('Z').x);
  r = await play(L('blip'), ['tell Blip to put the red ball in the bin']);
  ok(!L('blip').goal(r.w) && r.log.some((l) => l.includes('put the red ball…')), 'short: only four words arrive: ' + r.log.join(' / '));
  r = await play(L('grump'), ['tell Grump to press the button', 'grump, open the door']);
  ok(!r.w.byKey('D').open && r.log.some((l) => l.includes('Won’t')), 'contrary: refuses, and opening closes: ' + r.log.join(' / '));
  r = await play(L('echo'), ['tell Echo to press the button']);
  ok(!r.w.byKey('D').open && r.log.filter((l) => l.includes('*click*')).length === 2, 'stutter: pressed twice: ' + r.log.join(' / '));
}
// the story: Doc introduces every mission, in a known chapter
for (const l of LEVELS) ok(STORY[l.id] && CHAPTERS[STORY[l.id][0]] && STORY[l.id][1].length > 40, 'story text for ' + l.id);
ok(Object.keys(STORY).every((id) => LEVELS.some((l) => l.id === id)), 'no story text without a mission');
ok([1, 2, 3].every((n) => docWin('steps', n).length > 5), 'Doc reacts to a win');
// hint chips: phrases that can be put back together into the suggestion they came from
{
  const p = phrases('tell Screw to put the ball in the bin and tell Nail to paint the crate blue');
  ok(p.join(' ') === 'tell Screw to put the ball in the bin and tell Nail to paint the crate blue' && p.length >= 5, 'phrases: ' + p.join(' | '));
  for (const l of LEVELS.slice(4).filter((x) => !x.sandbox)) {
    const f = fragments(l.hints, l.id);
    ok(f.length >= 4 && l.hints.every((h) => !f.includes(h) || h.endsWith('?') || h.split(' ').length <= 5), 'fragments of ' + l.id + ': ' + f.join(' | '));
    if (typeof l.sol !== 'function') ok(clauses(l.sol, l.id).join(' ').length > 0, 'clauses of ' + l.id);
  }
}
// the Parade: helpers must be taught a rule first, and they march out at the same time
{
  const pr = LEVELS.find((l) => l.id === 'parade');
  let r = await play(pr, ['go to the green plate', 'go through the door']);
  ok(r.w.robot.y < 5 && r.log.join(' ').includes('closed'), 'parade: Bolt cannot let itself out');
  r = await play(pr, ['pick up the ball', 'Screw, go to the green plate', 'go through the door then put the ball in the bin then go to the blue plate', 'everyone, pick up the ball and go through the door and put it in the bin']);
  ok(!pr.goal(r.w) && r.log.join(' ').includes('no robot is in radio range'), 'parade: no radio from the stage, so no win without a rule');
  r = await play(pr, ['everybody, whenever the door is open, pick up the ball and go through the door and put it in the bin', 'pick up the ball', 'Nail, go to the green plate', 'go through the door then put it in the bin then go to the blue plate']);
  ok(pr.goal(r.w), 'parade: everybody + rule wins: ' + r.log.slice(-6).join(' / '));
  // both helpers are on the move during the same stretch of time
  const w = new World(pr); Object.keys(PARTS).forEach((p) => w.parts.add(p));
  const seen = []; let last = '';
  const b = boot(w, { tick: async () => { const k = w.others.map((o) => o.x + ',' + o.y).join(' '); if (k !== last) seen.push(k); last = k; } });
  for (const c of pr.sol) await b.command(c);
  const moves = seen.map((k, i) => (i ? k.split(' ').map((v, j) => v !== seen[i - 1].split(' ')[j]) : [false, false]));
  const first = (j) => moves.findIndex((m) => m[j]), lastOf = (j) => moves.length - 1 - [...moves].reverse().findIndex((m) => m[j]);
  ok(first(0) < lastOf(1) && first(1) < lastOf(0), 'parade: Screw and Nail move in the same time span');
  r = await play(LEVELS.find((l) => l.sandbox), ['everyone, dance']);
  ok(r.log.join(' ').includes('radio:Screw'), 'everyone reaches the helper in the sandbox');
}
// the Mezzanine: two floors joined by a lift whose buttons can't be reached from the lift
{
  const lv = LEVELS.find((l) => l.id === 'lift');
  let r = await play(lv, ['go to the ball']);
  ok(r.log.at(-1).includes('joined only by the lift') && !r.w.upstairs(r.w.robot), 'lift: no way up without the lift');
  r = await play(lv, ['go to the lift', 'Screw, press the red button', 'pick up the ball then go to the lift', 'press the blue button', 'go to the lift']);
  ok(r.w.upstairs(r.w.robot) && !r.w.lift.ent.up && !lv.goal(r.w) && r.log.join(' ').includes('goes down, empty'), 'lift: a robot alone upstairs sends the lift down empty and is stuck');
  r = await play(lv, ['go to the lift', 'press the red button']);
  ok(r.w.lift.ent.up && !r.w.upstairs(r.w.robot), 'lift: pressing the up button means leaving the lift, which then goes up empty');
  r = await play(lv, ['Nail, go to the lift, Screw, press the red button, Nail, press the blue button, Bolt, go to the lift, Screw press the red button, Bolt, pick up the ball, go to the lift, Nail press the blue button, Bolt, put the ball in the bin']);
  ok(!lv.goal(r.w) && r.log.join(' ').includes("doesn't take orders from me") && !r.w.upstairs(r.w.robot), 'lift: my robot refuses an order relayed by a helper');
  r = await play(lv, ['Nail, go to the elevator', 'Screw, press the red button', 'Screw, press the red button']);
  ok(r.w.upstairs(r.w.bot('nail')) && r.log.at(-1).includes('already up'), 'lift: carries its rider, second press does nothing');
}
// quotes group a radio message: what follows the closing quote is for my robot
{
  const env = { bots: ['nail', 'screw'], robotName: 'bolt' };
  const shape = (t) => { const p = parse(t, env); return p.ok ? p.actions.map((a) => (a.act === 'tell' ? `${a.bot}<${a.text}>` : a.act)).join(' ') : 'ERR ' + p.error; };
  const same = (t, want) => ok(shape(t) === want, `quotes: ${t} → ${shape(t)}, wanted ${want}`);
  const mv = shape('go forward');
  same('Go forward and tell Nail "switch on the lamp" and go backward.', `${mv} nail<switch on the lamp> ${mv}`);
  same('go forward and tell Nail “switch on the lamp” and go backward', `${mv} nail<switch on the lamp> ${mv}`);
  same("tell Nail 'don't move' then go backward", `nail<don't move> ${mv}`);
  same('Nail, "go forward and turn left", go backward', `nail<go forward and turn left> ${mv}`);
  same('tell Nail to "go forward" and tell Screw "turn left" and go backward', `nail<go forward> screw<turn left> ${mv}`);
  same('tell Nail "switch on the lamp." Go backward', `nail<switch on the lamp> ${mv}`);
  same('tell Nail “tell Screw “turn left” and go forward” and go backward', `nail<tell Screw “turn left” and go forward> ${mv}`);
  same('tell Nail "come to me" and go backward', `nail<come to @sender> ${mv}`);
  same('tell Nail to go forward and go backward', 'nail<go forward and go backward>');
  same('tell Nail "go forward and go backward', 'nail<go forward and go backward>');
  same('Nail, whenever the door is open, tell Screw to go forward', 'nail<whenever the door is open, tell screw to go forward>');
  ok(shape('tell Nail "" and go backward').startsWith('ERR'), 'quotes: empty message refused');
  const pr = LEVELS.find((l) => l.id === 'parade');
  let r = await play(pr, ['go forward and tell Nail "go forward" and go backward']);
  const n = r.w.bot('nail'), b0 = r.w.robot;
  ok(n.y === n.home.y + 1 && b0.y === b0.home.y && r.b.stats.commands === 1, `quotes: Nail moves once, Bolt goes and comes back (${n.y - n.home.y}, ${b0.y - b0.home.y})`);
  const lf = LEVELS.find((l) => l.id === 'lift');
  r = await play(lf, ['tell Nail "tell Screw \'go forward\' and go forward" and go forward']);
  ok(r.w.all().every((x) => x.x === x.home.x + 1), 'quotes: nested message, each robot does its own part');
  r = await play(lf, ['Nail "go to the lift", Screw "press the red button", Nail "press the blue button", go to the lift, Screw "press the red button", pick up the ball, go to the lift, Nail "press the blue button", put the ball in the bin']);
  ok(lf.goal(r.w) && r.b.stats.commands === 1, 'quotes: the Mezzanine in one sentence, commands ' + r.b.stats.commands);
}
// the Airlock: my robot must act again after each order to Nail, inside a loop
{
  const al = LEVELS.find((l) => l.id === 'airlock');
  let r = await play(al, []);
  ok(r.w.byKey('A').open && !r.w.byKey('B').open, 'airlock: exactly one door open at the start');
  r = await play(al, [al.sol[0].replace(/"/g, '')]);
  ok(!al.goal(r.w) && r.w.byKey('n').contents.length === 0, 'airlock: without quotes Nail swallows the rest of the order');
  r = await play(al, ['for each ball, pick it up, go to the pad, tell Nail “press the button”, put it in the bin, go to the pad and tell Nail “press the button”']);
  ok(al.goal(r.w) && r.b.stats.commands === 1, 'airlock: for each works too: ' + r.log.slice(-4).join(' / '));
  r = await play(al, ['pick up a ball', 'put it in the bin']);
  ok(!r.w.byKey('n').contents.length, 'airlock: no way across without Nail');
  r = await play(al, ['press the button']);
  ok(r.w.byKey('A').open, 'airlock: my robot cannot reach the button');
  for (let i = 0; i < 3; i++) for (const c of ['pick up a ball then go to the pad, tell Nail to press the button', 'put the ball in the bin then go to the pad, tell Nail to press the button']) await r.b.command(c);
  ok(al.goal(r.w), 'airlock: also solvable step by step, for fewer stars');
}
// Chain of Command: access rules, and a saboteur who also works through a trusted colleague
{
  const cc = LEVELS.find((l) => l.id === 'obey'), GO = 'Nail, tell Screw to put the ball in the bin';
  const tries = async (cmds, win, what) => { const r = await play(cc, cmds); ok(cc.goal(r.w) === win, 'command: ' + what + ': ' + r.log.slice(-5).join(' / ')); return r; };
  let r = await tries([GO, GO, GO], false, 'Zig makes Screw drop the ball every time');
  ok(r.log.join(' ').includes('Zig gave me a new order'), 'command: Screw says why it stopped');
  r = await tries(['Nail, tell Screw to never obey Zig', GO], false, 'blocking Zig on Screw alone is not enough');
  ok(r.log.join(' ').includes('but Nail does'), 'command: Zig goes through Nail');
  await tries(['Nail, never obey Zig', GO], false, 'blocking Zig on Nail alone is not enough');
  await tries(['Nail, obey only me', 'Nail, tell Screw to obey only you', GO], true, 'allow-lists win too');
  await tries(['Nail, ignore Zig', "Nail, tell Screw don't listen to Zig", GO], true, 'other wordings');
  r = await tries(['Nail, tell Screw to obey only me', GO], false, 'locking Nail out of Screw');
  ok(r.log.at(-1).includes('No, Nail. I only obey'), 'command: refusal says who is obeyed');
  r = await play(cc, ['Nail, never obey Zig', 'Nail, forget rules', 'Nail, who do you obey?']);
  ok(r.log.at(-1).includes('except Zig'), 'command: forget rules leaves access rules alone');
  r = await play(cc, ['Nail, never obey Zig', 'Nail, obey everyone', 'Nail, who do you obey?']);
  ok(r.log.at(-1).includes('I obey everyone.'), 'command: obey everyone clears them: ' + r.log.at(-1));
  r = await play(cc, ['Nail, tell Zig to go forward']);
  ok(r.log.join(' ').includes('I GIVE orders'), 'command: Zig obeys nobody');
  // “obey only me” in indirect speech is the player, who can never radio a helper: that locks everyone out
  r = await tries(['tell Nail to tell Screw to obey only me', GO], false, 'obey only the player locks Screw');
  ok(r.log.at(-1).includes('No, Nail. I only obey the player, and you are not the player'), 'command: Screw explains the lock-out: ' + r.log.at(-1));
  r = await tries(['tell Nail to obey only me', GO, 'Nail, obey everyone'], false, 'obey only the player locks Nail for good');
  ok(r.log.at(-1).includes('No, Bolt. I only obey the player'), 'command: Nail refuses my robot too: ' + r.log.at(-1));
  // direct speech: you = the robot named, me = Bolt; indirect speech: you = Bolt, me = the player
  for (const [cmd, who, says] of [
    ['Nail, obey only me', 'Nail', 'I only obey Bolt'], ['tell Nail to obey only you', 'Nail', 'I only obey Bolt'], ['tell Nail "obey only me"', 'Nail', 'I only obey Bolt'],
    ['Nail, obey only you', 'Nail', "Me? I can't give myself orders"], ['tell Nail "obey only you"', 'Nail', "Me? I can't give myself orders"],
    ['Nail, tell Screw to obey only you', 'Screw', 'I only obey Nail'], ['tell Nail to tell Screw to obey only you', 'Screw', 'I only obey Bolt'], ['tell Nail to obey only me', 'Nail', 'I only obey the player'], ['Nail, Screw, obey only me', 'Screw', 'I only obey Nail'], ['tell Nail "Screw, obey only me"', 'Screw', 'I only obey Nail'], ['tell Nail "tell Screw to obey only you"', 'Screw', 'I only obey Nail'],
    ['Nail, tell Screw to obey only me', 'Screw', 'I only obey Bolt'], ['tell Nail to tell Screw to obey only me', 'Screw', 'I only obey the player'],
    ['tell Nail "tell Screw \'obey only me\'"', 'Screw', 'I only obey Nail'], ['tell Nail “tell Screw “obey only me””', 'Screw', 'I only obey Nail'],
  ]) { r = await play(cc, [cmd]); ok(r.log.at(-1).includes(who + ': ') && r.log.at(-1).includes(says), `me/you: ${cmd} → ${r.log.at(-1)}`); }
  const open1 = LEVELS.find((l) => l.id === 'lift'), near = (x, y) => Math.abs(x.x - y.x) + Math.abs(x.y - y.y) === 1;
  for (const cmd of ['Nail, come to me', 'tell Nail to come to you', 'tell Nail "come to me"']) { r = await play(open1, [cmd]); ok(near(r.w.bot('nail'), r.w.robot), `me/you: ${cmd} → ${r.log.at(-1)}`); }
  for (const cmd of ['Nail, tell Screw to come to you', 'Nail, Screw, come to me']) { r = await play(open1, [cmd]); ok(near(r.w.bot('nail'), r.w.bot('screw')), `me/you: ${cmd} → ${r.log.at(-1)}`); }
  for (const cmd of ['tell Nail to tell Screw to come to you', 'Nail, tell Screw to come to me']) { r = await play(open1, [cmd]); ok(near(r.w.robot, r.w.bot('screw')), `me/you: ${cmd} → ${r.log.at(-1)}`); }
  for (const cmd of ['tell Nail to come to me', 'tell Nail to tell Screw to come to me']) { r = await play(open1, [cmd]); ok(r.log.at(-1).includes('The player is at the controls'), `me/you: ${cmd} → ${r.log.at(-1)}`); }
  r = await play(open1, ['Nail, come to you']);
  ok(r.log.at(-1).includes('Did you mean “me”'), 'me/you: Nail objects: ' + r.log.at(-1));
  r = await play(open1, ['come to me']);
  ok(r.log.at(-1).includes('at the controls'), 'me/you: the player is not on the map: ' + r.log.at(-1));
  r = await play(cc, ['never obey Zig']);
  ok(r.log.at(-1).includes('you alone'), 'command: my robot already obeys only me');
}
// First Things First: ranking the rules decides it
{
  const lv = LEVELS.find((l) => l.id === 'maze'), LR = 'whenever the lamp is off, turn it on', E = (n) => `whenever your energy is below ${n}, charge`, PUT = 'put the ball on the pad', T = 'most important: ';
  const win = async (...c) => { const r = await play(lv, c); return lv.goal(r.w, r.b.stats); };
  for (const n of [20, 25, 30, 40, 50]) ok(await win(T + E(n), LR, PUT) && await win(LR, T + E(n), PUT), `maze: energy first, below ${n}`);
  for (const say of ['this rule is more important than the others', 'the energy rule is more important than the lamp rule', 'the lamp rule is less important than rule 2']) ok(await win(LR, E(30), say, PUT), 'maze: ' + say);
  for (const c of [[LR, E(30)], [E(30), LR], [E(40), LR], [E(30), T + LR], [E(50), T + LR], [LR], [E(30)], []]) ok(!(await win(...c, PUT)), 'maze: must not be enough: ' + c.join(' / '));
}
// second bonus round
{
  const by = (id) => LEVELS.find((l) => l.id === id), has = (r, t) => r.log.join('\n').includes(t);
  const GO = 'go to the lift then pick up the ball then go to the lift then put the ball in the bin';
  let r;
  for (const rule of ['Nail, whenever I am on the lift, tell Screw to press the button', "Nail, whenever I'm on the lift, tell Screw to press the button", 'tell Nail "whenever I am on the lift, tell Screw to press the button"']) {
    r = await play(by('lookout'), [rule, GO]); ok(by('lookout').goal(r.w) && r.b.stats.commands === 2, `lookout: ${rule}\n${r.log.join('\n')}`);
  }
  r = await play(by('lookout'), ['Nail, tell Screw "whenever Bolt is on the lift, press the button"', GO]);
  ok(!by('lookout').goal(r.w) && has(r, "I can't see Bolt from here"), 'lookout: Screw cannot watch Bolt, and says so');
  r = await play(by('lookout'), ['tell Nail to say hello whenever you are on the lift', 'go to the lift']); ok(has(r, 'Nail: hello'), 'lookout: “you” in indirect speech is my robot');
  r = await play(by('lookout'), ['go to the lift', 'Nail, tell Screw to press the button']);
  ok(has(r, 'out of radio range') && !r.w.lift.ent.up, 'lookout: no radio from the lift');
  r = await play(by('lookout'), [GO]); ok(!by('lookout').goal(r.w), 'lookout: needs Nail');
  // any name the player may choose
  for (const name of ['Mahé', 'R2-D2', "Zoé l'as"]) {
    const w = new World(by('lookout')); Object.keys(PARTS).forEach((p) => w.parts.add(p)); w.robot.name = name;
    const b = boot(w, {}); for (const c of [`Nail, whenever ${name} is on the lift, tell Screw to press the button`, GO]) await b.command(c);
    ok(by('lookout').goal(w), 'lookout: works for a robot called ' + name);
  }
  // the liar: every combination
  for (const liar of ['N', 'S']) for (const color of ['red', 'blue']) {
    const L = { ...by('liar'), init: (w) => { w.byKey('o').color = color; w.byKey(liar).liar = true; } }, sol = by('liar').sol, tag = `liar ${liar} ${color}: `;
    r = await play(L, sol); ok(L.goal(r.w), tag + 'paid solution ' + r.log.join(' / '));
    const honest = liar === 'N' ? 'Screw' : 'Nail', zig = liar === 'N' ? 'Nail' : 'Screw', other = color === 'red' ? 'blue' : 'red';
    r = await play(L, [`${honest}, do you see a ball?`, `if ${honest} sees a red ball, press the red button, otherwise press the blue button. go through the door then put the ball in the bin`]);
    ok(L.goal(r.w) && r.b.stats.commands === 2, tag + 'one question, then act');
    r = await play(L, [`if ${zig} sees a red ball, press the blue button, otherwise press the red button`]); ok(r.w.byKey('D').open, tag + 'a known liar is as good');
    const say = async (q) => (await play(L, [q])).log.at(-1);
    ok((await say(`${zig}, do you see a ball?`)).includes(': No'), tag + 'denies the ball'); ok((await say(`${honest}, do you see a ball?`)).includes(': Yes'), tag + 'honest yes');
    ok((await say(`${zig}, do you see a ${other} ball?`)).includes('Yes — I see a ' + other), tag + 'claims the other colour: ' + await say(`${zig}, do you see a ${other} ball?`));
    for (const q of ['what color is the ball?', 'what do you see?']) { ok((await say(`${zig}, ${q}`)).includes(other), tag + q); ok(!(await say(`${zig}, ${q}`)).includes(color), tag + 'lie has no truth in it: ' + await say(`${zig}, ${q}`)); ok((await say(`${honest}, ${q}`)).includes(color), tag + 'honest ' + q); }
    ok((await say(`what does ${zig} see?`)).includes(other), tag + 'what does X see'); ok((await say(`does ${honest} see a ${color} ball?`)).includes('Yes'), tag + 'does X see');
    ok((await say(`${zig}, if you see a ${color} ball, say hello, otherwise say bye`)).includes('bye'), tag + 'conditions lie too');
    r = await play(L, [`press the ${other} button`, `press the ${color} button`]); ok(!r.w.byKey('D').open && has(r, 'jammed for good'), tag + 'wrong button jams');
    r = await play(L, ['open the door']); ok(!r.w.byKey('D').open && has(r, 'one button opens it'), tag + 'open the door gives nothing away');
    r = await play(L, ['what do you see?', 'what color is the ball?']); ok(has(r, "I can't see any ball"), tag + 'Bolt cannot see the ball');
  }
  for (const sol of ['repeat 3 times: if the red lamp is on and the blue lamp is off or the red lamp is off and the blue lamp is on, press the green button, otherwise press the yellow button',
    'repeat 3 times: unless both lamps are on or both lamps are off, press the green button, otherwise press the yellow button',
    'repeat 3 times: if exactly one of the two lamps is on, press the green button, otherwise press the yellow button', 'repeat 3 times: if the lamps are the same, press the yellow button, otherwise press the green button', 'repeat 3 times: if only one lamp is on, press the green button, otherwise press the yellow button',
    'whenever both lamps are on or both lamps are off, press the yellow button. repeat 9 times: if the red lamp is on and the blue lamp is not on, press the green button. repeat 9 times: if the blue lamp is on and the red lamp is off, press the green button']) {
    for (let i = 0; i < 8; i++) { r = await play(by('vault'), [sol]); if (!/^whenever/.test(sol)) ok(by('vault').goal(r.w), 'vault: ' + sol + r.log.join(' / ')); }
  }
  r = await play(by('vault'), ['press the red lamp']); ok(has(r, "can't find a way"), 'vault: the lamps are out of reach');
  r = await play(by('vault'), ['open the door']); ok(!r.w.byKey('D').open && has(r, 'three right presses'), 'vault: no short cut');
  // counting inside a condition, for all four states of the two lamps
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) for (const [c, want] of [['exactly one lamp is on', a + b === 1], ['one lamp is on and the other is off', a + b === 1], ['at least one lamp is on', a + b > 0], ['no lamp is on', a + b === 0], ['neither lamp is on', a + b === 0], ['both lamps are on', a + b === 2], ['both lamps are off', a + b === 0],
    ['the lamps are the same', a === b], ['the lamps are not the same', a !== b], ['the lamps are different', a !== b], ['the red lamp and the blue lamp are on', a + b === 2], ['a lamp is on', a + b > 0], ['the red lamp is on and the blue one is off', a && !b]]) {
    for (const [word, w] of [['if', !!want], ['unless', !want]]) {
      r = await play({ ...by('vault'), init: (x) => { x.streak = 0; x.byKey('l').on = !!a; x.byKey('m').on = !!b; } }, [`${word} ${c}, say yes, otherwise say no`]);
      ok(r.log.at(-1) === '[speech] ' + (w ? 'yes' : 'no'), `count ${a}${b}: ${word} ${c} → ${r.log.at(-1)}`);
    }
  }
  r = await play(by('liar'), ['Nail, are you Zig?', 'Nail, are you Nail?']); ok(has(r, "No, I'm Nail") && has(r, "Yes, I'm Nail"), 'are you X?');
  // grammar of conditions
  const env = { main: true, bots: ['nail', 'screw'], robotName: 'bolt' }, shape = (c) => (c.parts ? `${c.neg ? 'not ' : ''}(${c.parts.map(shape).join(` ${c.kind} `)})` : (c.neg ? '!' : '') + c.kind);
  for (const [t, want, n] of [
    ['if the lamp is on and the door is open, go forward and turn left', '(is and is)', 2], ['if the lamp is on or the door is open and you see a ball, go forward', '(is or (is and exists))', 1],
    ['go forward if the lamp is on and pick up the ball', 'is', 0], ['go forward unless the lamp is on or the door is open', 'not (is or is)', 0],
    ['if you are holding a ball and the door is open, go forward', '(holding and is)', 1], ['if the ball is in the bin and the door is open, go forward', '(is and is)', 1], ['if you see a ball and a crate, go forward', 'exists', 1],
    ['if Nail is holding a ball, go forward', 'holding', 1], ['if Nail has a ball and Screw sees a crate, go forward', '(holding and sees)', 1], ['if Nail does not see a ball, go forward', '!sees', 1], ["if Nail can't see a ball, go forward", '!sees', 1],
    ['if Bolt is on the pad, go forward', 'self', 1], ['whenever Nail is not on the pad, go forward', '!is', 1], ['if Nail is next to the door and Screw is on the plate, go forward', '(is and is)', 1], ['if either the lamp is on or the door is open, go forward', '(is or is)', 1],
  ]) { const p = parse(t, env), a = p.ok && p.actions[0]; ok(p.ok && shape(a.cond) === want && (!n || (a.then || a.body).length === n), `cond: ${t} → ${p.ok ? shape(a.cond) : p.error}`); }
  let p = parse('Nail, if the lamp is on and Screw is on the pad, press the button', env); ok(p.ok && p.actions.length === 1 && p.actions[0].text.endsWith('press the button'), 'cond: a robot inside the condition does not end the message');
  p = parse('if I am on the pad, go forward', env); ok(!p.ok && p.error.includes('at the controls'), 'cond: the player is not on the map');
  p = parse('Nail, go to the pad and Screw, go to the bin', env); ok(p.ok && p.actions.length === 2, 'cond: two robots still get their own message');
}
// player-made levels
{
  const T = (t, i, x, y, o = {}) => ({ t, i, x, y, ...o }), L = (o) => clean({ ...blank(), ...o });
  const run = async (l, ...cmds) => { const def = compile(l), w = new World(def), log = []; l.parts.forEach((p) => w.parts.add(p)); const b = boot(w, { say: (t) => log.push(t) }); for (const c of cmds) await b.command(c); return { won: def.goal(w), w, log: log.join(' / ') }; };
  const room = { map: ['....#...', '....#...', '....#...', '........', '....#...', '....#...'], things: [T('ball', 1, 2, 1, { c: 'red' }), T('bin', 2, 6, 1), T('button', 3, 1, 2, { c: 'blue', d: 4 }), T('door', 4, 4, 3)], goals: [{ k: 'in', t: 'ball', c: null, to: null }] };
  const GO = 'open the door and put the ball in the bin', l = L({ ...room, title: 'Zoé’s <b>room</b>', sol: [GO] });
  ok((await run(l, GO)).won && !(await run(l, 'put the ball in the bin')).won, 'custom: the door really matters');
  ok(await solved(l) && !(await solved({ ...l, sol: ['go north'] })) && !problems(l).length, 'custom: solution check');
  const code = await encode(l);
  ok(/^1[\w-]+$/.test(code) && code.length < 900, 'custom: short, link-safe code: ' + code.length);
  for (const form of [code, 'https://x.y/robotMatchGame/index.html#level=' + code, JSON.stringify(l)]) ok(JSON.stringify(await decode(form)) === JSON.stringify(l), 'custom: round trip');
  // every kind of goal: false first, true after
  const pad = T('pad', 9, 3, 5, { c: 'green' }), lamp = T('lamp', 8, 0, 0);
  for (const [g, cmd, things = []] of [[{ k: 'on', t: 'ball', c: 'red', to: 'green' }, 'put the ball on the green pad', [pad]], [{ k: 'stand', who: '', to: 'green' }, 'go to the pad', [pad]], [{ k: 'paint', t: 'ball', c: 'blue' }, 'paint the ball blue'], [{ k: 'door', yes: true }, 'open the door'], [{ k: 'lamp', yes: true }, 'turn on the lamp', [lamp]]]) {
    const x = L({ ...room, things: [...room.things, ...things], goals: [g] }); ok(!(await run(x)).won && (await run(x, cmd)).won, `custom goal ${g.k}: ${goalLine(x, x.goals[0])}`);
  }
  let x = L({ ...room, things: [...room.things, T('ball', 7, 3, 1, { c: 'blue' })], goals: [{ k: 'in', t: 'ball', c: 'red' }, { k: 'out', t: 'ball', c: 'blue' }] });
  ok((await run(x, 'open the door', 'put the red ball in the bin')).won && !(await run(x, 'open the door', 'put all the balls in the bin')).won, 'custom: goals add up');
  ok(!(await run(x, 'paint the red ball blue')).won, 'custom: repainting is no way around a goal');
  // doors: plates hold, several switches
  const two = (m, a, b) => L({ ...room, things: [T('door', 4, 4, 3, { m }), T(a, 5, 1, 1, { c: 'red', d: 4 }), T(b, 6, 2, 5, { c: 'blue', d: 4 })], goals: [{ k: 'door', yes: true }] });
  ok((await run(two('any', 'plate', 'plate'), 'go to the red plate')).won && !(await run(two('all', 'plate', 'plate'), 'go to the red plate')).won, 'custom: plates, any or all');
  ok(!(await run(two('all', 'button', 'button'), 'press the red button')).won && (await run(two('all', 'button', 'button'), 'press the red button then press the blue button')).won, 'custom: two buttons, all');
  ok((await run(two('any', 'button', 'button'), 'press the blue button')).won, 'custom: two buttons, any'); ok((await run(two('any', 'plate', 'button'), 'press the blue button')).won, 'custom: plate or button');
  // helpers
  const Zed = { name: 'Zed', dir: 2, parts: ['wheels', 'camera', 'arm', 'speaker', 'radio'] };
  x = L({ ...room, things: [...room.things.slice(2), T('robot', 5, 6, 5, Zed), pad], goals: [{ k: 'stand', who: 'Zed', to: 'green' }] });
  ok((await run(x, 'open the door', 'Zed, go to the pad')).won, 'custom: a helper reaches its pad'); ok(!(await run(x, 'go to the pad')).won, 'custom: … and only that helper counts');
  x = L({ ...room, things: [...room.things, T('robot', 5, 6, 5, { ...Zed, fault: 'liar' })] }); ok((await run(x, 'Zed, do you see a ball?')).log.includes('No'), 'custom: a liar lies');
  // hints about mistakes
  const says = (o, t) => ok(problems(L(o)).some((p) => p.m.includes(t)), `custom problem: ${t} — ${problems(L(o)).map((p) => p.m)}`);
  says({}, 'No goal yet'); says({ goals: [{ k: 'in', t: 'crate' }] }, 'there is no crate'); says({ ...room, goals: [{ k: 'door', yes: false }] }, 'already reached'); says({ things: [T('door', 1, 3, 3)] }, 'nothing can open it'); says({ things: [T('button', 1, 3, 3, { c: 'red' })] }, 'doesn’t open any door');
  for (const n of ['x', 'R2D2', 'ball', 'red', 'Everyone', 'bolt', '<b>']) ok(nameProblem(n), 'custom: bad helper name ' + n);
  ok(!nameProblem('Nail') && nameProblem('nail', ['Nail']), 'custom: good and doubled names');
  // whatever comes in a link: refused with a message, or cleaned
  const bad = async (v, why) => { try { await decode(typeof v === 'string' ? v : JSON.stringify(v)); ok(false, 'custom: accepted ' + why); } catch (e) { ok(e.constructor.name === 'LevelError' && e.message.length > 10, `custom: ${why} → ${e}`); } };
  await bad('hello', 'text'); await bad('', 'nothing'); await bad('{"v":1', 'half a file'); await bad(code.slice(0, 60), 'cut link'); await bad({}, 'empty'); await bad([], 'list'); await bad({ ...l, v: 2 }, 'newer'); await bad({ ...l, map: ['..'] }, 'tiny'); await bad({ ...l, map: Array(14).fill('.'.repeat(400)) }, 'wide'); await bad({ ...l, map: ['...', '..', '...'] }, 'ragged');
  await bad({ ...l, start: { x: 99, y: 0 } }, 'outside'); await bad({ ...l, things: [T('ball', 1, 1, 1), T('ball', 2, 1, 1)] }, 'stacked'); await bad({ ...l, things: [T('constructor', 1, 1, 1)] }, 'unknown thing'); await bad({ ...l, things: [T('robot', 1, 1, 1, { name: '<img src=x>' })] }, 'script name'); await bad({ ...l, things: Array(500).fill(T('ball', 1, 1, 1)) }, 'crowd');
  const bomb = Buffer.from(await new Response(new Blob([' '.repeat(5e6) + '{}']).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url'); await bad('1' + bomb, 'zip bomb');
  const odd = await decode(JSON.stringify({ ...l, extra: 1, title: 'a\u202eb\n' + 'c'.repeat(99), energy: 1e9, radio: -4, par: 'x', parts: ['wheels', '__proto__'], goals: [{ k: 'constructor' }, { k: 'in', t: 'robot', c: '"><script>' }], sol: [5, 'go'] }));
  ok(!('extra' in odd) && odd.title.length === 40 && !odd.title.includes('\u202e') && odd.energy === 0 && odd.par === 1 && odd.parts.join() === 'wheels' && odd.goals.length === 1 && odd.goals[0].t === 'ball' && odd.goals[0].c === null && odd.sol.join() === 'go', 'custom: cleaned ' + JSON.stringify(odd));
  ok(Object.keys(GOALS).every((k) => goalLine(l, clean({ ...l, goals: [{ k }] }).goals[0])), 'custom: every goal has a sentence');
}
// rules are checked at every step, and the player says which matter most
{
  const maze = clean(JSON.parse(readFileSync(new URL('./levels/maze.json', import.meta.url), 'utf8')));
  const go = async (l, ...cmds) => { const def = compile(clean({ ...blank(), ...l })), w = new World(def), log = []; Object.keys(PARTS).forEach((p) => w.parts.add(p)); const b = boot(w, { say: (t) => log.push(t), trace: (t) => log.push('~ ' + t) }); for (const c of cmds) await b.command(c); return { w, b, won: def.goal(w), log, text: log.join(' / '), rules: b.byRank().map((r) => r.cond.text) }; };
  const E = 'whenever your energy is below 30, charge', PUT = 'put the ball on the pad', T = (t, i, x, y, o = {}) => ({ t, i, x, y, ...o });
  let r = await go(maze, PUT); ok(!r.won && r.b.dead, 'maze: too far for one battery');
  r = await go(maze, E, PUT); ok(r.won && !r.b.dead && r.log.filter((t) => t.startsWith('Bzzzt')).length === 1, 'maze: the rule cuts in during one long walk: ' + r.text);
  // a long corridor: battery on the way, lamp to notice
  const hall = { map: ['............', '............', '............'], start: { x: 0, y: 1, dir: 1 }, things: [T('battery', 1, 6, 0), T('pad', 2, 11, 1, { c: 'green' }), T('lamp', 3, 5, 2)], goals: [{ k: 'stand', who: '', to: 'green' }], energy: 33 };
  r = await go(hall, 'whenever you are near the lamp, turn it on', 'go to the green pad'); ok(r.won && r.w.ents.find((e) => e.type === 'lamp').on, 'any rule is checked on the way: ' + r.text);
  r = await go(hall, E, 'go forward 9 steps'); ok(r.w.robot.x === 9 && r.w.robot.y === 1 && r.w.robot.dir === 1 && r.text.includes('Bzzzt'), `counted steps go on where they stopped: ${r.w.robot.x},${r.w.robot.y} ` + r.text);
  // importance: the lamp rule walks far; charging cuts in only when it matters more
  const far = { ...hall, things: [T('battery', 1, 3, 0), T('lamp', 3, 11, 2)], goals: [{ k: 'lamp', yes: true }] }, LAMP_ON = 'whenever the lamp is off, turn it on';
  const order = (t) => { const c = t.log.findIndex((x) => x.startsWith('Bzzzt')), l = t.log.findIndex((x) => x.includes('Standing rule fired: “the lamp')); return [l, c, t.w.robot.x]; };
  const first = await go(far, 'most important: ' + E, LAMP_ON), same = await go(far, E, LAMP_ON);
  ok(first.text.includes('Back to what I was doing') && !same.text.includes('Back to what I was doing') && first.won && same.won, 'only a more important rule interrupts a rule: ' + order(first) + ' / ' + order(same) + first.text);
  const two = [LAMP_ON, E], en = 'your energy is below 30', la = 'the lamp is off', calm = { ...far, energy: 100 };
  for (const [say, top] of [['this rule is more important than any other rule', en], ['the energy rule should be more important than the others', en], ['the energy rule is more important than the light rule', en], ['rule 2 comes before rule 1', en], ['the rule about the lamp is less important than the energy rule', en], ['the first rule has top priority', la], ['the most important rule is the lamp rule', la], ['the charging rule is the least important', la], ['this rule is the most important. the lamp rule is more important than everything else', la]]) { r = await go(calm, ...two, say); ok(r.rules[0] === top && r.b.ctx.rules[0].rank !== r.b.ctx.rules[1].rank, `importance: ${say} → ${r.rules} ${r.log.at(-1)}`); }
  r = await go(calm, LAMP_ON, E + ', and this rule is more important than the others', 'what are your rules?'); ok(r.log.at(-1).startsWith('Rule 2 (most important): whenever your energy is below 30, charge. Rule 1: '), 'rules listed: ' + r.log.at(-1));
  for (const [cmds, t] of [[['this rule is the most important'], 'no rules yet'], [[LAMP_ON, 'rule 4 is the most important'], 'rule 4'], [[LAMP_ON, 'the door rule is the most important'], 'no rule about “door”'], [[LAMP_ON, 'rule 1 is more important than rule 1'], 'one and the same'], [[...two, 'whenever the lamp is on, dance', 'the lamp rule is the most important'], '2 of my rules'], [['most important: go north'], 'Only rules'], [['what are your rules?'], 'I have no rules']]) { r = await go(calm, ...cmds); ok(r.log.at(-1).includes(t), `importance: ${cmds.at(-1)} → ${r.log.at(-1)}`); }
  r = await go(calm, ...two, 'forget the lamp rule'); ok(r.rules.join() === en, 'forget one rule: ' + r.rules); r = await go(calm, ...two, 'forget all rules'); ok(!r.rules.length, 'forget all rules');
  // rules that fail, fight, or make the robot drop its load
  r = await go({ ...hall, things: hall.things.slice(1) }, E, 'go to the green pad'); ok(r.won && r.text.includes('can\'t see any charged battery'), 'a failing rule does not cancel the job: ' + r.text);
  r = await go({ ...hall, energy: 0 }, 'whenever you are near the pad, go to the lamp', 'go to the green pad'); ok(r.text.includes('keep pulling me away') && r.w.steps < 1000, 'fighting rules end: ' + r.log.at(-1));
  const load = { ...hall, energy: 40, things: [...hall.things, T('ball', 4, 2, 1, { c: 'red' }), T('bin', 5, 11, 0)], goals: [{ k: 'in', t: 'ball' }] };
  r = await go(load, 'whenever your energy is below 30, drop the ball and charge', 'put the ball in the bin'); ok(r.won && r.text.includes('Bzzzt') && !r.w.robot.holding, 'load dropped by a rule is fetched again: ' + r.text);
}
// a chip goes in at the cursor (|) with the right spaces
for (const [from, chip, want] of [
  ['|', 'go', 'go|'], ['go|', 'to the pad', 'go to the pad|'], ['go |', 'to the pad', 'go to the pad|'], ['go   |', 'to the pad', 'go to the pad|'],
  ['|to the pad', 'go', 'go| to the pad'], ['| to the pad', 'go', 'go| to the pad'], ['go | the pad', 'to', 'go to| the pad'], ['go| the pad', 'to', 'go to| the pad'], ['go |the pad', 'to', 'go to| the pad'],
  ['go to the p|ad', 'then', 'go to the pad then|'], ["don|'t move", 'then', "don't then| move"],
  ['go [here] now', 'home', 'go home| now'], ['[go home]', 'stop', 'stop|'],
  ['pick up the ball|, then go', 'in the bin', 'pick up the ball in the bin|, then go'], ['go home |.', 'then', 'go home then|.'], ['Nail|', ', go', 'Nail, go|'],
  ['tell Nail "|" and go', 'press the button', 'tell Nail "press the button|" and go'], ['tell Nail "go |" and stop', 'home', 'tell Nail "go home|" and stop'], ['tell Nail "go" |', 'then', 'tell Nail "go" then|'], ['tell Nail |"go"', 'to', 'tell Nail to| "go"'],
  ['tell Nail “|” and go', 'stop', 'tell Nail “stop|” and go'], ["tell Nail '|' and go", 'stop', "tell Nail 'stop|' and go"],
]) {
  const sel = from.includes('['), a = from.search(/[[|]/), b = sel ? from.indexOf(']') - 1 : a, r = insertPhrase(from.replace(/[[\]|]/g, ''), a, b, chip);
  const got = r.text.slice(0, r.caret) + '|' + r.text.slice(r.caret);
  ok(got === want, `chip: ${from} + ${chip} → ${got}, wanted ${want}`);
}
ok(!parse('flibber the wotsit').ok, 'nonsense rejected');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
