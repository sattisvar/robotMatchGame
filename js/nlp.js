// Hand-written NLP pipeline: tokenizer -> spell-fix -> lemmatizer/tagger -> phrase merge -> parser.
// No LLM, no libraries. Everything the robot "understands" is in this file.

export const COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'white', 'black', 'pink', 'gray'];

const LEX = new Map();
function add(words, tag, sem, extra) {
  for (const w of words.split(' ')) {
    if (!LEX.has(w)) LEX.set(w, []);
    LEX.get(w).push({ tag, sem: sem === undefined ? w : sem, ...extra });
  }
}
// --- verbs
add('go move walk drive roll head travel run step advance proceed', 'VERB', 'go');
add('turn rotate', 'VERB', 'turn');
add('face look', 'VERB', 'face');
add('pick grab take get lift collect fetch hold carry', 'VERB', 'pick');
add('drop release', 'VERB', 'drop');
add('put place set leave throw bring deliver toss stash', 'VERB', 'put');
add('press push hit activate use poke tap', 'VERB', 'press');
add('toggle flip', 'VERB', 'toggle');
add('open', 'VERB', 'open');
add('close shut', 'VERB', 'close');
add('switch', 'VERB', 'switch');
add('light', 'VERB', 'lighton');
add('paint color colour spray dye make', 'VERB', 'paint');
add('say shout speak announce', 'VERB', 'say');
add('dance celebrate wiggle party spin', 'VERB', 'dance');
add('wait stop stay rest pause', 'VERB', 'wait');
add('find locate', 'VERB', 'find');
add('return', 'VERB', 'home');
add('come', 'VERB', 'come');
add('count', 'VERB', 'count');
add('describe list', 'VERB', 'see');
add('name call', 'VERB', 'name');
add('forget', 'VERB', 'forget');
add('help', 'VERB', 'help');
add('repeat', 'VERB', 'repeat');
add('charge recharge refuel', 'VERB', 'charge');
add('tell ask order instruct teach have command', 'VERB', 'tell');
add('stand', 'VERB', 'go');
// --- nouns
add('crate box cube', 'NOUN', 'crate');
add('ball sphere orb', 'NOUN', 'ball');
add('battery cell', 'NOUN', 'battery');
add('bin basket bucket trash container', 'NOUN', 'bin');
add('button switch', 'NOUN', 'button');
add('door gate', 'NOUN', 'door');
add('lift elevator', 'NOUN', 'lift');
add('obey trust', 'VERB', 'obey');
add('ignore distrust', 'VERB', 'ignore');
add('only exactly', 'ONLY', 'only');
add('same equal alike identical', 'SAME', 'same'); add('different unequal', 'SAME', 'different');
add('reach enter', 'VERB', 'go'); add('neither none no', 'NONE', 0);
add('player', 'PLAYER', 'player');
add('lamp light lantern bulb', 'NOUN', 'lamp');
add('pad mat platform marker zone spot', 'NOUN', 'pad');
add('plate', 'NOUN', 'plate');
add('window glass pane', 'NOUN', 'window');
add('plant tree flower bush', 'NOUN', 'plant');
add('thing object item stuff', 'NOUN', 'any');
add('everything anything', 'NOUN', 'any', { all: true });
add('home base start', 'NOUN', 'home');
add('step tile square space meter block pace', 'UNIT', 'step');
add('kwh percent', 'UNIT', 'kwh');
add('energy power', 'ENERGY');
add('low', 'LOW');
add('rule', 'RULE'); add('about', 'ABOUT');
add('important importantly priority', 'IMP', 'top');
add('below under', 'CMP', '<');
add('above over', 'CMP', '>');
add('with', 'PREP', 'with');
add('whenever', 'LOGIC', 'whenever');
add('degree', 'UNIT', 'degree');
// --- adjectives
for (const c of COLORS) add(c, 'ADJ', { k: 'color', v: c });
add('grey', 'ADJ', { k: 'color', v: 'gray' });
add('big large huge giant', 'ADJ', { k: 'size', v: 'big' });
add('small little tiny mini', 'ADJ', { k: 'size', v: 'small' });
add('open', 'ADJ', { k: 'state', v: 'open' });
add('closed shut locked', 'ADJ', { k: 'state', v: 'closed' });
add('lit', 'ADJ', { k: 'state', v: 'on' });
add('dark unlit', 'ADJ', { k: 'state', v: 'off' });
add('empty flat dead', 'ADJ', { k: 'state', v: 'empty' });
add('full charged fresh', 'ADJ', { k: 'state', v: 'full' });
add('nearest closest nearby', 'SUPER', 'nearest');
add('farthest furthest', 'SUPER', 'farthest');
add('other another', 'OTHER', 'other');
// --- ranking and comparing: the robot cannot measure weight or size, only compare two things
add('heaviest', 'SUPER', 'heaviest'); add('lightest', 'SUPER', 'lightest');
add('biggest largest', 'SUPER', 'biggest'); add('smallest tiniest', 'SUPER', 'smallest');
add('closer nearer', 'CMPADJ', 'nearest'); add('farther further', 'CMPADJ', 'farthest');
add('heavier', 'CMPADJ', 'heaviest'); add('lighter', 'CMPADJ', 'lightest');
add('bigger larger', 'CMPADJ', 'biggest'); add('smaller', 'CMPADJ', 'smallest');
add('heavy', 'ADJ', { k: 'abs', v: 'weight' });
add('second', 'ORD', 2); add('third', 'ORD', 3); add('fourth', 'ORD', 4); add('fifth', 'ORD', 5); add('sixth', 'ORD', 6);
add('last', 'ORD', -1); add('middle', 'ORD', 0);
add('leftmost westernmost', 'EDGE', 'left'); add('rightmost easternmost', 'EDGE', 'right');
add('topmost northernmost', 'EDGE', 'north'); add('bottommost southernmost', 'EDGE', 'south');
add('more', 'MORE', '>'); add('fewer less', 'MORE', '<'); add('than', 'THAN');
add('top', 'DIR', 'north'); add('bottom', 'DIR', 'south');
// --- function words
add('the a an this that these those your my', 'DET');
add('all every each', 'QUANT', 'all');
add('both', 'QUANT', 'both');
add('any some', 'QUANT', 'any');
add('to toward towards', 'PREP', 'to');
add('into', 'PREP', 'into');
add('onto', 'PREP', 'onto');
add('in inside within', 'PREP', 'in');
add('on', 'PREP', 'on');
add('beside', 'PREP', 'next_to');
add('near by around', 'PREP', 'near');
add('at', 'PREP', 'at');
add('from', 'PREP', 'in');
add('through', 'PREP', 'through');
add('except but without', 'PREP', 'except');
add('of', 'OF');
add('forward forwards ahead straight onward', 'DIR', 'forward');
add('back backward backwards', 'DIR', 'back');
add('left', 'DIR', 'left');
add('right', 'DIR', 'right');
add('north up', 'DIR', 'north');
add('south down', 'DIR', 'south');
add('east', 'DIR', 'east');
add('west', 'DIR', 'west');
add('around', 'DIR', 'around');
add('up down on off out over away', 'PART');
add('and plus but', 'SEP', 'and');
add('then next afterwards finally', 'SEP', 'then');
add('before', 'SEP', 'then');
add('after once', 'SEP', 'after');
add('it', 'PRON', 'it');
add('them they', 'PRON', 'them');
add('this that', 'PRON', 'it');
add('there', 'PRON', 'there');
add('here', 'PRON', 'here');
add('one', 'PRON', 'one');
add('you yourself', 'PRON', 'you');
add('if', 'LOGIC', 'if');
add('when', 'LOGIC', 'when');
add('until till', 'LOGIC', 'until');
add('while', 'LOGIC', 'while');
add('unless', 'LOGIC', 'unless');
add('or', 'OR'); add('see', 'SEE'); add('either', 'FILLER');
add('otherwise else', 'LOGIC', 'else');
add('time', 'TIMES');
add('twice', 'NTIMES', 2);
add('thrice', 'NTIMES', 3);
add('again', 'AGAIN');
add('is are be', 'AUX', 'is');
add('do does', 'AUX', 'do');
add('not never non', 'NEG');
add('where', 'WH', 'where');
add('what which', 'WH', 'what');
add('who', 'WH', 'who');
add('please kindly now just quickly slowly carefully robot bot bolt ok okay hey also first me gently really', 'FILLER');
add('first', 'ORD', 1);
add('hello hi greetings howdy', 'SOCIAL', 'greet');
add('thanks thank', 'SOCIAL', 'thanks');
add('good great nice awesome excellent perfect bravo amazing clever smart', 'SOCIAL', 'praise');
add('bad stupid dumb useless idiot terrible awful rubbish', 'SOCIAL', 'insult');
add('that which', 'REL');

const NUMS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1, couple: 2 };
for (const [w, n] of Object.entries(NUMS)) if (w !== 'a' && w !== 'an') add(w, 'NUM', n);

