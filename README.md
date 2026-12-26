# RobotMatch — words → actions

A browser puzzle game: build a robot (Bolt) part by part and command it in plain English.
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
- `js/story.js` — the story: Doc, the inventor, introduces every mission the night before the Robot Fair (`js/doc-image.js` is her portrait; the full cut-out is `promo/doc-cutout.png`)
- `js/levels.js` — the 33 missions + sandbox + seven bonus missions in two rounds (helpers moving at the same time; a mezzanine with a lift; an airlock that needs quoted radio messages; a saboteur to lock out with “never obey” and “obey only”; a lookout who watches another robot; a witness who always lies; a vault that needs “and” / “or”) (two with an energy budget, five with helper robots reached by radio, four about rules: if · when · whenever · until · never, three with limited sight and windows, four with broken helper robots, four about ordinals, comparisons and “for each”)
- Rules (“whenever …”, “when …”) are checked at every step. The player ranks them: “most important: whenever …”, “the energy rule is more important than the lamp rule”; “what are your rules?” lists them. A more important rule interrupts a less important one
- `editor.html` + `js/editor.js` — the level editor: paint a room, set goals, test, share by link or file
- `js/custom.js` — the level format: checks anything loaded, turns it into a mission, share codes, “my levels” (kept in the browser). Not part of the CrazyGames build
- `js/render.js` — three.js view · `js/main.js` — UI
- `vendor/` — three.js r170 (MIT)

## CrazyGames build

```bash
node tools/build-crazygames.mjs
```

Writes `dist/crazygames/` and `dist/robotmatch-crazygames.zip`. CrazyGames does not accept archives:
unzip it and drag **all nine files** into the upload zone (the build is flat, with no sub-folders). The build only adds the
CrazyGames SDK v3 script tag; `js/platform.js` then reports loading/gameplay events, saves progress
through the portal, and requests a mid-game ad between missions (from mission 3 on).
On any other host the wrapper is a no-op.

### Releases

`.github/workflows/build.yml` runs the tests on every push and pull request. When a GitHub
release is published it also builds `robotmatch-crazygames.zip` and attaches it to that release,
so the package can be downloaded from the release page.

## Public site (GitHub Pages)

Every push to `main` runs `tools/build-pages.mjs` in CI and deploys `dist/pages/` to GitHub Pages.
The build adds a version stamp (`?v=<commit>`) to the script and stylesheet addresses, so returning
players get the new release instead of files cached by their browser.
One-time repository setting: **Settings → Pages → Source: GitHub Actions**.

## Hints and electrons

From mission 5 on, the suggestion chips are phrases cut from the suggestion sentences (`js/hints.js`),
to be put together by the player; tapping one adds it to the input. Stuck players can spend
**electrons**: a clue (the pieces of a working answer) or the full solution (each mission's `sol`
in `js/levels.js`, which the tests play to make sure it wins). Electrons are earned by clearing a
mission, and again by clearing it with a structurally different solution (up to three per mission).
On CrazyGames a rewarded ad also gives electrons.

The electron count sits in the top-right corner of the 3D view; the 💡 button next to it opens the
clue/solution menu. The third star of a mission needs the part that mission introduces to be used
(`must` on a level overrides which parts count).
