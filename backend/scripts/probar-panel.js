// Arranca el panel de administracion (frontend/admin.html + admin.js) en jsdom, con una sesion de admin y una
// API simuladas, y comprueba que NO hay errores de JavaScript, que el panel se muestra con el aviso hacia F.O.B. PR
// y que el enlace de F.O.B. lleva el permiso de la sesion. Desde 2026-11-23 los contenidos y los productos se gestionan
// desde F.O.B. PR; aqui solo queda la entrada segura. Existe porque un error al iniciar deja el panel vacio y ninguna
// otra prueba lo detecta.
// Uso (desde backend/): node scripts/probar-panel.js        Sale con codigo 1 si algo falla.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const F = path.join(__dirname, '..', '..', 'frontend');
const html = fs.readFileSync(path.join(F, 'admin.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');

function arrancar(rol) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://sabiasquepr.com/admin.html', pretendToBeVisual: true });
  const w = dom.window;
  const errores = [];
  w.addEventListener('error', (e) => errores.push('error: ' + e.message));
  w.addEventListener('unhandledrejection', (e) => errores.push('rechazo: ' + ((e.reason && e.reason.stack) || e.reason)));
  w.console.error = (...a) => errores.push('console.error: ' + a.join(' '));
  w.alert = (m) => errores.push('alert: ' + m);
  w.SITE_CONFIG = { apiUrl: 'http://api.test', supabaseUrl: 'https://x.supabase.co', supabaseKey: 'k' };
  w.supabase = {
    auth: { getSession: async () => ({ data: { session: { access_token: 'tok123', user: { id: 'u1' } } } }), onAuthStateChange: () => {} },
  };
  w.fetch = async (url) => {
    const json = (o) => ({ ok: true, status: 200, json: async () => o });
    if (String(url).endsWith('/api/me')) return json({ ok: true, user: { id: 'u1', rol } });
    return json({ ok: true });
  };
  try { w.eval(fs.readFileSync(path.join(F, 'admin.js'), 'utf8')); } catch (e) { errores.push(`carga admin.js: ${e.message}`); }
  return { w, errores };
}

const admin = arrancar('admin');
const moderador = arrancar('moderador');

setTimeout(() => {
  const d = admin.w.document;
  const m = moderador.w.document;
  const enlace = d.getElementById('abrir-fob');
  const comprobaciones = [
    ['el panel se muestra para el administrador', d.getElementById('admin-panel').style.display === 'block' && d.getElementById('admin-gate').style.display === 'none'],
    ['el aviso dice que contenidos y productos viven en F.O.B. PR', (d.getElementById('admin-aviso-fob') || { textContent: '' }).textContent.includes('F.O.B. PR')],
    ['el enlace de F.O.B. lleva el permiso de la sesión (parte # de la dirección)', !!enlace && enlace.href.includes('#t=tok123')],
    ['ya no hay formularios ni listas de contenidos o productos', !d.getElementById('admin-contenidos-list') && !d.getElementById('admin-productos-list') && !d.querySelector('[data-tab]')],
    ['un moderador no ve el panel y se le explica que la moderación está en F.O.B.', m.getElementById('admin-panel').style.display === 'none' && m.getElementById('admin-gate').textContent.includes('F.O.B.')],
  ];
  const fallos = comprobaciones.filter(([, ok]) => !ok).map(([n]) => `FALLA: ${n}`);
  const todo = fallos.concat(admin.errores, moderador.errores);
  console.log(todo.length ? todo.join('\n') : 'OK: el panel arranca sin errores');
  process.exit(todo.length ? 1 : 0);
}, 1200);
