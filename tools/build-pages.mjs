// Builds the public web version into dist/pages/ with a version stamp on every
// script and stylesheet address, so browsers fetch a new release instead of
// reusing cached files. Usage: node tools/build-pages.mjs [version]
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'dist/pages');
const v = (process.argv[2] || process.env.GITHUB_SHA || String(Date.now())).slice(0, 10);

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'js'), { recursive: true });
cpSync(join(root, 'vendor'), join(out, 'vendor'), { recursive: true });
writeFileSync(join(out, '.nojekyll'), '');

const stamp = (s, re) => { let n = 0; const r = s.replace(re, (m, a, b) => { n++; return `${a}?v=${v}${b}`; }); return [r, n]; };
let total = 0;
for (const f of readdirSync(join(root, 'js'))) {
  // only the game's own modules; the vendored three.js never changes
  const [src, n] = stamp(readFileSync(join(root, 'js', f), 'utf8'), /(from '\.\/[\w-]+\.js)(')/g);
  total += n;
  writeFileSync(join(out, 'js', f), src);
}
let html = readFileSync(join(root, 'index.html'), 'utf8'), n;
[html, n] = stamp(html, /(src="js\/main\.js)(")/); if (n !== 1) throw new Error('main.js script tag not found');
[html, n] = stamp(html, /(href="style\.css)(")/); if (n !== 1) throw new Error('stylesheet link not found');
writeFileSync(join(out, 'index.html'), html);
let ed = readFileSync(join(root, 'editor.html'), 'utf8');
[ed, n] = stamp(ed, /(src="js\/editor\.js)(")/); if (n !== 1) throw new Error('editor.js script tag not found');
[ed, n] = stamp(ed, /(href="(?:style|editor)\.css)(")/g); if (n !== 2) throw new Error('editor stylesheet links not found');
writeFileSync(join(out, 'editor.html'), ed);
writeFileSync(join(out, 'editor.css'), readFileSync(join(root, 'editor.css')));
writeFileSync(join(out, 'style.css'), readFileSync(join(root, 'style.css')));
if (total < 5) throw new Error('expected module imports to stamp, found ' + total);
console.log(`built dist/pages (version ${v}, ${total} imports stamped)`);
