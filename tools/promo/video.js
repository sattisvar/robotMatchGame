const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const root = '/home/user/robotMatchGame', out = '/home/user/robotMatchGame/promo/', tmp = __dirname + '/rec';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); }).listen(8181);
(async () => {
  const b = await chromium.launch();
  for (const [name, w, h, W, H] of [['landscape', 1280, 720, 1920, 1080], ['portrait', 540, 960, 1080, 1920]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, recordVideo: { dir: tmp, size: { width: w, height: h } } });
    await ctx.addInitScript(() => { try { localStorage.setItem('bolt-save', JSON.stringify({ stars: {}, done: 13, named: true, name: '' })); } catch {} });
    const t0 = Date.now();
    const p = await ctx.newPage();
    await p.goto('http://localhost:8181/');
    await p.waitForFunction(() => window.__bolt && window.__bolt.world);
    await p.evaluate(() => window.__bolt.load(13));
    await p.waitForTimeout(1200);
    const start = (Date.now() - t0) / 1000;
    const say = async (t) => { await p.click('#input'); await p.type('#input', t, { delay: 45 }); await p.waitForTimeout(250); await p.press('#input', 'Enter'); await p.waitForFunction(() => !window.__bolt.busy, null, { timeout: 60000 }); };
    await say('put all the red balls in the bin');
    await p.waitForTimeout(500);
    await say('turn on the lamp then paint the crate next to it green');
    await p.waitForTimeout(1200);
    const dur = (Date.now() - t0) / 1000 - start;
    const vid = await p.video().path();
    await ctx.close();
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(start), '-t', String(Math.min(dur, 30)), '-i', vid, '-vf', `scale=${W}:${H}:flags=lanczos,fps=30`, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', `${out}preview-${name}-${W}x${H}.mp4`]);
    console.log(name, 'duration', dur.toFixed(1), 's');
  }
  await b.close(); srv.close();
})();
