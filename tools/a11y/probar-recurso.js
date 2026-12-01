// Prueba la página de recurso con contenidos de mentira (video con transcripción, audio con subtítulos, video sin transcripción) y pasa axe.
// Uso: node probar-recurso.js
const http = require('http'); const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright'); const { AxeBuilder } = require('@axe-core/playwright');
const raiz = path.join(__dirname, '..', '..', 'frontend');
const srv = http.createServer((q, s) => { let r = decodeURIComponent(q.url.split('?')[0]); const f = path.join(raiz, r === '/' ? 'index.html' : r);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  const t = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' }[path.extname(f)] || 'application/octet-stream';
  s.writeHead(200, { 'Content-Type': t }); fs.createReadStream(f).pipe(s); });
const base = { seccion: 'revolucion-humana', categoria: 'ciencia', titulo: 'Prueba de accesibilidad', subtitulo_resumen: 'Resumen de prueba largo', cuerpo: 'Texto del cuerpo.', autor: 'Prueba', fecha_publicacion: '2026-11-22', duracion_min: 3, url_portada: 'images/Coqui-sm.webp', portada_alt: 'Un coquí', idioma_original: 'es', fuentes: [], ia_herramientas: [], divulgacion_ia: 'no' };
const casos = {
  video: { ...base, id: 'v', tipo_formato: 'video', url_media: 'https://www.youtube.com/embed/abc123', transcripcion: 'Primer párrafo <b>no es HTML</b>.\n\nSegundo párrafo.' },
  audio: { ...base, id: 'a', tipo_formato: 'audio', url_media: 'https://example.com/a.mp3', subtitulos_url: 'https://example.com/a.vtt', transcripcion: 'Texto del audio.' },
  sinTranscripcion: { ...base, id: 's', tipo_formato: 'video', url_media: 'https://www.youtube.com/embed/zzz999' }
};
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(); let fallos = 0;
  for (const [nombre, item] of Object.entries(casos)) {
    const p = await (await b.newContext()).newPage();
    await p.route(/^(?!http:\/\/127\.0\.0\.1)/, (r) => { const u = r.request().url(); if (/\/api\/contenidos\//.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, contenido: item }) }); return r.abort(); });
    await p.goto(`http://127.0.0.1:${srv.address().port}/recurso.html?id=${item.id}`); await p.waitForTimeout(800);
    const info = await p.evaluate(() => ({
      detalles: !!document.querySelector('details.transcripcion'), aviso: !!document.querySelector('.transcripcion-aviso'),
      htmlInyectado: !!document.querySelector('.transcripcion-texto b'), pista: !!document.querySelector('audio track[kind="captions"]'),
      iframe: (document.querySelector('iframe') || {}).src || ''
    }));
    const ax = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    console.log(nombre, JSON.stringify(info), 'axe:', ax.violations.map((v) => v.id).join(',') || 'sin hallazgos');
    fallos += ax.violations.length; await p.close();
  }
  await b.close(); srv.close(); process.exitCode = fallos ? 1 : 0;
})();
