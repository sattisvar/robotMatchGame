// Hint chips. From mission 5 on, the suggestion sentences are cut into phrases the
// player has to put together; clues (longer pieces) and full solutions cost electrons.

const JOIN = /^(and|then|otherwise|else|and then)$/i;
// a sentence → phrases: "tell Screw to | put the ball | in the bin | and | …"
export function phrases(sentence) {
  const out = [];
  // addressing a robot, condition openers up to the comma, joiners, then prepositional phrases
  let rest = sentence.trim();
  const take = (re) => { const m = rest.match(re); if (!m) return false; out.push(m[1].trim()); rest = rest.slice(m[0].length).trim(); return true; };
  while (rest) {
    if (take(/^((?:tell|ask) \w+ (?:to|that|not to)\b|(?:tell|ask) \w+:|(?:tell|ask) \w+(?= (?:what|where|how|if|whether)\b)|\w+,(?= ))/i)) continue;
    if (take(/^((?:whenever|when|if|unless|until|while|as soon as) [^,]+,)/i)) continue;
    if (take(/^(and then|and|then|otherwise|else)\b,?/i)) continue;
    // one clause: up to the next joiner / comma / full stop
    const m = rest.match(/^(.*?)(?=,| and then | and | then | otherwise |\. |$)/i);
    let clause = m[1].trim();
    rest = rest.slice(m[0].length).replace(/^[,.]\s*/, '').trim();
    if (!clause) continue;
    // cut before a prepositional phrase or a trailing condition
    const cut = clause.search(/ (?:(?:in|on|to|into|onto|next to|near|through|except|from|until|when|if|unless|while) (?:the|a|an|all|every|you|your|it)\b)/i);
    if (cut > 0 && clause.split(' ').length > 3) { out.push(clause.slice(0, cut).trim()); out.push(clause.slice(cut).trim()); } else out.push(clause);
  }
  return out;
}
// small deterministic shuffle so the order doesn't spell out the answer
function shuffle(list, seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function fragments(sentences, seed = 'x') {
  const seen = new Set(), out = [];
  for (const s of sentences) for (const p of phrases(s)) { const k = p.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(p); } }
  // joiners last, they are glue rather than content
  return [...shuffle(out.filter((p) => !JOIN.test(p)), seed), ...out.filter((p) => JOIN.test(p))];
}
// a solution → its clauses (the paid "clue": fragments already glued together, not yet in order)
export function clauses(solution, seed = 'x') {
  const out = [];
  for (const s of solution) {
    // cut after a leading condition ("whenever …,") and before then / otherwise / "and tell …"
    const parts = s.replace(/^((?:(?:tell|ask) \w+:? )?(?:whenever|when|if|unless|until|while) [^,]+,) /i, '$1\u0000').replace(/,? (?=(?:and then|then|otherwise|and tell) )/gi, '\u0000').split('\u0000');
    for (const c of parts) if (c.trim() && !out.includes(c.trim())) out.push(c.trim());
  }
  return out.length > 1 ? shuffle(out, seed) : out;
}
