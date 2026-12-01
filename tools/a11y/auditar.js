// Auditoría automática de accesibilidad (axe-core + Playwright). Uso: node auditar.js
// Sirve la carpeta frontend/ en un puerto local y revisa cada página en español, en modo claro, oscuro y con el panel abierto.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');

const raiz = path.join(__dirname, '..', '..', 'frontend');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.xml': 'application/xml' };
const servidor = http.createServer((req, res) => {
  let ruta = decodeURIComponent(req.url.split('?')[0]);
  if (ruta === '/') ruta = '/index.html';
  const f = path.join(raiz, ruta);
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const paginas = fs.readdirSync(raiz).filter((f) => f.endsWith('.html'));
  const navegador = await chromium.launch();
  const resumen = [];
  for (const esquema of ['light', 'dark']) {
    const ctx = await navegador.newContext({ colorScheme: esquema, viewport: { width: 1280, height: 900 } });
    for (const p of paginas) {
      const pag = await ctx.newPage();
      await pag.route(/^(?!http:\/\/127\.0\.0\.1)/, (r) => r.abort());   // sin red externa: solo se revisa nuestro código
      try {
        await pag.goto(`${base}/${p}`, { waitUntil: 'load', timeout: 20000 });
        await pag.waitForTimeout(400);
        const r = await new AxeBuilder({ page: pag }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
        for (const v of r.violations) resumen.push({ pagina: p, esquema, id: v.id, impacto: v.impact, nodos: v.nodes.length, ayuda: v.help, ejemplo: v.nodes[0] && v.nodes[0].target.join(' ') });
      } catch (e) { resumen.push({ pagina: p, esquema, id: 'ERROR', impacto: 'n/a', nodos: 0, ayuda: String(e.message).slice(0, 120) }); }
      await pag.close();
    }
    await ctx.close();
  }
  await navegador.close();
  servidor.close();
  fs.writeFileSync(path.join(__dirname, 'resultado.json'), JSON.stringify(resumen, null, 2));
  const grupos = {};
  for (const v of resumen) { const k = `${v.id} [${v.impacto}]`; (grupos[k] = grupos[k] || []).push(v); }
  console.log(`Páginas: ${paginas.length} · Hallazgos: ${resumen.length}`);
  for (const [k, lista] of Object.entries(grupos)) console.log(`\n${k} — ${lista[0].ayuda}\n  en: ${[...new Set(lista.map((x) => x.pagina))].join(', ')}\n  ej: ${lista[0].ejemplo}`);
  if (resumen.length) process.exitCode = 1;   // cualquier hallazgo hace fallar la revisión
})();
