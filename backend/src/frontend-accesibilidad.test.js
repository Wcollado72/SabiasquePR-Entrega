// Accesibilidad (2026-11-22): panel de preferencias, Declaración de accesibilidad y ayudas del sistema.
const fs = require('fs');
const path = require('path');

const frontend = path.join(__dirname, '..', '..', 'frontend');
const leer = (f) => fs.readFileSync(path.join(frontend, f), 'utf8');
const paginas = fs.readdirSync(frontend).filter((f) => f.endsWith('.html'));

describe('Panel de accesibilidad', () => {
  test('todas las páginas cargan accesibilidad.js (antes de pintar, sin parpadeo)', () => {
    for (const p of paginas) expect(leer(p)).toMatch(/<script src="accesibilidad\.js"><\/script>/);
  });

  test('el script ofrece las opciones prometidas y recuerda la preferencia en el aparato', () => {
    const js = leer('accesibilidad.js');
    for (const clave of ['fuente', 'espaciado', 'subrayar', 'sinmov', 'cursor', 'lectura', 'regla', 'contraste']) expect(js).toContain(clave);
    expect(js).toContain("'sqpr-a11y'");
    expect(js).toContain('speechSynthesis');          // lectura en voz alta con la voz del navegador
    expect(js).toContain("role', 'dialog'");          // panel con rol y nombre
    expect(js).toContain('aria-live');                // anuncia los cambios a lectores de pantalla
    expect(js).toContain("ev.key === 'Escape'");      // se cierra con Esc
    expect(js).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);   // no envía nada a ningún servidor
    expect(js).toContain('id="a11y-sw-');           // los interruptores no repiten el id de la regla de lectura (#a11y-regla)
  });

  test('el panel está en español e inglés', () => {
    const js = leer('accesibilidad.js');
    expect(js).toMatch(/es: \{[\s\S]*boton: 'Accesibilidad'/);
    expect(js).toMatch(/en: \{[\s\S]*boton: 'Accessibility'/);
  });

  test('los estilos cubren los modos, el alto contraste y las preferencias del sistema', () => {
    const css = leer('styles.css');
    for (const x of ['html.a11y-fuente', 'html.a11y-espaciado', 'html.a11y-subrayar', 'html.a11y-sinmov', 'html.a11y-cursor', 'html.a11y-lectura',
      'data-a11y-contraste="oscuro"', 'data-a11y-contraste="claro"', 'prefers-contrast:more', 'forced-colors:active', '#a11y-regla']) expect(css).toContain(x);
    expect(css).toMatch(/pointer:coarse\)\{button,\.btn/);   // botones táctiles de 44 px
  });

  test('el espaciado cumple WCAG 1.4.12 (interlineado 1.5+, letras 0.12em, palabras 0.16em)', () => {
    const css = leer('styles.css');
    expect(css).toMatch(/a11y-espaciado[^}]*line-height:1\.8/);
    expect(css).toMatch(/letter-spacing:\.12em/);
    expect(css).toMatch(/word-spacing:\.16em/);
  });
});

describe('Declaración de accesibilidad', () => {
  const html = leer('accesibilidad.html');
  test('existe, dice el estándar y no promete lo que no puede cumplir', () => {
    expect(html).toMatch(/WCAG\) 2\.2, nivel AA/);
    expect(html).toMatch(/todavía no podemos afirmar/);
    expect(html).not.toMatch(/100 ?%|totalmente accesible|cumple con todo/i);
  });
  test('da un canal para reportar problemas y un plazo de respuesta', () => {
    expect(html).toContain('mailto:contacto@sabiasquepr.com');
    expect(html).toMatch(/5 días laborables/);
  });
  test('está enlazada desde el pie de todas las páginas y en el mapa del sitio', () => {
    for (const p of paginas.filter((f) => !['404.html', 'admin.html'].includes(f))) expect(leer(p)).toContain('href="accesibilidad.html"');
    expect(leer('sitemap.xml')).toContain('accesibilidad.html');
  });
  test('tiene su traducción al inglés', () => {
    const en = JSON.parse(leer('i18n/en.json'));
    expect(en['Declaración de accesibilidad']).toBe('Accessibility statement');
    expect(en['2. Estándar que seguimos']).toBeTruthy();
  });
  test('el service worker la guarda para uso sin conexión', () => {
    const sw = leer('sw.js');
    expect(sw).toContain('/accesibilidad.html');
    expect(sw).toContain('/accesibilidad.js');
  });
});