// multi-word expressions, merged into one token after spell-fixing
const PHRASES = [
  ['next to', 'PREP', 'next_to'], ['close to', 'PREP', 'near'], ['on top of', 'PREP', 'on'], ['inside of', 'PREP', 'in'],
  ['out of', 'PREP', 'in'], ['to the left of', 'PREP', 'left_of'], ['left of', 'PREP', 'left_of'],
  ['to the right of', 'PREP', 'right_of'], ['right of', 'PREP', 'right_of'], ['north of', 'PREP', 'north_of'],
  ['south of', 'PREP', 'south_of'], ['east of', 'PREP', 'east_of'], ['west of', 'PREP', 'west_of'],
  ['except for', 'PREP', 'except'], ['other than', 'PREP', 'except'], ['apart from', 'PREP', 'except'],
  ['as soon as', 'LOGIC', 'when'], ['you are blocked', 'STATE', 'blocked'], ['you are stuck', 'STATE', 'blocked'], ['you hit a wall', 'STATE', 'blocked'], ['you hit something', 'STATE', 'blocked'], ['you reach a wall', 'STATE', 'blocked'], ['the way is blocked', 'STATE', 'blocked'],
  ['and then', 'SEP', 'then'], ['after that', 'SEP', 'then'], ['or else', 'LOGIC', 'else'],
  ['how many', 'WH', 'count'], ['how much energy', 'WH', 'energy'], ['how much power', 'WH', 'energy'], ['energy level', 'WH', 'energy'], ['battery level', 'WH', 'energy'], ['what is your energy', 'WH', 'energy'],
  // how much a rule matters
  ['should be', 'AUX', 'is'], ['must be', 'AUX', 'is'], ['should come first', 'COMES', 'top'], ['should come before', 'COMES', 'more'],
  ['most important', 'IMP', 'top'], ['most importantly', 'IMP', 'top'], ['very important', 'IMP', 'top'], ['top priority', 'IMP', 'top'], ['highest priority', 'IMP', 'top'], ['above all', 'IMP', 'top'], ['above all else', 'IMP', 'top'], ['above everything', 'IMP', 'top'], ['above everything else', 'IMP', 'top'],
  ['more important', 'IMP', 'more'], ['higher priority', 'IMP', 'more'], ['less important', 'IMP', 'less'], ['lower priority', 'IMP', 'less'], ['least important', 'IMP', 'bottom'], ['lowest priority', 'IMP', 'bottom'],
  ['comes first', 'COMES', 'top'], ['comes before', 'COMES', 'more'], ['comes after', 'COMES', 'less'], ['comes last', 'COMES', 'bottom'],
  ['what are your rules', 'WH', 'rules'], ['list your rules', 'WH', 'rules'], ['list the rules', 'WH', 'rules'], ['show your rules', 'WH', 'rules'], ['show me your rules', 'WH', 'rules'], ['tell me your rules', 'WH', 'rules'],
  ['less than', 'CMP', '<'], ['lower than', 'CMP', '<'], ['more than', 'CMP', '>'], ['greater than', 'CMP', '>'], ['higher than', 'CMP', '>'], ['at least', 'CMP', '>='], ['at most', 'CMP', '<='],
  ['low on energy', 'LOW', 'low'], ['low on power', 'LOW', 'low'], ['running low', 'LOW', 'low'], ['what color', 'WH', 'color'], ['what colour', 'WH', 'color'], ['which color', 'WH', 'color'],
  ['what do you see', 'WH', 'see'], ['what can you see', 'WH', 'see'], ['look around', 'WH', 'see'],
  ['what are you holding', 'WH', 'holding'], ['what are you carrying', 'WH', 'holding'], ['what do you have', 'WH', 'holding'],
  ['who are you', 'WH', 'who'], ['what are you', 'WH', 'who'], ['what is your name', 'WH', 'who'],
  ['who is there', 'WH', 'hear'], ['who is around', 'WH', 'hear'], ['who can you hear', 'WH', 'hear'], ['who do you hear', 'WH', 'hear'], ['who else is here', 'WH', 'hear'], ['who is on the radio', 'WH', 'hear'], ['who is in range', 'WH', 'hear'],
  ['who do you obey', 'WH', 'obey'], ['who do you listen to', 'WH', 'obey'], ['who do you trust', 'WH', 'obey'], ['listen to', 'VERB', 'obey'],
  ['what can you do', 'WH', 'help'], ['where are you', 'WH', 'whereami'],
  ['can you see', 'WH', 'seeq'], ['do you see', 'WH', 'seeq'], ['are you holding', 'WH', 'holdq'], ['do you have', 'WH', 'holdq'],
  ['is there', 'WH', 'seeq'], ['are there', 'WH', 'seeq'],
  ['you are holding', 'COND', 'holding'], ['you are carrying', 'COND', 'holding'], ['you have', 'COND', 'holding'], ['you hold', 'COND', 'holding'],
  ['you see', 'COND', 'see'], ['you can see', 'COND', 'see'], ['there is', 'COND', 'see'], ['there are', 'COND', 'see'],
  ['thank you', 'SOCIAL', 'thanks'], ['well done', 'SOCIAL', 'praise'], ['good job', 'SOCIAL', 'praise'],
  ['i want you to', 'FILLER'], ['i need you to', 'FILLER'], ['i would like you to', 'FILLER'], ['could you', 'FILLER'],
  ['can you', 'FILLER'], ['would you', 'FILLER'], ['will you', 'FILLER'], ['you should', 'FILLER'], ['you must', 'FILLER'],
  ['you need to', 'FILLER'], ['try to', 'FILLER'], ['go ahead and', 'FILLER'], ['make sure to', 'FILLER'],
  ['do it again', 'VERB', 'again'], ['do that again', 'VERB', 'again'], ['repeat that', 'VERB', 'again'],
  ['one more time', 'VERB', 'again'], ['same again', 'VERB', 'again'],
  ['go home', 'VERB', 'home'], ['come back', 'VERB', 'home'], ['come home', 'VERB', 'home'], ['return home', 'VERB', 'home'],
  ['for each', 'FOREACH'], ['for every', 'FOREACH'], ['for all', 'FOREACH'],
  ['how heavy', 'WH', 'abs'], ['how big', 'WH', 'abs'], ['how large', 'WH', 'abs'], ['how small', 'WH', 'abs'], ['how light', 'WH', 'abs'],
  ['all of', 'QUANT', 'all'], ['each of', 'QUANT', 'all'], ['a couple of', 'NUM', 2],
].map(([p, tag, sem]) => ({ words: p.split(' '), tag, sem: sem === undefined ? p : sem }))
  .sort((a, b) => b.words.length - a.words.length);

