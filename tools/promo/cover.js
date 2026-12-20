const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = '/home/user/robotMatchGame', promo = __dirname, out = '/home/user/robotMatchGame/promo/';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = u.startsWith('/promo/') ? path.join(promo, u.slice(7)) : path.join(root, u); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); }).listen(8171);
(async () => {
  const b = await chromium.launch();
  for (const [k, w, h] of [['land', 1920, 1080], ['port', 800, 1200], ['sq', 800, 800]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log('PAGEERR', e.message));
    await p.goto(`http://localhost:8171/promo/cover.html?k=${k}`);
    await p.waitForFunction(() => window.__ready, null, { timeout: 30000 });
    await p.screenshot({ path: `${out}cover-${k}-${w}x${h}.png` });
    await p.close();
  }
  await b.close(); srv.close(); console.log('done');
})();
