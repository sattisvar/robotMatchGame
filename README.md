# Bolt — words → actions

A browser puzzle game: build a robot part by part and command it in plain English.
Every part is a real language-understanding ability (object recognition, clause splitting,
pronoun resolution, spatial relations, quantifiers, conditions, learning new words, typo repair).
There is **no LLM and no ML model** — the whole pipeline is hand-written rules in `js/nlp.js`,
and the in-game "Brain view" shows each stage (tokens → word classes → structure → references).

## Run

It is a static site with no build step and no external requests:

```bash
python3 -m http.server 8000
```

then open http://localhost:8000. (ES modules need http://, not file://.)

## Test

```bash
node test/test.mjs
```

Solves every mission through the language engine and checks ~25 extra sentences.

## Layout

- `js/nlp.js` — tokenizer, lemmatizer, edit-distance spell-fix, tagger, recursive-descent parser
- `js/sim.js` — grid world, path-finding, reference resolution, action interpreter, answers
- `js/levels.js` — the 11 missions + sandbox
- `js/render.js` — three.js view · `js/main.js` — UI
- `vendor/` — three.js r170 (MIT)