const CONTRACTIONS = [[/\bdon'?t\b/g, 'do not'], [/\bdoesn'?t\b/g, 'does not'], [/\bisn'?t\b/g, 'is not'], [/\baren'?t\b/g, 'are not'],
  [/\bwhat's\b/g, 'what is'], [/\bwhere's\b/g, 'where is'], [/\bit's\b/g, 'it is'], [/\bi'd\b/g, 'i would'], [/\bi'm\b/g, 'i am'],
  [/\bthere's\b/g, 'there is'], [/\byou're\b/g, 'you are'], [/\bcan't\b/g, 'can not'], [/\bthat's\b/g, 'that is']];

const IRREGULAR = { went: 'go', took: 'take', put: 'put', got: 'get', boxes: 'box', bushes: 'bush', batteries: 'battery', held: 'hold', lit: 'lit', is: 'is', this: 'this', does: 'does', has: 'have', its: 'it', bus: 'bus', times: 'time' };

function lemma(w) {
  if (LEX.has(w)) return { w, pl: false };
  if (IRREGULAR[w]) return { w: IRREGULAR[w], pl: /s$/.test(w) };
  const tries = [];
  if (w.endsWith('ies')) tries.push([w.slice(0, -3) + 'y', true]);
  if (w.endsWith('s')) tries.push([w.slice(0, -1), true]);
  if (w.endsWith('es')) tries.push([w.slice(0, -2), true]);
  if (w.endsWith('ing')) { const b = w.slice(0, -3); tries.push([b, false], [b + 'e', false]); if (b.length > 2 && b.at(-1) === b.at(-2)) tries.push([b.slice(0, -1), false]); }
  if (w.endsWith('ed')) { const b = w.slice(0, -2); tries.push([b, false], [b + 'e', false]); if (b.length > 2 && b.at(-1) === b.at(-2)) tries.push([b.slice(0, -1), false]); }
  for (const [t, pl] of tries) if (LEX.has(t)) return { w: t, pl };
  return null;
}

// the words that say what a rule is about, so that “the light rule” finds the one about the lamp
export const ruleWords = (text) => (text.toLowerCase().match(/[a-z]+|\d+/g) || []).map((w) => { const l = lemma(w)?.w || w, n = LEX.get(l)?.find((c) => c.tag === 'NOUN'); return n ? n.sem : l; });

// is this word already part of the robots' vocabulary?
export const isWord = (w) => !!lemma(w);

// Damerau-Levenshtein edit distance
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
function spellFix(w) {
  if (w.length < 3) return null;
  const max = w.length >= 7 ? 2 : 1;
  let best = null, bd = max + 1;
  for (const cand of LEX.keys()) {
    if (Math.abs(cand.length - w.length) > max || cand.length < 3) continue;
    const d = editDistance(w, cand);
    if (d < bd || (d === bd && best && cand[0] === w[0] && best[0] !== w[0])) { bd = d; best = cand; }
  }
  return bd <= max ? best : null;
}

// "coco is its color" / "coco is the color of the crate": a new word that holds a colour
const VAR_RE = /\b([a-z]+) is (?:(?:its|their) colou?r|the colou?r of)\b/g;
export function varNames(text) { return [...text.toLowerCase().matchAll(VAR_RE)].map((m) => m[1]); }

export class ParseError extends Error {
  constructor(msg, at) { super(msg); this.at = at; }
}

// ---------- quoted radio messages: tell Nail "switch on the lamp" and go backward
// Quotes right after a robot's name group the message: what follows the closing quote is for me again.
// Each message becomes one token, so nothing inside it is parsed here. Other quotes stay plain decoration.
const isLetter = (c) => !!c && /[a-z]/i.test(c);
function closeQuote(s, i) {
  const q = s[i];
  if (q === '“' || q === '«') {
    const close = q === '“' ? '”' : '»';
    let depth = 0;
    for (let j = i; j < s.length; j++) { if (s[j] === q) depth++; else if (s[j] === close && !--depth) return j; }
    return s.indexOf(q === '“' ? '"' : close, i + 1);
  }
  if (q === '"' || q === '”') { for (let j = i + 1; j < s.length; j++) if (s[j] === '"' || s[j] === '”') return j; return -1; }
  // a single quote closes only at the end of a word, so “don't” doesn't end the message
  for (let j = i + 1; j < s.length; j++) if ((s[j] === "'" || s[j] === '’') && !isLetter(s[j + 1])) return j;
  return -1;
}
// inside quotes “me” is the robot reading them out — but words in a quote within the quote are someone else's
function speakerIsMe(body) {
  const sub = (t) => t.replace(/\b(to|near|by|behind|beside|of|from|towards?|only|obey|ignore|trust) me\b/gi, '$1 @sender').replace(/\b(?:i am|i[’']m)\b/gi, '@sender is').replace(/\bi (see|have)\b/gi, (_, v) => '@sender ' + (/see/i.test(v) ? 'sees' : 'has'));
  let out = '', at = 0;
  for (let i = 0; i < body.length; i++) {
    if (!/["“«'‘]/.test(body[i]) || isLetter(body[i - 1])) continue;
    const j = closeQuote(body, i);
    if (j < 0) continue;
    out += sub(body.slice(at, i)) + body.slice(i, j + 1);
    at = i = j + 1;
  }
  return out + sub(body.slice(at));
}
export function cutQuotes(text, env = {}) {
  const msgs = [], names = [...(env.bots || []), 'everyone', 'everybody'];
  let open = false;
  if (!env.bots || !env.bots.length) return { text, msgs, open };
  const re = new RegExp(`\\b(?:${names.join('|')})\\b\\s*[,:]?\\s*(?:(?:to|that)\\s*[,:]?\\s*)?(?=["“”«'‘])`, 'gi');
  let out = '', at = 0, m;
  while ((m = re.exec(text))) {
    const i = m.index + m[0].length;
    if (i <= at && at) continue;
    const j = closeQuote(text, i);
    if (j < 0) { open = true; break; }
    const body = text.slice(i + 1, j).trim(), stop = /[.!?]$/.test(body) ? ' .' : '';
    out += text.slice(at, i) + ` \u0001${msgs.length}\u0001${stop} `;
    msgs.push({ raw: text.slice(i, j + 1), body: body.replace(/[\s,.!;]+$/, '') });
    at = re.lastIndex = j + 1;
  }
  return { text: out + text.slice(at), msgs, open };
}

// ---------- stage 1-4: text -> tagged tokens
export function tokenize(text, env = {}) {
  const cut = cutQuotes(text, env);
  let s = cut.text.toLowerCase().replace(/[’`]/g, "'");
  for (const [re, rep] of CONTRACTIONS) s = s.replace(re, rep);
  const raw = s.match(/\u0001\d+\u0001|[a-z]+|\d+|[.,;:!?]/g) || [];
  const notes = [], fixes = [];
  const vars = new Set([...(env.vars || []), ...varNames(s).filter((n) => !LEX.has(n))]);
  if (cut.open) notes.push('A quote was opened but never closed — I took the message to run to the end of the sentence');
  const one = (t) => {
    if (t[0] === '\u0001') { const q = cut.msgs[+t.slice(1, -1)]; return { text: q.raw, word: q.raw, cands: [{ tag: 'QUOTE', sem: q.body }] }; }
    if (vars.has(t)) return { text: t, word: t, cands: [{ tag: 'VAR', sem: t }] };
    if (/^\d+$/.test(t)) return { text: t, word: t, cands: [{ tag: 'NUM', sem: +t }] };
    if (/^[,:]$/.test(t)) return { text: t, word: t, cands: [{ tag: 'SEP', sem: ',' }] };
    if (/^[.;!?]$/.test(t)) return { text: t, word: t, cands: [{ tag: 'SEP', sem: '.' }] };
    if (env.bots && env.bots.includes(t)) return { text: t, word: t, cands: [{ tag: 'BOT', sem: t }] };
    if (env.bots && env.bots.length && (t === 'everyone' || t === 'everybody')) return { text: t, word: t, cands: [{ tag: 'BOT', sem: 'everyone' }] };
    if (env.robotName && t === env.robotName) return { text: t, word: t, cands: [{ tag: 'FILLER', sem: t }] };
    if (env.macros && env.macros[t]) return { text: t, word: t, cands: [{ tag: 'MACRO', sem: t }] };
    if (env.names && env.names[t] !== undefined) return { text: t, word: t, cands: [{ tag: 'NAME', sem: t }] };
    let l = lemma(t), fixedFrom;
    if (!l) {
      let fix = spellFix(t), pl = false;
      if (!fix && t.length > 4 && t.endsWith('s')) { fix = spellFix(t.slice(0, -1)); pl = true; }
      if (fix) { l = lemma(fix); l = { w: l.w, pl: l.pl || pl }; fixedFrom = t; fixes.push([t, fix]); }
    }
    if (!l) return { text: t, word: t, cands: [{ tag: 'UNK', sem: t }] };
    const tok = { text: t, word: l.w, cands: LEX.get(l.w).map((c) => ({ ...c, pl: l.pl })) };
    if (fixedFrom) { tok.fixedFrom = fixedFrom; tok.text = l.w; }
    return tok;
  };
  // multi-word expressions are merged first (on the raw words), single words are then tagged
  const out = [];
  for (let i = 0; i < raw.length;) {
    const ph = PHRASES.find((p) => p.words.every((w, k) => raw[i + k] === w));
    if (ph) {
      out.push({ text: ph.words.join(' '), word: ph.words.join('_'), cands: [{ tag: ph.tag, sem: ph.sem }] });
      i += ph.words.length;
    } else out.push(one(raw[i++]));
  }
  out.forEach((t, i) => { t.i = i; t.tag = t.cands[0].tag; t.sem = t.cands[0].sem; });
  if (fixes.length) notes.push('Spell-fix: ' + fixes.map(([a, b]) => `“${a}” → “${b}”`).join(', '));
  return { tokens: out, notes, fixes };
}

// ---------- stage 5: tokens -> action tree
const REL_PREPS = new Set(['next_to', 'near', 'in', 'on', 'left_of', 'right_of', 'north_of', 'south_of', 'east_of', 'west_of']);
const DEST_PREPS = new Set([...REL_PREPS, 'to', 'into', 'onto', 'at']);

// “unless” / “while” turn a whole condition around
const flip = (c) => { if (c.some) c.unless = !c.unless; else c.neg = !c.neg; };

class Parser {
  constructor(tokens, env, notes, needs, depth = 0) {
    this.t = tokens; this.p = 0; this.env = env; this.notes = notes; this.needs = needs; this.depth = depth; this.lastFrame = null; this.rels = 0;
  }
  need(mod, why) { if (!this.needs.has(mod)) this.needs.set(mod, why); }
  get end() { return this.p >= this.t.length; }
  cand(tag, sem, off = 0) {
    const tok = this.t[this.p + off];
    return tok ? tok.cands.find((c) => c.tag === tag && (sem === undefined || c.sem === sem)) : undefined;
  }
  is(tag, sem, off = 0) { return !!this.cand(tag, sem, off); }
  eat(tag, sem) {
    const c = this.cand(tag, sem);
    if (!c) return null;
    const tok = this.t[this.p++];
    tok.tag = c.tag; tok.sem = c.sem;
    return { ...c, tok };
  }
  fail(msg) { throw new ParseError(msg, this.p); }
  here() { return this.end ? 'the end of the sentence' : `“${this.t[this.p].text}”`; }
  textOf(a, b) { return this.t.slice(a, b).map((t) => t.text).join(' '); }

  program() {
    const list = [];
    let sep = null;
    for (;;) {
      sep = null;
      for (;;) {
        const s = this.eat('SEP');
        if (s) sep = s.sem === 'after' ? 'after' : sep;
        // a vocative or politeness on its own: "bolt, go forward" / "please, …"
        else if (this.is('FILLER')) {
          let k = 1;
          while (this.is('FILLER', undefined, k)) k++;
          if (this.p + k < this.t.length && !this.is('SEP', undefined, k)) break;
          this.p += k;
        } else break;
      }
      if (this.end) break;
      const prefixAfter = sep === 'after' && (list.length === 0);
      const unit = this.unit();
      if (sep === 'after' && !prefixAfter && list.length) {
        this.notes.push('Reordered: “after” means the second action happens first');
        list.splice(list.length - 1, 0, unit);
      } else list.push(unit);
      if (!this.end && !this.is('SEP')) this.fail(`I understood up to “${this.textOf(Math.max(0, this.p - 3), this.p)}” but got lost at ${this.here()}.`);
    }
    if (list.length > 1) this.need('sequencer', 'several actions in one instruction');
    return list;
  }
  // a clause list for if/repeat bodies; joined by "and"/"," (and "then" when greedy)
  body(greedy) {
    const list = [this.unit()];
    for (;;) {
      const save = this.p;
      let n = 0, strong = false;
      for (let s; (s = this.eat('SEP'));) { n++; if (s.sem === '.' || s.sem === 'after' || (s.sem === 'then' && !greedy)) strong = true; }
      if (!n || strong || this.end || this.is('LOGIC', 'else') || this.ranksRule()) { if (strong || (n && this.ranksRule())) this.p = save; break; }
      list.push(this.unit());
    }
    return list;
  }
  elseBranch() {
    const save = this.p;
    while (this.eat('SEP'));
    if (!this.eat('LOGIC', 'else')) { this.p = save; return null; }
    while (this.is('SEP', ',')) this.p++;
    return this.body(false);
  }
  // “this rule”, “rule 2”, “the second rule”, “the energy rule”, “the rule about the lamp”: which rule, and where the words end
  ruleRef(k) {
    const at = (tag, i) => this.t[i] && this.t[i].cands.some((c) => c.tag === tag), stop = (i) => !this.t[i] || at('SEP', i) || at('AUX', i) || at('IMP', i) || at('COMES', i) || at('THAN', i) || /^ha(s|ve)$/.test(this.t[i].text);
    const first = this.t[k];
    if (!first) return null;
    if (/^(it|this|that)$/.test(first.text) && stop(k + 1)) return { ref: { last: true }, end: k + 1 };
    const pointing = /^(this|that)$/.test(first.text);
    if (at('DET', k)) k++;
    let r = k;
    while (!stop(r) && !at('RULE', r)) r++;
    if (!at('RULE', r)) return null;
    const words = this.t.slice(k, r).filter((t) => !t.cands.some((c) => c.tag === 'DET')), ord = words.length === 1 && words[0].cands.find((c) => c.tag === 'ORD');
    let e = r + 1;
    if (!words.length && at('NUM', e)) return { ref: { n: this.t[e].cands.find((c) => c.tag === 'NUM').sem }, end: e + 1 };
    if (ord) return { ref: ord.sem === -1 ? { last: true } : { n: ord.sem }, end: e };
    if (!words.length && at('ABOUT', e)) { e++; while (!stop(e)) { if (!at('DET', e)) words.push(this.t[e]); e++; } }
    if (!words.length) return pointing || stop(e) ? { ref: { last: true }, end: e } : null;
    const text = words.map((t) => t.text).join(' ');
    return { ref: { topic: ruleWords(text), text }, end: e };
  }
  // does “… rule is more important …” start here?
  ranksRule() {
    let k = this.p;
    if (!this.t[k]) return null;
    const r = this.ruleRef(k);
    if (!r) return null;
    const at = (tag, i) => this.t[i] && this.t[i].cands.find((c) => c.tag === tag);
    k = r.end;
    const comes = at('COMES', k);
    if (comes) return { ref: r.ref, how: comes.sem, end: k + 1 };
    if (!this.t[k] || !(at('AUX', k) || /^ha(s|ve)$/.test(this.t[k].text))) return null;
    k++; if (at('DET', k)) k++;
    const imp = at('IMP', k);
    return imp ? { ref: r.ref, how: imp.sem, end: at('RULE', k + 1) ? k + 2 : k + 1 } : null;
  }
  // how much a rule matters: “the energy rule is more important than the lamp rule”, “most important: whenever …”
  importance() {
    const at = (tag, i) => this.t[i] && this.t[i].cands.some((c) => c.tag === tag), why = 'putting rules in order of importance';
    const mark = (a, b) => { for (let i = a; i < b; i++) { const c = this.t[i].cands.find((x) => ['IMP', 'COMES', 'RULE', 'AUX', 'THAN', 'ORD', 'NUM'].includes(x.tag)); if (c) { this.t[i].tag = c.tag; this.t[i].sem = c.sem; } } };
    const s = this.p, r = this.ranksRule();
    if (r) {
      this.need('logic', why);
      this.p = r.end;
      let than = null;
      if (this.is('THAN') || (at('COMES', r.end - 1) && !this.end && !this.is('SEP'))) {
        this.eat('THAN');
        const to = this.ruleRef(this.p), rest = this.t.slice(this.p, to ? to.end : this.t.length).map((t) => t.text);
        if (to && !/^(any|all|every|each|other)\b/.test(rest.filter((w) => !/^(the|your|my)$/.test(w)).join(' '))) { than = to.ref; this.p = to.end; }
        else if (/^(any|all|every|each|others?|everything|anything|rest)$/.test(rest.find((w) => !/^(the|your|my)$/.test(w)) || '')) while (!this.end && !this.is('SEP')) this.p++;
        else this.fail(`More important than what? Name a rule, like “the lamp rule” or “rule 2”, or say “than any other rule”.`);
      }
      mark(s, this.p);
      return { act: 'priority', ref: r.ref, how: r.how === 'top' || r.how === 'more' ? 'more' : 'less', than };
    }
    let k = s;
    if (at('DET', k)) k++;
    if (!at('IMP', k)) return null;
    const how = this.t[k].cands.find((c) => c.tag === 'IMP').sem;
    k++; if (at('RULE', k)) k++;
    if (at('AUX', k)) k++;
    while (at('SEP', k)) k++;
    this.need('logic', why);
    this.p = k;
    // “the most important rule is the energy rule”
    const to = this.ruleRef(k);
    if (to && (to.end >= this.t.length || at('SEP', to.end))) { this.p = to.end; mark(s, this.p); return { act: 'priority', ref: to.ref, how: how === 'top' || how === 'more' ? 'more' : 'less', than: null }; }
    mark(s, k);
    const rule = this.end ? null : this.unit();
    if (!rule || rule.act !== 'rule' || how !== 'top') this.fail('Only rules can be more or less important. Try “most important: whenever your energy is below 30, charge”.');
    return { ...rule, top: true };
  }
  unit() {
    while (this.eat('FILLER'));
    const imp = this.importance();
    if (imp) return imp;
    if (this.is('LOGIC', 'if') || this.is('LOGIC', 'unless')) {
      const neg = this.eat('LOGIC').sem === 'unless';
      this.need('logic', 'a condition (“if”)');
      const cond = this.cond();
      if (neg) flip(cond);
      while (this.is('SEP', ',') || this.is('SEP', 'then')) this.p++;
      const then = this.body(false);
      return { act: 'if', cond, then, else: this.elseBranch() };
    }
    // "whenever …" stays on for good; "when / as soon as …" waits for the moment and fires once
    if (this.is('LOGIC', 'whenever') || this.is('LOGIC', 'when')) {
      const s = this.p;
      const once = this.eat('LOGIC').sem === 'when';
      this.need('logic', once ? 'a rule for later (“when”)' : 'a standing rule (“whenever”)');
      const cond = this.cond();
      while (this.is('SEP', ',') || this.is('SEP', 'then')) this.p++;
      const e = this.p;
      const body = this.body(false);
      return { act: 'rule', once, cond, body, text: this.textOf(e, this.p), full: this.textOf(s, this.p) };
    }
    // "until …, do X" / "while …, do X": keep doing it and re-check each time
    if (this.is('LOGIC', 'until') || this.is('LOGIC', 'while')) {
      const neg = this.eat('LOGIC').sem === 'while';
      this.need('logic', 'a loop with a stop condition (“until”)');
      const cond = this.cond();
      if (neg) flip(cond);
      while (this.is('SEP', ',') || this.is('SEP', 'then')) this.p++;
      return { act: 'until', cond, body: this.body(false) };
    }
    // "for each ball, pick it up and put it in the bin": the body runs once per thing, "it" is that thing
    if (this.is('FOREACH')) {
      this.eat('FOREACH');
      this.need('rank', 'a loop over things (“for each”)');
      this.eat('OF');
      const np = this.np();
      if (!np) this.fail(`For each what? I expected a kind of thing, but found ${this.here()}.`);
      np.quant = 'all';
      while (this.is('SEP', ',')) this.p++;
      if (this.end) this.fail(`For each ${np.text} — do what? Try “for each ball, put it in the bin”.`);
      return { act: 'foreach', np, body: this.body(true) };
    }
    if (this.is('VERB', 'repeat')) {
      this.eat('VERB', 'repeat');
      this.need('logic', 'a loop (“repeat”)');
      let n = this.times();
      while (this.is('SEP', ',')) this.p++;
      if (this.end) { this.need('memory', '“repeat” the last command'); return { act: 'again' }; }
      const body = this.body(true);
      if (n == null) n = this.times();
      if (n == null) this.fail('Repeat how many times? Try “repeat 3 times: …”.');
      return { act: 'repeat', n, body };
    }
    if ((this.is('NUM') && this.is('TIMES', undefined, 1)) || this.is('NTIMES')) {
      const n = this.times();
      this.need('logic', 'a loop (“… times”)');
      while (this.is('SEP', ',')) this.p++;
      return { act: 'repeat', n, body: this.body(true) };
    }
    const s0 = this.p;
    let node = this.clause();
    const n = this.times();
    if (n != null) { this.need('logic', 'a loop (“… times”)'); node = { act: 'repeat', n, body: [node] }; }
    while (this.eat('AGAIN') || this.eat('FILLER'));
    if (this.is('LOGIC', 'if') || this.is('LOGIC', 'unless')) {
      const neg = this.eat('LOGIC').sem === 'unless';
      this.need('logic', 'a condition (“if”)');
      const cond = this.cond();
      if (neg) flip(cond);
      node = { act: 'if', cond, then: [node], else: null };
    } else if (this.is('LOGIC', 'until') || this.is('LOGIC', 'while')) {
      const neg = this.eat('LOGIC').sem === 'while';
      this.need('logic', 'a loop with a stop condition (“until”)');
      const cond = this.cond();
      if (neg) flip(cond);
      node = { act: 'until', cond, body: [node] };
    } else if (this.is('LOGIC', 'when') || this.is('LOGIC', 'whenever')) {
      const once = this.eat('LOGIC').sem === 'when';
      this.need('logic', once ? 'a rule for later (“when”)' : 'a standing rule (“whenever”)');
      const e = this.p;
      const cond = this.cond();
      node = { act: 'rule', once, cond, body: [node], text: this.textOf(s0, e - 1), full: this.textOf(s0, this.p) };
    }
    return node;
  }
  times() {
    if (this.is('NTIMES')) return this.eat('NTIMES').sem;
    if (this.is('NUM') && this.is('TIMES', undefined, 1)) { const n = this.eat('NUM').sem; this.eat('TIMES'); return n; }
    return null;
  }
  // "your energy is below 30", "you are low on energy"
  energyCond() {
    const save = this.p;
    let c = null;
    this.eat('DET');
    if (this.eat('ENERGY')) {
      this.eat('AUX');
      const neg = !!this.eat('NEG');
      if (this.eat('LOW')) c = { kind: 'energy', op: '<', n: 30, neg };
      else if (this.is('CMP')) {
        const op = this.eat('CMP').sem;
        if (!this.is('NUM')) this.fail(`I expected a number after the comparison, but found ${this.here()}.`);
        c = { kind: 'energy', op, n: this.eat('NUM').sem, neg };
        this.eat('UNIT');
      } else this.fail(`I expected something like “below 30” after the energy, but found ${this.here()}.`);
    } else {
      this.p = save;
      if (this.is('PRON', 'you') && this.is('AUX', 'is', 1) && this.is('LOW', undefined, 2)) { this.p += 3; if (this.is('PREP', 'on') && this.is('ENERGY', undefined, 1)) this.p += 2; c = { kind: 'energy', op: '<', n: 30 }; }
    }
    if (c) this.need('gauge', 'a question about my own energy');
    return c;
  }
  // "A and B or C": “and” binds tighter than “or”
  cond() {
    const start = this.p, any = [];
    do {
      const all = [this.simpleCond()];
      for (let c; (c = this.moreCond(() => this.is('SEP', 'and'))); ) all.push(c);
      any.push(all.length > 1 ? { kind: 'and', parts: all } : all[0]);
      if (!this.is('OR')) break;
      this.p++;
    } while (true);
    const c = any.length > 1 ? { kind: 'or', parts: any } : any[0];
    c.text = this.textOf(start, this.p);
    return c;
  }
  // after “and” there may be another condition — or already the thing to do
  moreCond(joined) {
    if (!joined()) return null;
    const save = this.p, needs = new Map(this.needs), tags = this.t.map((t) => [t.tag, t.sem]);
    this.p++;
    try { return this.simpleCond(); } catch (e) {
      if (!(e instanceof ParseError)) throw e;
      this.p = save;
      this.needs.clear(); for (const [k, v] of needs) this.needs.set(k, v);
      this.t.forEach((t, i) => { [t.tag, t.sem] = tags[i]; });
      return null;
    }
  }
  // is the token a robot — one of the others, or me called by my own name?
  robotAhead(off = 0) { const t = this.t[this.p + off]; return !!t && (this.is('BOT', undefined, off) || (!!this.env.robotName && t.text === this.env.robotName)); }
  // "Nail is on the pad", "Nail is holding a ball", "Nail sees a red ball"
  robotCond() {
    const own = !this.is('BOT'), start = this.p;
    let np;
    if (own) { this.t[this.p].tag = 'BOT'; this.p++; np = { bot: this.env.robotName, text: this.env.robotName }; } else np = this.np({ subject: true });
    const who = own ? null : np.bot, name = this.textOf(start, this.p), word = () => (this.end ? '' : this.t[this.p].text);
    if (who === 'everyone') this.fail('Everyone at once? Name the robot I should watch.');
    let neg = false;
    const thing = (msg) => { if (this.is('PRON', 'you') && msg === 'sees') { this.p++; return { bot: this.env.robotName, text: 'you' }; } const o = this.np(); if (!o) this.fail(`${name} ${msg} what? I found ${this.here()}.`); return o; };
    if (this.is('AUX', 'do') || word() === 'can') { this.p++; neg = !!this.eat('NEG'); }
    if (this.eat('SEE')) {
      if (who) this.need('radio', `a question for another robot (what does ${name} see?)`);
      return who ? { kind: 'sees', who, np: thing('sees'), neg } : { kind: 'exists', np: thing('sees'), neg };
    }
    const has = () => (this.is('VERB', 'pick') || word() === 'has' || word() === 'have' || word() === 'got');
    if (has()) { this.p++; return { kind: 'holding', who, np: thing('is holding'), neg }; }
    // "Nail stands on the lift", "Nail reaches the lift"
    const mv = !neg && word().match(/^(stands?|sits|waits|gets|steps|goes|arrives|reaches|enters)$/);
    if (mv) {
      this.p++;
      let prep = this.is('PREP') ? this.eat('PREP').sem : 'at';
      if (!REL_PREPS.has(prep) || prep === 'in') prep = 'at';
      const rel = { prep, np: thing(mv[1]) };
      this.need('spatial', 'a spatial relation');
      return who || np.and ? { kind: 'is', np, neg, rel } : { kind: 'self', neg, rel };
    }
    if (!this.eat('AUX', 'is')) this.fail(`I expected “is”, “has” or “sees” after ${name}, but found ${this.here()}.`);
    if (this.is('NEG') && this.is('VERB', 'pick', 1)) { this.p++; neg = true; }
    if (has()) { this.p++; return { kind: 'holding', who, np: thing('is holding'), neg }; }
    if (this.is('CMPADJ')) return this.cmpTail(np);
    if (/^(standing|waiting|sitting)$/.test(word())) this.p++;
    const pr = this.pred();
    if (!pr.rel) this.fail(`I can check where ${name} is, what it holds or what it sees — not that.`);
    return who || np.and ? { kind: 'is', np, ...pr } : { kind: 'self', ...pr };
  }
  simpleCond() {
    if (!this.robotAhead()) while (this.is('FILLER') && !this.robotAhead()) this.p++;
    const start = this.p;
    let c;
    if (this.robotAhead()) { c = this.robotCond(); c.text = this.textOf(start, this.p); return c; }
    if (this.t[start] && (this.t[start].text === 'i' || this.is('PLAYER') || (this.is('DET') && this.is('PLAYER', undefined, 1)))) this.fail('The player is at the controls, not on the map — I can’t check that.');
    if ((c = this.energyCond())) { /* numeric self-monitoring */ }
    else if (this.is('STATE')) c = { kind: this.eat('STATE').sem };
    else if (this.is('PRON', 'you') && this.is('AUX', 'is', 1) && (this.is('PREP', undefined, 2) || (this.is('NEG', undefined, 2) && this.is('PREP', undefined, 3)))) {
      this.p += 2;
      const neg = !!this.eat('NEG');
      const prep = this.eat('PREP').sem;
      if (!REL_PREPS.has(prep)) this.fail(`I can't test “${prep.replace('_', ' ')}” about myself — try “on”, “next to” or “near”.`);
      const np = this.np();
      if (!np) this.fail(`I expected a thing after “${prep.replace('_', ' ')}”, but found ${this.here()}.`);
      c = { kind: 'self', rel: { prep, np }, neg };
    }
    else if (this.is('COND')) {
      const k = this.eat('COND').sem;
      if (k !== 'holding' && this.countAhead()) c = this.countCmp();
      else {
        const np = this.np();
        if (!np) this.fail(`After “if ${this.textOf(start, this.p)}” I expected a thing, but found ${this.here()}.`);
        c = { kind: k === 'holding' ? 'holding' : 'exists', np };
      }
    } else {
      // "exactly one of the two lamps is on", "at least two balls are red", "no lamp is on"
      let some = null;
      const op = this.is('CMP') && this.is('NUM', undefined, 1) ? this.eat('CMP').sem : (this.is('ONLY') && this.is('NUM', undefined, 1) && this.eat('ONLY'), '=');
      if ((this.is('NUM') && !this.is('AUX', undefined, 1)) || this.is('NONE')) {
        some = { op, n: (this.eat('NONE') || this.eat('NUM')).sem };
        this.eat('OF');
      }
      const np = this.np({ subject: true });
      if (np && some) { np.num = null; np.super = np.super || undefined; }
      if (!np) this.fail(`After “if” I expected a condition like “the door is open”, but found ${this.here()}.`);
      if (!this.eat('AUX', 'is')) this.fail(`I expected “is” in the condition, but found ${this.here()}.`);
      const off = (this.is('NEG') ? 1 : 0), same = this.cand('SAME', undefined, off) || (this.is('DET', undefined, off) && this.cand('SAME', undefined, off + 1));
      if (same) { while (!this.is('SAME')) this.p++; this.eat('SAME'); c = { kind: 'same', np, neg: (same.sem === 'different') !== !!off }; }
      else c = this.is('CMPADJ') ? this.cmpTail(np) : { kind: 'is', np, some, ...this.pred() };
    }
    c.text = this.textOf(start, this.p);
    return c;
  }
  // "more red balls than blue balls" / "more than 2 crates" (after "there are")
  countAhead() { return this.is('MORE') || (this.is('CMP') && this.is('NUM', undefined, 1)); }
  countCmp() {
    this.need('rank', 'comparing two counts');
    if (this.is('CMP')) {
      const op = this.eat('CMP').sem, n = this.eat('NUM').sem;
      const a = this.np();
      if (!a) this.fail(`More than ${n} of what? I found ${this.here()}.`);
      return { kind: 'count', a, op, n };
    }
    const op = this.eat('MORE').sem;
    const a = this.np();
    if (!a) this.fail(`I expected a kind of thing to count, but found ${this.here()}.`);
    if (!this.eat('THAN')) this.fail(`I expected “than …” to compare with, but found ${this.here()}.`);
    if (this.is('NUM') && !this.canStartNPafterNum()) return { kind: 'count', a, op, n: this.eat('NUM').sem };
    const b = this.np();
    if (!b) this.fail(`More than what? I expected a kind of thing after “than”, but found ${this.here()}.`);
    return { kind: 'count', a, op, b };
  }
  canStartNPafterNum() { return ['ADJ', 'NOUN', 'SUPER', 'OTHER'].some((t) => this.is(t, undefined, 1)); }
  // "(the crate is) heavier than the ball" / "closer to the bin than the lamp"
  cmpTail(a) {
    const tok = this.eat('CMPADJ');
    this.need('rank', `the comparison “${tok.tok.text}”`);
    let ref = null;
    if (!this.end && (this.t[this.p].text === 'to' || this.t[this.p].text === 'from') && this.canStartNP(1)) { this.p++; ref = this.np1({ noRel: true }); }
    if (!this.eat('THAN')) this.fail(`“${tok.tok.text}” than what? I expected “than …”, but found ${this.here()}.`);
    const b = this.np();
    if (!b) this.fail(`I expected a thing after “than”, but found ${this.here()}.`);
    return { kind: 'cmp', key: tok.sem, word: tok.tok.text, a, b, ref };
  }
  pred() {
    const neg = !!this.eat('NEG');
    if (neg) this.need('logic', 'negation (“not”)');
    if (this.is('ADJ')) return { neg, adj: this.eat('ADJ').sem };
    if ((this.is('PART', 'on') && !this.canStartNP(1)) || this.is('PART', 'off')) return { neg, adj: { k: 'state', v: this.eat('PART').sem } };
    if (this.is('PREP') && REL_PREPS.has(this.cand('PREP').sem)) {
      const prep = this.eat('PREP').sem;
      const np = this.np();
      if (!np) this.fail(`I expected a thing after “${prep.replace('_', ' ')}”.`);
      this.need('spatial', 'a spatial relation');
      return { neg, rel: { prep, np } };
    }
    this.fail(`I expected a property like “open”, “red” or “in the bin”, but found ${this.here()}.`);
  }

  // who may give me orders: "never obey Zig", "obey only Nail", "obey everyone"
  access() {
    let k = 0, neg = false, only = false;
    if (this.is('AUX', 'do')) k++;
    if (this.is('NEG', undefined, k)) { neg = true; k++; } else if (k) return null;
    if (this.is('ONLY', undefined, k)) { only = true; k++; }
    const v = this.cand('VERB', 'obey', k) || this.cand('VERB', 'ignore', k);
    if (!v) return null;
    k++;
    if (this.is('ONLY', undefined, k)) { only = true; k++; }
    this.t.slice(this.p, this.p + k).forEach((t) => { t.tag = t.cands.some((c) => c.tag === 'VERB') ? 'VERB' : t.cands[0].tag; });
    this.p += k;
    const who = [], name = () => (this.is('BOT') ? this.eat('BOT').sem : this.t[this.p] && this.t[this.p].text === 'me' ? (this.p++, 'me') : this.is('PLAYER') || (this.is('DET') && this.is('PLAYER', undefined, 1)) ? (this.eat('DET'), this.eat('PLAYER').sem) : null);
    const first = name();
    if (!first && this.is('PRON', 'you')) this.fail('Me? I can\'t give myself orders. Did you mean “obey only me”?');
    if (!first) this.fail(`Obey whom? I expected a robot’s name, but found ${this.here()}.`);
    who.push(first);
    // "obey only Nail and Screw" — but not "never obey Zig and Screw, press …"
    while (this.is('SEP') && !this.is('SEP', '.') && (this.is('BOT', undefined, 1)) && (this.p + 2 >= this.t.length || this.is('SEP', '.', 2))) { this.p++; who.push(name()); }
    this.need('radio', 'a rule about whose orders to follow');
    if (v.sem === 'ignore') neg = !neg;
    if (neg && only) this.fail('That is a knot! Say “obey only Nail” or “never obey Zig”.');
    return { act: 'access', mode: only ? 'only' : neg ? 'never' : 'allow', who };
  }
  clause() {
    while (this.eat('FILLER') || (this.is('PRON', 'you') && this.eat('PRON', 'you')));
    if (this.eat('AGAIN')) { this.need('memory', 'repeating the last command'); return { act: 'again' }; }
    if (this.end || this.is('SEP')) this.fail('That instruction seems to be empty.');
    const start = this.p;
    if (this.is('VAR') && this.is('AUX', 'is', 1)) {
      const name = this.eat('VAR').sem; this.eat('AUX');
      this.need('memory', `the new word “${name}” (it holds a colour)`);
      const isColor = (k = 0) => this.t[this.p + k] && /^colou?r$/.test(this.t[this.p + k].text);
      if (this.is('PRON', 'it') && isColor(1)) { const tok = this.t[this.p]; this.p += 2; return { act: 'bind', name, np: { pron: 'it', text: tok.text } }; }
      this.eat('DET');
      if (isColor() && this.is('OF', undefined, 1)) {
        this.p += 2;
        const np = this.np();
        if (!np) this.fail(`The colour of what? I found ${this.here()}.`);
        return { act: 'bind', name, np };
      }
      this.fail(`A new word can hold a colour: try “${name} is its color” or “${name} is the color of the crate”.`);
    }
    const acl = this.access();
    if (acl) return acl;
    if (this.is('NEG') && this.t[this.p].text === 'never') {
      this.p++; this.need('logic', 'a prohibition (“never”)');
      const s = this.p;
      this.lenient = true;
      let inner;
      try { inner = this.clause(); } finally { this.lenient = false; }
      return { act: 'forbid', inner, text: this.textOf(s, this.p) };
    }
    if (this.is('AUX', 'do') && this.is('NEG', undefined, 1)) {
      this.p += 2; this.need('logic', 'negation (“don’t”)');
      const inner = this.clause();
      return { act: 'negated', inner, text: this.textOf(start, this.p) };
    }
    if (this.is('SOCIAL')) {
      const kind = this.eat('SOCIAL').sem;
      while (this.eat('FILLER') || this.eat('SOCIAL') || this.eat('NOUN') || this.eat('VERB') || this.eat('PRON'));
      return { act: 'social', kind };
    }
    if (this.is('MACRO')) {
      const name = this.eat('MACRO').sem;
      this.need('memory', `the taught word “${name}”`);
      if (this.depth > 4) this.fail(`“${name}” is defined in terms of itself — my head is spinning.`);
      const sub = parse(this.env.macros[name], this.env, this.depth + 1);
      if (!sub.ok) this.fail(`I know “${name}” but its definition confuses me: ${sub.error}`);
      for (const [k, v] of sub.needs) this.need(k, v);
      this.notes.push(`Memory: “${name}” → “${this.env.macros[name]}”`);
      return { act: 'macro', name, body: sub.actions };
    }
    // talking to another robot: "Screw, press the button" / "tell Screw to press the button"
    if (this.is('BOT') || (this.is('VERB', 'tell') && this.is('BOT', undefined, 1))) {
      const vocative = !this.eat('VERB', 'tell');
      const bot = this.eat('BOT').sem;
      while (this.is('SEP', ',')) this.p++;
      if (this.is('PREP', 'to') || (this.t[this.p] && this.t[this.p].text === 'that' && !(this.is('NOUN', undefined, 1) && !this.t[this.p + 1].fixedFrom))) this.p++;
      while (this.is('SEP', ',')) this.p++;
      // quotes mark exactly where the message ends; the rest of the sentence is mine
      if (this.is('QUOTE')) {
        const body = this.eat('QUOTE').sem;
        if (!body) this.fail(`Tell ${bot} what? The quotes are empty.`);
        this.need('radio', `a message for another robot (“${bot}”)`);
        this.notes.push(`Quoted message: only “${body}” goes to ${bot}; what follows is for me`);
        // inside quotes I am the one speaking, so “to me” is me
        return { act: 'tell', bot, quoted: true, text: (this.env.bots || []).some((n) => new RegExp(`^${n}\\s*,`, 'i').test(body)) ? body : speakerIsMe(body) };
      }
      // the message runs to the end of the sentence, or until another robot is addressed
      const s = this.p;
      // “…, whenever the door is open, tell Screw to …”: the comma after the condition doesn't end the message
      let lead = this.t[s] && /^(if|when|whenever|while|unless|until|as soon as)$/.test(this.t[s].text);
      let e = s;
      for (; e < this.t.length; e++) {
        const at = (tag, sem, k) => this.t[e + k] && this.t[e + k].cands.some((c) => c.tag === tag && (sem === undefined || c.sem === sem));
        if (at('SEP', '.', 0)) break;
        if (lead && at('SEP', ',', 0)) { lead = false; continue; }
        // "…, whenever the lamp is on and Screw is on the pad, …": still the condition
        if (lead && at('SEP', 'and', 0) && at('BOT', undefined, 1) && this.t[e + 2] && /^(is|has|sees|does|can)$/.test(this.t[e + 2].text)) continue;
        if (at('SEP', undefined, 0)) { let k = 1; while (at('SEP', undefined, k) || at('FILLER', undefined, k)) k++; if (at('BOT', undefined, k) || (at('VERB', 'tell', k) && at('BOT', undefined, k + 1))) break; }
      }
      if (e === s) this.fail(`Tell ${bot} what? Try “tell ${bot} to press the button”.`);
      const words = this.t.slice(s, e);
      // direct speech ("Nail, …"): you = Nail (it fills that in itself), me = the robot talking to it
      // indirect speech ("tell Nail to …"): I am the one spoken to, so you = me, and me = the player
      // "Nail, Screw, … me": Nail speaks those words to Screw, so Nail fills in “me”
      const spoken = words[0].cands.some((c) => c.tag === 'BOT') && (!words[1] || words[1].cands.some((c) => c.tag === 'SEP'));
      const who = { you: vocative ? null : '@sender', me: spoken ? null : vocative || !this.env.main ? '@sender' : 'player' };
      words.forEach((t, k) => {
        if (typeof t.fixedFrom === 'string') t.text = t.fixedFrom;
        delete t.fixedFrom;
        const after = k > 0 && words[k - 1].cands, orders = after && after.some((c) => c.tag === 'ONLY' || (c.tag === 'VERB' && (c.sem === 'obey' || c.sem === 'ignore')));
        // "whenever I am on the lift" / "tell Nail to … when you are on the lift"
        const cl = t.text.match(/^(i|you)(?: (are holding|are carrying|have|hold|can see|see))?$/), next = words[k + 1] && words[k + 1].text;
        const subj = cl && after && after.some((c) => c.tag === 'LOGIC' || c.tag === 'OR' || c.sem === 'and') && who[cl[1] === 'i' ? 'me' : 'you'];
        if (subj && (cl[2] || /^(am|are|see|have)$/.test(next))) {
          t.out = subj + (cl[2] ? ' ' + { are: 'is holding', have: 'has', hold: 'has', can: 'sees', see: 'sees' }[cl[2].split(' ')[0]] : '');
          if (!cl[2]) words[k + 1].be = { am: 'is', are: 'is', see: 'sees', have: 'has' }[next];
        } else t.out = t.be || (after && (orders || after.some((c) => c.tag === 'PREP')) && who[t.text]) || t.text;
        t.tag = t.cands.some((c) => c.tag === 'BOT') ? 'BOT' : 'QUOTE';
      });
      this.p = e;
      this.need('radio', `a message for another robot (“${bot}”)`);
      return { act: 'tell', bot, text: words.map((t) => t.out).join(' ').replace(/ ([,.?!;:])/g, '$1') };
    }
    if (this.is('VERB', 'tell')) this.fail('Tell whom? I expected a robot’s name, like “tell Screw to …”.');
    // “what is your most important rule?”, “which rules do you have?”
    if (this.is('WH', 'rules') || (this.is('WH', 'what') && this.t.slice(this.p).some((t) => t.cands.some((c) => c.tag === 'RULE')))) { while (!this.end && !this.is('SEP')) this.p++; return { act: 'query', q: 'rules' }; }
    if (this.is('WH')) return this.question();
    // "does Nail see a ball?" / "is Nail holding a ball?"
    if (this.is('BOT', undefined, 1) && (this.is('AUX', 'do') || (this.is('AUX', 'is') && this.is('VERB', 'pick', 2)))) {
      const [aux, who] = this.t.splice(this.p, 2);
      this.t.splice(this.p, 0, who, aux); // read it as a statement: "Nail does see a ball"
      let cond;
      try { cond = this.robotCond(); } finally { this.t.splice(start, 2, aux, who); }
      cond.text = this.textOf(start, this.p);
      return { act: 'query', q: 'cond', cond };
    }
    // "are you Zig?"
    if (this.is('AUX', 'is') && this.is('PRON', 'you', 1) && this.t[this.p + 2] && !this.is('PREP', undefined, 2) && !this.is('SEP', undefined, 2)) {
      this.p += 2; this.eat('DET');
      const t = this.t[this.p++], name = typeof t.fixedFrom === 'string' ? t.fixedFrom : t.text;
      delete t.fixedFrom; t.text = name; t.tag = 'NAME';
      return { act: 'query', q: 'areyou', name };
    }
    if (this.is('AUX', 'is')) {
      this.eat('AUX');
      const np = this.np({ noRel: true });
      if (!np) this.fail(`“Is …” what? I expected a thing but found ${this.here()}.`);
      if (this.is('CMPADJ')) { const cond = this.cmpTail(np); cond.text = this.textOf(start + 1, this.p); return { act: 'query', q: 'cond', cond }; }
      return { act: 'query', q: 'is', np, ...this.pred() };
    }
    if (this.is('VERB')) return this.verbClause();
    if (this.is('DIR')) return this.moveArgs('go');
    if (this.is('UNK')) this.fail(`I don't know the word “${this.t[this.p].text}”.`);
    const np = this.np();
    if (np && this.lastFrame) {
      this.notes.push('Ellipsis: reused the previous verb');
      return this.lastFrame(np);
    }
    if (np) throw new ParseError(`I see you mention ${this.textOf(start, this.p)}, but what should I do? Start with a verb like “go to”, “pick up” or “paint”.`, start);
    this.fail(`I can't start an instruction with ${this.here()}. Try a verb like “go”, “pick up”, “put”.`);
  }

  question() {
    const q = this.eat('WH').sem;
    // "what does Nail see?": ask Nail
    if (q === 'what' && this.is('AUX', 'do') && this.is('BOT', undefined, 1) && this.is('SEE', undefined, 2)) {
      this.p++; const bot = this.eat('BOT').sem; this.eat('SEE');
      this.need('radio', `a question for another robot (“${bot}”)`);
      return { act: 'tell', bot, text: 'what do you see?' };
    }
    const wantNP = (msg) => { const np = this.np(); if (!np) this.fail(msg + ` (found ${this.here()})`); return np; };
    const tail = () => { while (this.eat('WH', 'seeq') || this.eat('COND') || this.eat('FILLER') || this.eat('PRON', 'there') || this.eat('PRON', 'here')); };
    let node;
    if (q === 'where') { this.eat('AUX'); node = { act: 'query', q: 'where', np: wantNP('Where is what?') }; this.eat('AUX'); }
    else if (q === 'count') { node = { act: 'query', q: 'count', np: wantNP('How many of what?') }; this.eat('AUX'); if ((this.is('PART', 'on') && !this.canStartNP(1)) || this.is('PART', 'off')) node.np.adjs?.push({ k: 'state', v: this.eat('PART').sem }); else if (this.is('ADJ')) node.np.adjs?.push(this.eat('ADJ').sem); tail(); if (this.is('PREP')) { const save = this.p; const prep = this.eat('PREP').sem; const rn = REL_PREPS.has(prep) && this.np(); if (rn) { node.np.rel = { prep, np: rn }; this.need('spatial', 'a spatial relation'); } else this.p = save; } }
    else if (q === 'energy') { this.need('gauge', 'a question about my own energy'); while (this.eat('AUX') || this.eat('COND') || this.eat('WH', 'holdq') || this.eat('LOW') || (this.is('PRON', 'you') && ++this.p) || this.eat('VERB') || this.eat('PART')); node = { act: 'query', q: 'energy' }; }
    else if (q === 'color') { this.eat('AUX'); node = { act: 'query', q: 'color', np: wantNP('What color is what?') }; this.eat('AUX'); }
    else if (q === 'seeq' && this.countAhead()) { const s0 = this.p; const cond = this.countCmp(); cond.text = this.textOf(s0, this.p); node = { act: 'query', q: 'cond', cond }; }
    else if (q === 'abs') { this.eat('AUX'); this.np(); this.eat('AUX'); node = { act: 'query', q: 'abs' }; }
    else if (q === 'seeq') node = { act: 'query', q: 'exists', np: wantNP('Is there a what?') };
    else if (q === 'holdq') node = { act: 'query', q: 'holdq', np: wantNP('Am I holding what?') };
    else if (q === 'what' && this.is('AUX', 'is', 0) && this.is('VAR', undefined, 1)) { this.eat('AUX'); node = { act: 'query', q: 'var', name: this.eat('VAR').sem }; }
    else if (q === 'what') {
      this.eat('AUX');
      if (this.is('PREP') && REL_PREPS.has(this.cand('PREP').sem)) {
        const prep = this.eat('PREP').sem;
        this.need('spatial', 'a spatial relation');
        node = { act: 'query', q: 'whatrel', prep, np: wantNP('…what?') };
      } else {
        const np = this.np();
        if (!np) this.fail('I can answer “what is in the bin?”, “what do you see?”, “what color is …?” — but not that one.');
        // "which crate is the heaviest?" / "which ball is closer?"
        if (this.is('AUX', 'is') && (this.is('SUPER', undefined, 1) || this.is('CMPADJ', undefined, 1) || (this.is('DET', undefined, 1) && this.is('SUPER', undefined, 2)))) {
          this.eat('AUX'); this.eat('DET');
          np.super = (this.eat('SUPER') || this.eat('CMPADJ')).sem; delete np.quant; np.plural = false;
          this.need(np.super === 'nearest' || np.super === 'farthest' ? 'spatial' : 'rank', 'ranking things');
        }
        node = { act: 'query', q: 'where', np };
      }
    } else node = { act: 'query', q };
    tail();
    return node;
  }


  verbClause() {
    const start = this.p;
    const v = this.eat('VERB');
    const verb = v.sem, word = v.tok.text;
    const P = this;
    const obj = (msg, opts) => { const np = P.np(opts); if (!np) P.fail(`${msg} (I found ${P.here()} instead.)`); return np; };
    const frame = (fn) => { this.lastFrame = fn; };
    switch (verb) {
      case 'go': case 'come': {
        if (this.is('DIR') || this.is('NUM') || this.is('SEP') || this.end) {
          if (verb === 'come') { this.eat('PRON', 'here'); return { act: 'home' }; }
          return this.moveArgs(verb);
        }
        if (this.eat('PRON', 'there') || this.eat('PRON', 'here')) { this.need('coref', '“there”'); return { act: 'goto', np: { pron: 'there' }, prep: 'to' }; }
        let prep = 'to';
        const explicit = this.is('PREP');
        if (explicit) prep = this.eat('PREP').sem;
        if (this.is('DET') && this.is('DIR', undefined, 1)) this.p++;
        if (this.is('DIR')) return this.moveArgs(verb);
        if (this.eat('PRON', 'there') || this.eat('PRON', 'here')) { this.need('coref', '“there”'); return { act: 'goto', np: { pron: 'there' }, prep: 'to' }; }
        const np = this.np();
        if (!np) {
          if (this.is('UNK')) this.fail(`I don't know the word “${this.t[this.p].text}”.`);
          this.fail(`Go where? I expected a direction or a place after “${this.textOf(start, this.p)}”, but found ${this.here()}.`);
        }
        if (np.type === 'home') return { act: 'home' };
        if (prep === 'next_to' || prep === 'near') this.need('spatial', 'a spatial relation');
        // "move the ball to the bin" = put
        if (prep === 'to' && this.is('PREP') && DEST_PREPS.has(this.cand('PREP').sem) && word !== 'go') {
          const dprep = this.eat('PREP').sem;
          return { act: 'put', np, dest: { prep: dprep, np: obj('Move it where?') } };
        }
        if (word === 'move' && !explicit && !np.pron) {
          let host = np.and ? np.and.at(-1) : np;
          while (host.rel && host.rel.np.rel) host = host.rel.np;
          if (!host.rel) this.fail('Move it where? Try “move the ball to the bin”.');
          const dest = host.rel; delete host.rel; this.rels--; host.text = this.textOf(host.start, host.relAt); this.rels--;
          return { act: 'put', np, dest };
        }
        frame((n) => ({ act: 'goto', np: n, prep }));
        return { act: 'goto', np, prep };
      }
      case 'turn': case 'face': case 'switch': case 'lighton': {
        // turn on the lamp / turn the lamp on / turn left / turn to the door
        if (verb !== 'face' && (this.is('PART', 'on') || this.is('PART', 'off'))) {
          const on = this.eat('PART').sem === 'on';
          return { act: 'switch', np: this.np(), on };
        }
        if (verb === 'lighton') return { act: 'switch', np: this.np(), on: true };
        if (this.is('DIR') || this.is('NUM')) return this.moveArgs('turn');
        if (this.is('PREP')) this.eat('PREP');
        if (this.is('DIR')) return this.moveArgs('turn');
        const np = this.np();
        if (!np) {
          if (verb === 'turn' && (this.end || this.is('SEP'))) return { act: 'turn', dir: 'around', n: 1 };
          this.fail(`${word} … which way? Try “turn left” or “turn on the lamp”. (I found ${this.here()}.)`);
        }
        if (this.is('PART', 'on') || this.is('PART', 'off')) return { act: 'switch', np, on: this.eat('PART').sem === 'on' };
        if (verb === 'switch') return { act: 'press', np };
        return { act: 'face', np };
      }
      case 'pick': case 'drop': case 'put': {
        const part0 = this.eat('PART');
        // "take 3 steps forward"
        if (this.is('NUM') && this.is('UNIT', undefined, 1)) return this.moveArgs('go');
        let np = null;
        if (!(this.is('PREP') && !this.is('PRON'))) np = this.np();
        // "put it on the pad": here “on” starts the destination, it is not the particle of “put on”
        const part = (this.is('PREP') && this.canStartNP(1) ? null : this.eat('PART')) || part0;
        let dest = this.dest();
        if (!np && verb === 'pick') this.fail(`${word} what? I expected a thing after “${word}”, but found ${this.here()}.`);
        if (verb === 'pick' && !dest) {
          frame((n) => ({ act: 'pick', np: n }));
          return { act: 'pick', np };
        }
        if (!dest && np) {
          // PP-attachment: "put the ball in the bin" -> "in the bin" belongs to the verb, not the ball
          let host = np.and ? np.and.at(-1) : np;
          let parent = null;
          while (host.rel && host.rel.np.rel) { parent = host; host = host.rel.np; }
          if (host.rel && !(part && part.sem === 'down')) {
            dest = host.rel; delete host.rel; this.rels--; host.text = this.textOf(host.start, host.relAt);
            this.notes.push(`PP-attachment: “${dest.prep.replace('_', ' ')} …” attached to the verb “${word}” (destination), not to the noun`);
          }
        }
        if (!dest) {
          if (verb === 'put' && !(part && part.sem === 'down') && !['leave', 'throw', 'toss'].includes(word)) this.fail(`${word} ${np ? 'it' : 'what'} where? Try “${word} the ball in the bin”.`);
          return { act: 'drop', np };
        }
        frame((n) => ({ act: 'put', np: n, dest }));
        return { act: 'put', np, dest };
      }
      case 'press': case 'toggle': {
        const np = obj(`${word} what?`);
        frame((n) => ({ act: 'press', np: n }));
        return { act: 'press', np };
      }
      case 'open': case 'close': {
        const np = obj(`${word} what?`);
        return { act: 'switch', np, on: verb === 'open', door: true };
      }
      case 'paint': {
        const np = obj(`${word} what?`, { noRel: false });
        this.eat('PREP'); this.eat('PART');
        if (this.lenient && (this.end || this.is('SEP'))) return { act: 'paint', np, color: null };
        if (this.is('VAR')) { const v = this.eat('VAR').sem; this.need('memory', `the word “${v}” (it holds a colour)`); return { act: 'paint', np, color: null, colorVar: v }; }
        if (!this.is('ADJ') || this.cand('ADJ').sem.k !== 'color') this.fail(`${word} it which color? Try “paint the crate blue”. (I found ${this.here()}.)`);
        const color = this.eat('ADJ').sem.v;
        frame((n) => ({ act: 'paint', np: n, color }));
        return { act: 'paint', np, color };
      }
      case 'say': {
        const s = this.p;
        while (!this.end && !this.is('SEP', '.') && !this.is('SEP', 'then') && !this.is('LOGIC', 'else') && !(this.is('SEP') && this.is('LOGIC', 'else', 1))) this.p++;
        const words = this.t.slice(s, this.p);
        for (const t of words) { if (typeof t.fixedFrom === 'string') t.text = t.fixedFrom; delete t.fixedFrom; t.tag = 'QUOTE'; }
        return { act: 'say', text: words.map((t) => t.text).join(' ') || '…' };
      }
      case 'charge': {
        if (this.is('PRON', 'you')) this.p++;
        this.eat('PART');
        if (this.is('PREP') && this.canStartNP(1)) this.eat('PREP');
        return { act: 'charge', np: this.np() };
      }
      case 'dance': this.eat('DIR', 'around'); return { act: 'dance' };
      case 'wait': while (this.eat('PRON', 'there') || this.eat('PRON', 'here')); return { act: 'wait' };
      case 'find': { const np = obj(`${word} what?`); frame((n) => ({ act: 'find', np: n })); return { act: 'find', np }; }
      case 'home': this.eat('PREP'); this.np(); return { act: 'home' };
      case 'count': return { act: 'query', q: 'count', np: obj('Count what?') };
      case 'see': this.np(); return { act: 'query', q: 'see' };
      case 'help': return { act: 'query', q: 'help' };
      case 'again': this.need('memory', 'repeating the last command'); return { act: 'again' };
      case 'name': {
        const np = obj(`${word} what?`, { noRel: false });
        if (this.end) this.fail(`${word} it what? Try “call the red crate bob”.`);
        const nt = this.t[this.p++];
        if (typeof nt.fixedFrom === 'string') { nt.text = nt.fixedFrom; delete nt.fixedFrom; }
        const name = nt.text; nt.tag = 'NAME';
        this.need('memory', 'naming a thing');
        return { act: 'name', np, name };
      }
      case 'forget': {
        if (this.end) this.fail('Forget what?');
        const rr = !/^rules$/.test(this.t[this.p].text) && !/^(all|every)$/.test(this.t[this.p].text) && !(this.is('RULE') && this.p + 1 >= this.t.length) && this.ruleRef(this.p);
        if (rr && !rr.ref.last && !this.t.slice(this.p, rr.end).some((t) => t.text === 'rules') || (rr && rr.ref.last && rr.end - this.p > 1 && !this.t.slice(this.p, rr.end).some((t) => t.text === 'rules'))) { this.p = rr.end; return { act: 'forget', name: 'rule', rule: rr.ref }; }
        const nt = this.t[this.p++];
        if (typeof nt.fixedFrom === 'string') { nt.text = nt.fixedFrom; delete nt.fixedFrom; }
        let name = nt.text;
        for (; !this.end && !this.is('SEP'); this.p++) if (/^(all|every|the|your|my)$/.test(nt.text) && this.is('RULE')) name = 'rules';
        return { act: 'forget', name };
      }
    }
    this.fail(`I know the verb “${word}” but not how to use it here.`);
  }

  dest() {
    if (this.eat('PRON', 'there') || this.eat('PRON', 'here')) { this.need('coref', '“there”'); return { prep: 'at', np: { pron: 'there' } }; }
    if (!(this.is('PREP') && DEST_PREPS.has(this.cand('PREP').sem))) return null;
    const save = this.p;
    const prep = this.eat('PREP').sem;
    if (this.eat('PRON', 'there') || this.eat('PRON', 'here')) { this.need('coref', '“there”'); return { prep: 'at', np: { pron: 'there' } }; }
    const np = this.np();
    if (!np) { this.p = save; return null; }
    return { prep, np };
  }

  // "forward 3", "3 steps forward", "north by 2", "left"
  moveArgs(verb) {
    let dir = null, n = null, deg = false;
    for (;;) {
      if (this.is('DIR') && !dir) dir = this.eat('DIR').sem;
      else if (this.is('NUM') && n == null && !this.is('TIMES', undefined, 1)) n = this.eat('NUM').sem;
      else if (this.is('UNIT')) deg = this.eat('UNIT').sem === 'degree' || deg;
      else if ((this.is('PREP', 'near') || this.is('PREP', 'to') || this.is('DET')) && (this.is('DIR', undefined, 1) || this.is('NUM', undefined, 1) || this.is('DET', undefined, 1))) this.p++;
      else break;
    }
    if (verb === 'turn') {
      if (deg || (n != null && n >= 45)) n = Math.round((n || 90) / 90);
      return { act: 'turn', dir: dir || 'right', n: n || 1 };
    }
    return { act: 'move', dir: dir || 'forward', n: n == null ? 1 : n };
  }

  nounAhead() {
    let k = 1;
    while (this.is('ADJ', undefined, k) || this.is('SUPER', undefined, k) || this.is('ORD', undefined, k) || this.is('EDGE', undefined, k) || this.is('CMPADJ', undefined, k) || this.is('VAR', undefined, k)) k++;
    return this.is('NOUN', undefined, k);
  }
  canStartNP(off = 0) {
    return ['DET', 'QUANT', 'ADJ', 'NOUN', 'PRON', 'NAME', 'BOT', 'SUPER', 'OTHER', 'NUM', 'EDGE', 'CMPADJ', 'VAR'].some((t) => this.is(t, undefined, off));
  }
  np(opts = {}) {
    const first = this.np1(opts);
    if (!first) return null;
    const list = [first];
    // coordination: "the ball and the battery" (but not "... and turn left")
    while (this.is('SEP', 'and') && this.canStartNP(1)) {
      const tok = this.t[this.p + 1];
      const verbish = tok.cands[0].tag === 'VERB' || tok.cands.some((c) => c.tag === 'DIR');
      const ambiguous = tok.cands.some((c) => c.tag === 'VERB') && tok.cands[0].tag !== 'VERB' && this.canStartNP(2) && !this.is('PRON', 'one', 2);
      if (verbish || ambiguous) break;
      const save = this.p;
      this.p++;
      const next = this.np1(opts);
      // "you hold a ball and the door is open": that is the start of the next condition, not a second thing
      if (!next || (!opts.subject && (this.is('AUX', 'is') || this.is('SEE') || (next.bot && !this.end && this.t[this.p].text === 'has')))) { this.p = save; break; }
      list.push(next);
    }
    if (list.length === 1) return first;
    this.need('sequencer', 'a list joined by “and”');
    return { and: list, text: list.map((n) => n.text).join(' and ') };
  }
  np1(opts) {
    const start = this.p, prev = this.t[this.p - 1], word = this.t[this.p] && this.t[this.p].text;
    if (prev && prev.cands.some((c) => c.tag === 'PREP') && (this.is('PLAYER') || (this.is('DET') && this.is('PLAYER', undefined, 1)))) this.fail('The player is at the controls, not on the map. Did you mean the robot passing this on? Then say “you”.');
    if (prev && prev.cands.some((c) => c.tag === 'PREP') && (word === 'me' || word === 'you') && (this.p + 1 >= this.t.length || this.is('SEP', undefined, 1))) this.fail(word === 'you' ? '“You” is me here, and I\'m already where I am! Did you mean “me”?' : 'I can\'t go to “me”: you are at the controls, not on the map. Name a thing or a robot.');
    const np = { adjs: [], type: null, start };
    const done = () => { np.text = this.textOf(start, this.p); return np; };
    if (this.is('BOT')) { np.bot = this.eat('BOT').sem; return done(); }
    if (this.is('NAME')) { np.name = this.eat('NAME').sem; this.need('memory', `the name “${np.name}”`); return done(); }
    if (this.is('PRON') && !this.is('DET') && !this.is('NUM')) {
      const pr = this.cand('PRON').sem;
      if (pr === 'you') return null;
      this.eat('PRON'); np.pron = pr;
      this.need('coref', `the pronoun “${this.t[start].text}”`);
      return done();
    }
    if (this.is('PRON', 'it') && this.is('DET') && !['ADJ', 'NOUN', 'SUPER', 'NUM', 'OTHER'].some((t) => this.is(t, undefined, 1))) {
      this.eat('PRON', 'it'); np.pron = 'it';
      this.need('coref', `the pronoun “${this.t[start].text}”`);
      return done();
    }
    let got = false;
    for (;;) {
      if (this.is('QUANT')) { np.quant = this.eat('QUANT').sem; this.eat('OF'); if (np.quant !== 'any') this.need('quant', `the quantifier “${this.t[this.p - 1].text}”`); }
      else if (this.is('DET')) { const d = this.eat('DET').sem; np.det = (d === 'a' || d === 'an') ? 'a' : 'the'; }
      else if (this.is('NUM') && !this.is('UNIT', undefined, 1) && !this.is('TIMES', undefined, 1) && !(this.is('PRON', 'one') && !this.nounAhead())) { np.num = this.eat('NUM').sem; got = true; if (np.num > 1) this.need('quant', `the number “${this.t[this.p - 1].text}”`); }
      else if (this.is('OTHER')) { this.eat('OTHER'); np.other = true; got = true; this.need('coref', '“other” (other than what we just talked about)'); }
      else break;
    }
    for (;;) {
      if (this.is('NEG') && this.is('ADJ', undefined, 1)) { this.p++; np.adjs.push({ ...this.eat('ADJ').sem, neg: true }); this.need('logic', 'negation (“not”)'); got = true; }
      else if (this.is('ORD') && np.ord == null && ['ADJ', 'NOUN', 'SUPER', 'CMPADJ'].some((t) => this.is(t, undefined, 1)) || (this.is('ORD') && np.ord == null && this.is('PRON', 'one', 1))) { np.ord = this.eat('ORD').sem; got = true; this.need('rank', `the ordinal “${this.t[this.p - 1].text}”`); }
      else if (this.is('EDGE')) { np.ord = 1; np.from = this.eat('EDGE').sem; got = true; this.need('rank', `“${this.t[this.p - 1].text}” (ranking positions)`); }
      else if (this.is('CMPADJ') && !this.is('THAN', undefined, 1)) { np.super = this.eat('CMPADJ').sem; got = true; this.need('rank', `the comparison “${this.t[this.p - 1].text}”`); }
      else if (this.is('SUPER') && !['nearest', 'farthest'].includes(this.cand('SUPER').sem)) { np.super = this.eat('SUPER').sem; got = true; this.need('rank', `“${this.t[this.p - 1].text}” (comparing things)`); }
      else if (this.is('SUPER')) { np.super = this.eat('SUPER').sem; got = true; this.need('spatial', `“${this.t[this.p - 1].text}” (comparing distances)`); }
      else if (this.is('ADJ')) { np.adjs.push(this.eat('ADJ').sem); got = true; }
      else if (this.is('VAR') && !this.is('AUX', 'is', 1)) { const v = this.eat('VAR').sem; np.adjs.push({ k: 'var', v }); got = true; this.need('memory', `the word “${v}” (it holds a colour)`); }
      else break;
    }
    if (this.is('NOUN')) {
      const n = this.eat('NOUN');
      np.type = n.sem; np.plural = n.pl; got = true;
      if (n.all) { np.quant = 'all'; }
    } else if (this.is('PRON', 'one') && (got || np.det || np.quant)) {
      const tok = this.t[this.p];
      this.eat('PRON', 'one');
      np.type = 'one'; np.plural = tok.text === 'ones'; got = true;
      this.need('coref', '“one” (standing in for a noun)');
    } else if (got || np.quant) {
      np.type = 'one'; np.plural = np.quant === 'all' || np.quant === 'both' || (np.num > 1);
    } else { this.p = start; return null; }
    if (np.plural && np.num == null && np.quant == null && np.det !== 'the') np.quant = 'all';
    // post-modifiers
    for (;;) {
      const word = this.end ? '' : this.t[this.p].text;
      // "the second ball from the left"
      if (np.ord != null && !np.from && word === 'from' && (this.is('DIR', undefined, 1) || (this.is('DET', undefined, 1) && this.is('DIR', undefined, 2)))) {
        this.p++; this.eat('DET');
        const d = this.eat('DIR').sem;
        if (!['left', 'right', 'north', 'south', 'east', 'west'].includes(d)) this.fail('I can count from the left, the right, the top or the bottom.');
        np.from = d === 'east' ? 'right' : d === 'west' ? 'left' : d;
      // "the crate closest to the lamp"
      } else if (this.is('SUPER') && !np.super && (this.is('PREP', 'to', 1) || (this.t[this.p + 1] && this.t[this.p + 1].text === 'from')) && this.canStartNP(2)) {
        np.super = this.eat('SUPER').sem; this.p++;
        np.superRef = this.np1({ noRel: true });
        this.need('spatial', 'comparing distances to something');
      } else if (!opts.noRel && !np.rel && this.is('PREP') && REL_PREPS.has(this.cand('PREP').sem) && this.canStartNP(1)) {
        const save = this.p;
        const prep = this.eat('PREP').sem;
        const inner = this.np1(opts);
        if (!inner) { this.p = save; break; }
        np.rel = { prep, np: inner }; this.rels++; np.relAt = save;
        this.need('spatial', `the relation “${prep.replace('_', ' ')}”`);
      } else if (this.is('REL') && this.is('AUX', 'is', 1)) {
        this.p += 2;
        const pr = this.pred();
        if (pr.adj) np.adjs.push({ ...pr.adj, neg: pr.neg });
        else if (!pr.neg) np.rel = pr.rel;
      } else if (this.is('PREP', 'except') && this.canStartNP(1)) {
        this.eat('PREP');
        np.except = this.np1({ noRel: true });
        this.need('quant', '“except” (set subtraction)');
      } else break;
    }
    return done();
  }
}

// teaching patterns ("tidy means ...", "when I say tidy, ...") are detected on the raw text
const DEFINE = [
  /^\s*(?:when|if|whenever) i say ["“']?([a-z]+)["”']?\s*[,:]?\s*(?:then\s+)?(?:you\s+)?(?:should\s+)?(.+)$/i,
  /^\s*["“']?([a-z]+)["”']?\s+means\s+(?:to\s+)?(.+)$/i,
  /^\s*(?:learn|define|teach)\s*:?\s*(?:that\s+)?["“']?([a-z]+)["”']?\s*(?:means|is|as|=|:)\s*(?:to\s+)?(.+)$/i,
  /^\s*to\s+["“']?([a-z]+)["”']?\s*(?:means|is|,|:)\s*(?:to\s+)?(.+)$/i,
];

export function parse(text, env = {}, depth = 0) {
  const needs = new Map();
  const taken = varNames(cutQuotes(text, env).text).find((n) => LEX.has(n));
  if (taken) { const tk = tokenize(text, env); return { ok: false, tokens: tk.tokens, notes: tk.notes, needs, error: `“${taken}” already means something to me — pick a brand-new word, like “coco is its color”.` }; }
  for (const re of DEFINE) {
    const m = text.match(re);
    if (m && depth === 0 && !(env.bots || []).includes(m[1].toLowerCase())) {
      const name = m[1].toLowerCase(), body = m[2].trim().replace(/[.!]+$/, '');
      needs.set('memory', 'teaching a new word');
      const sub = parse(body, env, 1);
      const tk = tokenize(text, env);
      if (!sub.ok) return { ok: false, tokens: tk.tokens, notes: tk.notes, needs, error: `I'd love to learn “${name}”, but I can't understand its meaning: ${sub.error}` };
      return { ok: true, tokens: tk.tokens, notes: [`Teaching pattern matched: new word “${name}”`], needs, actions: [{ act: 'define', name, body, known: LEX.has(name) }] };
    }
  }
  const { tokens, notes, fixes } = tokenize(text, env);
  const setFuzzy = () => { const f = tokens.find((t) => t.fixedFrom); if (f) needs.set('fuzzy', typeof f.fixedFrom === 'string' ? `the misspelling “${f.fixedFrom}” (I'd guess “${f.text}”)` : 'a misspelled word'); };
  const parser = new Parser(tokens, env, notes, needs, depth);
  try {
    const actions = parser.program();
    if (parser.rels <= 0 && (needs.get('spatial') || '').startsWith('the relation')) needs.delete('spatial');
    setFuzzy();
    if (!actions.length) return { ok: false, tokens, notes, needs, error: 'I heard nothing I could act on.' };
    return { ok: true, tokens, notes, needs, actions };
  } catch (e) {
    if (!(e instanceof ParseError)) throw e;
    setFuzzy();
    const unk = tokens.find((t) => t.tag === 'UNK');
    let error = e.message;
    if (unk && !error.includes(`“${unk.text}”`)) error += ` (I don't know the word “${unk.text}”.)`;
    return { ok: false, tokens, notes, needs, error, at: e.at };
  }
}

// parse a bare noun phrase (used to answer "Which one?")
export function parseFragment(text, env = {}) {
  const { tokens } = tokenize(text, env);
  const needs = new Map();
  const parser = new Parser(tokens, env, [], needs);
  while (parser.eat('FILLER'));
  const np = parser.np();
  while (parser.eat('FILLER') || parser.eat('SEP'));
  return np && parser.end ? { np, tokens } : null;
}

// readable outline of an action tree for the "brain view"
export function describeNP(np) {
  if (!np) return '∅';
  if (np.and) return np.and.map(describeNP).join(' + ');
  if (np.pron) return `⟨${np.pron}⟩`;
  if (np.name) return `⟨name:${np.name}⟩`;
  if (np.bot) return `⟨robot:${np.bot}⟩`;
  const bits = [];
  if (np.quant) bits.push(np.quant.toUpperCase()); else if (np.num != null) bits.push(`×${np.num}`); else bits.push(np.det === 'a' ? 'ANY-ONE' : np.plural ? 'ALL' : 'THE');
  if (np.other) bits.push('other');
  if (np.ord != null) bits.push((np.ord === -1 ? 'last' : np.ord === 0 ? 'middle' : '#' + np.ord) + (np.super ? '' : ' from ' + (np.from || 'left')));
  if (np.super) bits.push(np.super + (np.superRef ? ' to ' + describeNP(np.superRef) : ''));
  for (const a of np.adjs) bits.push(a.k === 'var' ? `color=⟨${a.v}⟩` : `${a.neg ? '¬' : ''}${a.k}=${a.v}`);
  bits.push(np.type === 'one' ? '⟨same kind⟩' : np.type === 'any' ? 'thing' : np.type);
  let s = bits.join(' ');
  if (np.rel) s += ` [${np.rel.prep.replace('_', ' ')} → ${describeNP(np.rel.np)}]`;
  if (np.except) s += ` MINUS (${describeNP(np.except)})`;
  return s;
}
export function outline(actions, ind = 0) {
  const pad = '  '.repeat(ind);
  const lines = [];
  for (const a of actions) {
    switch (a.act) {
      case 'if': lines.push(`${pad}IF ${a.cond.neg || a.cond.unless ? 'NOT ' : ''}(${a.cond.text})`, ...outline(a.then, ind + 1)); if (a.else) lines.push(`${pad}ELSE`, ...outline(a.else, ind + 1)); break;
      case 'access': lines.push(`${pad}ACCESS  ${{ only: 'obey only', never: 'never obey', allow: 'obey' }[a.mode]} → ${a.who.join(', ')}`); break;
      case 'tell': lines.push(`${pad}RADIO → ${a.bot}: “${a.text}”`); break;
      case 'priority': lines.push(`${pad}IMPORTANCE  ${[a.ref, a.than].map((r) => (!r ? 'all others' : r.last ? 'last rule' : r.n ? `rule ${r.n}` : `rule about ${r.text}`)).join(a.how === 'more' ? '  >  ' : '  <  ')}`); break;
      case 'rule': lines.push(a.once ? `${pad}WHEN (${a.cond.text})  ← waits, fires once` : `${pad}WHENEVER (${a.cond.text})  ← standing rule${a.top ? ', most important' : ''}`, ...outline(a.body, ind + 1)); break;
      case 'until': lines.push(`${pad}LOOP UNTIL ${a.cond.neg || a.cond.unless ? 'NOT ' : ''}(${a.cond.text})`, ...outline(a.body, ind + 1)); break;
      case 'forbid': lines.push(`${pad}NEVER  ← standing prohibition`, ...outline([a.inner], ind + 1)); break;
      case 'repeat': lines.push(`${pad}REPEAT ×${a.n}`, ...outline(a.body, ind + 1)); break;
      case 'foreach': lines.push(`${pad}FOR EACH ${describeNP(a.np)}  ← “it” is the current one`, ...outline(a.body, ind + 1)); break;
      case 'macro': lines.push(`${pad}MACRO “${a.name}”`, ...outline(a.body, ind + 1)); break;
      case 'negated': lines.push(`${pad}NOT`, ...outline([a.inner], ind + 1)); break;
      case 'move': lines.push(`${pad}MOVE ${a.dir} ×${a.n}`); break;
      case 'turn': lines.push(`${pad}TURN ${a.dir}${a.n > 1 ? ' ×' + a.n : ''}`); break;
      case 'put': lines.push(`${pad}PUT  object: ${describeNP(a.np)}`, `${pad}     destination: ${a.dest.prep.replace('_', ' ')} → ${describeNP(a.dest.np)}`); break;
      case 'paint': lines.push(`${pad}PAINT ${describeNP(a.np)} → ${a.colorVar ? '⟨' + a.colorVar + '⟩' : a.color}`); break;
      case 'bind': lines.push(`${pad}REMEMBER “${a.name}” := colour of ${describeNP(a.np)}`); break;
      case 'switch': lines.push(`${pad}${a.door ? (a.on ? 'OPEN' : 'CLOSE') : 'SWITCH ' + (a.on ? 'ON' : 'OFF')} ${describeNP(a.np)}`); break;
      case 'query': lines.push(`${pad}QUESTION:${a.q}${a.np ? ' ' + describeNP(a.np) : ''}${a.cond ? ' (' + a.cond.text + ')' : ''}`); break;
      case 'say': lines.push(`${pad}SAY “${a.text}”`); break;
      case 'define': lines.push(`${pad}LEARN “${a.name}” := “${a.body}”`); break;
      case 'name': lines.push(`${pad}NAME ${describeNP(a.np)} := “${a.name}”`); break;
      case 'social': lines.push(`${pad}SMALL-TALK:${a.kind}`); break;
      default: lines.push(`${pad}${a.act.toUpperCase()}${a.np ? ' ' + describeNP(a.np) : ''}${a.prep && a.prep !== 'to' ? ' (' + a.prep.replace('_', ' ') + ')' : ''}`);
    }
  }
  return lines;
}
