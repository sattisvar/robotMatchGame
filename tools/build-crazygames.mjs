// node tools/build-crazygames.mjs  ->  dist/crazygames/ and dist/robotmatch-crazygames.zip
//
// CrazyGames does not accept archives: unzip, then drag ALL the files into the upload zone.
// The build is flat (no sub-folders) so that selecting every file is enough.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const out = 'dist/crazygames';
rmSync('dist', { recursive: true, force: true });
mkdirSync(out, { recursive: true });

cpSync('style.css', `${out}/style.css`);
cpSync('vendor/three.module.min.js', `${out}/three.module.min.js`);
for (const f of readdirSync('js')) {
  if (f === 'editor.js') continue; // the level editor is only on the public site
  // the only import that leaves js/ is the vendored three.js
  writeFileSync(`${out}/${f}`, readFileSync(`js/${f}`, 'utf8').replaceAll('../vendor/three.module.min.js', './three.module.min.js'));
}
const html = readFileSync('index.html', 'utf8');
const tag = '<script type="module" src="js/main.js"></script>';
if (!html.includes(tag)) throw new Error('index.html: module script tag not found');
if (!html.includes('<html lang="en">')) throw new Error('index.html: html tag not found');
writeFileSync(`${out}/index.html`, html.replace('<html lang="en">', '<html lang="en" data-portal>').replace(tag, '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n<script type="module" src="main.js"></script>'));

execFileSync('python3', ['-c', "import shutil; shutil.make_archive('dist/robotmatch-crazygames', 'zip', 'dist/crazygames')"]);
console.log('built', out, '->', readdirSync(out).join(', '));
