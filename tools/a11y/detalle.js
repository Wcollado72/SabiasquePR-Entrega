// Muestra los elementos exactos de una regla en una página: node detalle.js index.html label-content-name-mismatch
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright'); const { AxeBuilder } = require('@axe-core/playwright');
const raiz = path.join(__dirname, '..', '..', 'frontend');
const srv = http.createServer((q, s) => { let r = decodeURIComponent(q.url.split('?')[0]); if (r === '/') r = '/index.html'; const f = path.join(raiz, r);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  const t = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }[path.extname(f)] || 'application/octet-stream';
  s.writeHead(200, { 'Content-Type': t }); fs.createReadStream(f).pipe(s); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(); const cx = await b.newContext(); const p = await cx.newPage();
  await p.route(/^(?!http:\/\/127\.0\.0\.1)/, (r) => r.abort());
  await p.goto(`http://127.0.0.1:${srv.address().port}/${process.argv[2]}`); await p.waitForTimeout(400);
  const r = await new AxeBuilder({ page: p }).analyze();
  for (const v of r.violations.filter((x) => !process.argv[3] || x.id === process.argv[3])) for (const n of v.nodes) console.log(v.id, '|', n.target.join(' '), '|', JSON.stringify(n.any.concat(n.all).map((c) => c.data)));
  await b.close(); srv.close();
})();