describe('Campos de formulario con nombre accesible', () => {
  test('el panel de administración ya no tiene formularios de contenidos ni productos: avisa que viven en F.O.B. y su aviso tiene encabezado propio', () => {
    const admin = leer('admin.html');
    expect(admin).not.toContain('id="admin-contenidos-search"');
    expect(admin).not.toContain('id="admin-productos-search"');
    expect(admin).toMatch(/<section[^>]*id="admin-aviso-fob"[^>]*aria-labelledby="admin-aviso-titulo"/);
    expect(admin).toContain('id="admin-aviso-titulo"');
    expect(admin).toContain('id="abrir-fob"');
  });
});

describe('Mejoras tras la auditoría automática (axe)', () => {
  test('el nombre accesible de los botones incluye su texto visible (WCAG 2.5.3, control por voz)', () => {
    const idx = leer('index.html');
    expect(idx).toContain('aria-label="Sabías que PR BETA — Inicio"');
    expect(idx).toContain('aria-label="ES / EN: cambiar idioma"');
    expect(idx).toMatch(/id="cart-btn" aria-label="Ver carrito, 0 artículos"/);
  });
  test('el título y el héroe son regiones con nombre y los encabezados no se saltan niveles', () => {
    expect(leer('contacto.html')).toMatch(/<section class="hero[^"]*" aria-labelledby="titulo-pagina">/);
    expect(leer('terminos.html')).toMatch(/<h2>1\. /);
    expect(leer('revolucion-humana.html')).toContain('aria-label="Secciones de Revolución Humana"');
  });
  test('la fuente Atkinson Hyperlegible se aloja en el propio sitio', () => {
    expect(fs.existsSync(path.join(frontend, 'fonts', 'atkinson-hyperlegible-latin-400-normal.woff2'))).toBe(true);
    expect(leer('styles.css')).toContain('font-family:"Atkinson Hyperlegible"');
  });
});

describe('Fase B: transcripciones y subtítulos de videos y audios', () => {
  test('el servidor guarda transcripcion y subtitulos_url, los crea solos al arrancar y los oculta si el contenido es premium bloqueado', () => {
    const ruta = fs.readFileSync(path.join(__dirname, 'routes', 'contenidos.js'), 'utf8');
    expect(ruta).toContain('transcripcion=$37, subtitulos_url=$38');
    expect(ruta).toContain('transcripcion: null, subtitulos_url: null, bloqueado: true');
    const mig = fs.readFileSync(path.join(__dirname, 'migraciones-auto.js'), 'utf8');
    expect(mig).toContain('ADD COLUMN IF NOT EXISTS transcripcion text');
    expect(mig).toContain('ADD COLUMN IF NOT EXISTS subtitulos_url text');
  });
  test('el validador acepta transcripciones y solo subtítulos .vtt por https o ruta del sitio', () => {
    const { validateContenido } = require('./validators/contenido');
    expect(validateContenido({ transcripcion: 'Hola', subtitulosUrl: 'https://x.com/a.vtt' }, { partial: true })).toEqual([]);
    expect(validateContenido({ subtitulosUrl: '/subs/a.vtt' }, { partial: true })).toEqual([]);
    expect(validateContenido({ subtitulosUrl: 'javascript:alert(1).vtt' }, { partial: true }).length).toBe(1);
    expect(validateContenido({ subtitulosUrl: 'https://x.com/a.txt' }, { partial: true }).length).toBe(1);
    expect(validateContenido({ transcripcion: 'x'.repeat(100001) }, { partial: true }).length).toBe(1);
  });
  test('la página del recurso muestra la transcripción, pista de subtítulos, subtítulos de YouTube y un aviso honesto si falta', () => {
    const js = leer('recurso.js');
    expect(js).toContain('class="transcripcion"');
    expect(js).toContain('<track kind="captions"');
    expect(js).toContain('cc_load_policy=1');
    expect(js).toContain('transcripcion-aviso');
    expect(js).toContain('S.escapeHtml(p.trim())');   // la transcripción nunca entra como HTML
  });
  test('las transcripciones y subtítulos se editan desde F.O.B. por la puerta de gestión (el servidor los acepta en /contenidos)', () => {
    const puerta = fs.readFileSync(path.join(__dirname, 'routes', 'fobGestion.js'), 'utf8');
    expect(puerta).toContain("router.use('/contenidos', contenidosRoutes)");
    expect(puerta).toContain('x-fob-aprobacion');
    expect(leer('admin.html')).not.toContain('id="ac-transcripcion"');
  });
});
