// node tools/build-crazygames.mjs  ->  dist/crazygames/ (upload folder) and dist/robotmatch-crazygames.zip
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const out = 'dist/crazygames';
rmSync('dist', { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['style.css', 'js', 'vendor']) cpSync(f, `${out}/${f}`, { recursive: true });
const html = readFileSync('index.html', 'utf8');
const tag = '<script type="module" src="js/main.js"></script>';
if (!html.includes(tag)) throw new Error('index.html: module script tag not found');
writeFileSync(`${out}/index.html`, html.replace(tag, `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n${tag}`));
execFileSync('python3', ['-c', "import shutil; shutil.make_archive('dist/robotmatch-crazygames', 'zip', 'dist/crazygames')"]);
console.log('built', out, 'and dist/robotmatch-crazygames.zip');
