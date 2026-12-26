// The story: it is the night before the Robot Fair, and Doc — a brilliant, frantic
// inventor — is still building the robot. She bolts on one part at a time and needs
// the player to test it. Every mission text is Doc talking. "Bolt" stands for the
// player's robot and is replaced by the name the player chose.

export const CHAPTERS = {
  bench: 'Chapter 1 · The workbench',
  power: 'Chapter 2 · The power cut',
  helpers: 'Chapter 3 · The helpers wake up',
  trouble: 'Chapter 4 · Things go wrong',
  store: 'Chapter 5 · The storeroom',
  shelf: 'Chapter 6 · The repair shelf',
  inspection: 'Chapter 7 · Final inspection',
  fair: 'The Robot Fair',
  encore: 'Bonus · The closing show',
  tour: 'Bonus · The world tour',
};

// mission id → [chapter, what Doc says]
export const STORY = {
  steps: ['bench', 'There you are! The Robot Fair opens tomorrow morning and Bolt is still a box on the floor. I’ve just finished the Wheels — bolt them on and drive Bolt onto the green pad, so I know they turn the right way.'],
  eyes: ['bench', 'Counting floor tiles all night? We don’t have the time. Here’s a Camera Eye: now Bolt can recognise things, and you can simply name where to go. Send it to the blue pad while I look for my screwdriver.'],
  hand: ['bench', 'A robot that only looks is a tourist. I’ve built a Gripper Arm — and notice, one verb can now carry two things: what to move, and where to. That flat battery on the floor is in my way. Into the bin with it!'],
  speak: ['bench', 'The judges love a robot that talks back. With this Speaker, Bolt can answer questions about what it sees. Ask it two different kinds of question — I need to hear that the voice works.'],
  chain: ['bench', 'The pad is behind my safety door, and the door only opens when the button is pressed. I’m not typing two orders for one errand: the Sequencer Chip splits a sentence into steps — “and”, “then”, “after” — so one instruction holds a whole plan.'],
  it: ['bench', 'I refuse to say “the red ball” four times in a row — I have a fair to get to! The Coreference Chip follows what “it”, “there” and “the other one” point to. Prove it: red ball in the bin, battery on the yellow pad. And try a vague order like “pick up the ball” — a well-built robot asks back.'],
  where: ['bench', 'Oh dear. Three identical crates, and only one holds the fair badges — the one standing next to the lamp. Colour won’t help you. The Spatial Reasoner understands “next to”, “nearest”, “left of”. Bring that crate to the green pad.'],
  all: ['bench', 'One ball at a time? We’d still be here at sunrise. The Quantifier Unit understands whole groups: “all”, “every”, “both”, “two”, “except”. Clear every red ball into the bin — but leave the blue ones, those are for the juggling demo.'],
  if: ['bench', 'That lamp is my fault — a loose wire. It flickers to a random state the moment Bolt starts working. Lamp ON means Bolt must end on the red pad; lamp OFF, the blue one. With the Logic Core, one instruction can cover both cases.'],
  learn: ['bench', 'Bolt’s vocabulary is whatever I soldered in… unless it can learn. With the Memory Bank you can teach it a brand-new word and then use it. Teach Bolt a word of your own, and use it to get every ball into the bin.'],
  paint: ['bench', 'Fair rules: every exhibit crate must be blue. Mine are not. Here’s a Paint Sprayer — and since it is very late and my typing is terrible, a Fuzzy Matcher that repairs typos. Paint every crate blue. Spelling optional!'],
  charge: ['power', 'Oh no — I’ve tripped the fuse, the whole lab is dark! Bolt is on its own battery now: 100 kWh at most, and every action costs some (a step 1, lifting 3–8, painting 15…). Only 7 kWh are left and the green pad is far. At zero Bolt shuts down — find the battery and charge first. The Energy Gauge lets Bolt talk about its own energy.'],
  haul: ['power', 'Still no power, and I’ve spilled the demo balls behind the shelves. Six balls, 60 kWh in the tank, two batteries: one charge will not be enough. Give Bolt a standing rule with “whenever …” — it is checked at every step, so Bolt looks after itself. Charge too late and it never reaches a battery; too early and both are wasted.'],
  radio: ['helpers', 'We’ll never finish alone, so I’ve switched on last year’s robot. Meet Screw: small, its own parts, its own language brain — and it is standing in the room with the door button. Install the Radio and pass an order on. Everything up to the full stop is the message, so keep Bolt’s own orders in a separate sentence.'],
  team: ['helpers', 'Two helpers now, built from whatever was in the drawer: Screw got an Arm but no Sprayer, Nail got a Sprayer but no Arm. Bolt can’t get into their room. Give each one the job it can actually do — ask the wrong one and it will tell you which part it is missing.'],
  plates: ['helpers', 'I designed this door myself, and I regret it: no button — it stays open only while BOTH pressure plates are held down. Anything heavy will do… a crate, or a robot. Screw understands one simple order at a time; it has no Sequencer and no Coreference chip.'],
  relay: ['helpers', 'My radios are cheap: they reach 5 tiles, no more. Nail is right next to the button but far out of range — and Screw stands in between, with a Radio of its own. Remember: a message can contain another message.'],
  teach: ['helpers', 'Screw has a Memory chip too, so Screw can learn words — but only Screw will know them. Its room is a mess and the judges will look in there. Teach Screw a new word over the radio, then make Screw use it to tidy up.'],
  flicker: ['trouble', 'The wiring is giving up on me. This lamp cuts out every few steps, and in the dark Bolt can’t see what to grab. Careful: “if” is a one-time check — Bolt tests it now and forgets it. “Whenever” is a standing rule, re-checked before every action. Try both and watch the difference.'],
  sort: ['trouble', 'I wrapped the spare balls for transport and forgot to label them! Bolt only sees a ball’s colour once it is in the gripper, so “put the red balls in the red bin” can’t work — nobody knows yet which ones are red. Give Bolt rules about what it is holding, then let it pick everything up.'],
  alarm: ['trouble', 'Don’t wake the neighbours! The red tiles are alarm plates, and Bolt always takes the shortest way — straight across them. “Don’t …” only cancels one order. “Never …” is a prohibition Bolt keeps for good: it plans every route around it.'],
  doorman: ['trouble', 'Now the door spring has gone soft: it swings shut a few steps after it opens, and the button is on Screw’s side. Screw has a Logic Core too — so instead of asking again and again, give Screw a standing rule over the radio and get on with the job.'],
  glass: ['store', 'We’re short of parts, so into the storeroom — and in here Bolt’s camera works like a real eye: walls and closed doors hide what is behind them, and Bolt only knows what it has seen. The dark tiles are places it hasn’t looked at yet. A window blocks the way, but not the view.'],
  peek: ['store', 'Somewhere behind that door is the last demo ball, and it belongs in the bin. But Bolt can’t act on a thing it has never seen. Open up and look… or leave an order for the moment Bolt first sees it: “when you see …”.'],
  eyes2: ['store', 'A tricky one. Bolt must stand on the pad with the same colour as the ball — but the ball is in Screw’s room, behind a solid wall with no window. Bolt can’t see it. Screw can. So… ask!'],
  zig: ['shelf', 'I’m desperate enough to open the repair shelf. Every robot on it understands you perfectly, then does something slightly wrong — always in the same way. Zig has no camera, so steer it by hand onto the yellow plate that holds the door open. Watch what Zig really does, find its fault, and use it.'],
  blip: ['shelf', 'Blip is willing and able — arm, camera, even a Coreference Chip — but long orders never seem to arrive whole. I never found out why. Only the red ball belongs in the bin. Read what Blip says it heard.'],
  grump: ['shelf', 'Grump can reach the button that opens the door. Grump also has opinions — it never forgave me for the shelf. Ask nicely, ask firmly… and when that fails, think about what Grump does with an order.'],
  echo: ['shelf', 'Echo is by the button, and a button is a toggle: press once, the door opens; press again, it closes. Echo is very thorough. Very. There is more than one way to ask for an open door.'],
  rank: ['inspection', 'The judges arrive at dawn and I’ve had one last idea: the Comparator! Their first test — five identical balls, two of them faulty: the second and the third from the left. Bolt can now count in order: “the second ball”, “the last ball”, “the third from the right”, “the middle one”. Careful, it counts again every time: once the second ball is gone, the third has become the new second. Bin the faulty two, leave the rest.'],
  heavy: ['inspection', 'Second test: three crates that look exactly alike, one much heavier. I never built Bolt a scale, so it can’t tell you a weight — but it can compare two things. Ask “is the first crate heavier than the last crate?”, or let Bolt do all the comparing: “the heaviest crate”. Heaviest crate on the green pad — the judges change the weights every time.'],
  vote: ['inspection', 'Third test, the judges’ favourite: red balls and blue balls, a different number every time. More red ones — Bolt must end on the red pad. More blue — the blue pad. Bolt can count (“how many red balls are there?”), and with the Comparator it can compare two counts in a single condition.'],
  each: ['inspection', 'The last test, and the sun is coming up! Three crates, three pads, three colours — each crate onto the pad of its own colour. “For each crate, …” runs an order once per crate, and “it” is the crate of the moment. To carry its colour over to the pad, invent a word: “coco is its color” makes coco hold that colour, and “the coco pad” is the pad of that colour. Any new word will do.'],
  sandbox: ['fair', 'We made it! Bolt is finished and the fair is open. No more tests — show the visitors what it can do. Mind the wall: Bolt only knows what its camera has seen, so open the door and look before you ask about the other room.'],
  parade: ['encore', 'The crowd wants an encore! Three robots, three dressing rooms, three balls — and I want them all in the bin, with the helpers marching out together. A green plate opens only Bolt’s door. The blue plate on the stage opens every door, but only while someone stands on it — and from down there Bolt’s radio no longer reaches the rooms. So teach everyone their rule first.'],
  lift: ['encore', 'Packing up after the fair — and my lucky ball is still on the mezzanine! The lift has no buttons inside, a design I now regret: the red button down here sends it up, the blue one up there sends it down, and neither can be reached from the lift. One robot cannot do this. I am not sure two can. And remember: Bolt takes orders from you alone — never from another robot.'],
  airlock: ['encore', 'Clean-room rules: three balls to bring across my airlock, where only one door is ever open. Nail sits in the booth with the button. The trick is telling Nail when to stop listening! Put the message in quotes — tell Nail "press the button" — and whatever follows is for Bolt again. Can you say the whole job in one breath?'],
  obey: ['encore', 'Remember Zig? I mended the wiring, but not the manners! Zig has found a radio and shouts orders at everybody — and my robots are far too polite to refuse. Screw is out of your reach, so everything goes through Nail. Decide who obeys whom: “never obey …” or “obey only …”. And think about who Nail listens to!'],
  lookout: ['tour', 'A world tour — they loved us at the fair! First stop, a tower with a lift, and the ball for tonight’s show is at the top. The only button is in Screw’s machine room, behind a solid wall: Screw never sees who is on the lift. Nail sees it all through the window. My radios reach just 4 tiles, so once Bolt is on the lift, nobody hears it. Robots can watch each other now — agree on something before you go!'],
  liar: ['tour', 'Carnival! Everybody wears a mask — including Zig, who sneaked in dressed as one of my helpers. The ball behind that door is red or blue; the button of its colour opens the door, the other one jams it for good. Nail and Screw can both see the ball, but one of them is really Zig, and Zig always says the opposite of the truth. Bolt can ask: “if Nail sees …”. What could you ask that you already know the answer to?'],
  maze: ['tour', 'Last stop: a castle with a famous maze! They want the orange ball on the yellow pad, and the lamp shining when the visitors arrive. But the wiring is even older than mine, so the lamp keeps cutting out, and it is a long way back to it. The batteries are scattered too. Bolt will need two standing rules, and they will quarrel. Decide which one wins: start a rule with “most important:”, or say “this rule is more important than the others”.'],
  vault: ['tour', 'Next stop: a bank asked me to test its vault. The rule is simple — if exactly one of the two lamps is on, press the green button; if they are both on or both off, press the yellow one. Three right presses in a row and it opens. The catch: the lamps change after every press! Bolt can now weigh several things at once, with “and”, “or” and “both”. One sentence should do it.'],
};

// what Doc says when a mission is won, by number of stars
const REACT = {
  3: ['Perfectly phrased! That’s going straight into my notebook.', 'Ha! Clean and short. The judges will love that.', 'Exactly how I’d have said it — if I had the time.', 'Marvellous. Next part is nearly soldered!'],
  2: ['It works! A little wordy, but it works.', 'Good — though I think a shorter order could do it.', 'That’ll do for tonight. We can polish it later.'],
  1: ['Phew, done. That took a lot of talking, though.', 'It got there in the end. A richer sentence would save us time.'],
};
const LOST = ['Oh no, the battery! Plan a charge before the tank is empty.', 'Flat as a pancake. Let’s try that again — with a charge on the way.'];
const pick = (list, seed) => list[[...seed].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % list.length];
export const docWin = (id, stars) => pick(REACT[stars] || REACT[1], id + stars);
export const docLost = (id) => pick(LOST, id);
