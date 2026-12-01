#!/usr/bin/env node
// ============================================================
// build.js — Sabías que PR · Generador de sitio estático v2
// ============================================================
// Uso: node build.js
// Genera todos los HTML, sitemap.xml y robots.txt desde aquí.
// ¡Solo edita este archivo — NUNCA los HTML directamente!
// ============================================================

const fs = require('fs');

// ── CONFIGURACIÓN GLOBAL ────────────────────────────────────
const SITE = {
  url:             'https://sabiasquepr.com',    // ← Actualizar con URL real
  name:            'Sabías que PR',
  email:           'contacto@sabiasquepr.com',
  phone:           '(787) 435-8872',
  location:        'PO Box 3, Fajardo, PR 00738-0003',
  // Variación aceptada por USPS para envíos de mensajería (no entregan en PO Box): 113 Calle Garrido Morales W, Unit 3, Fajardo, PR 00738
  locationCalle:   '113 Calle Garrido Morales W, Unit 3, Fajardo, PR 00738',
  ogImage:         'https://sabiasquepr.com/images/portada-social.webp',

  // ── Backend API (foro) ───────────────────────────────────
  // URL del servidor Express. En local: http://localhost:3000
  // En Netlify: definir la variable de entorno API_URL con la URL de Render.
  apiUrl:          process.env.API_URL || 'http://localhost:3000',

  // ── Formspree (contacto) ─────────────────────────────────
  // 1. Crear cuenta en https://formspree.io → New Form
  // 2. Pegar el ID aquí y ejecutar: node build.js
  formspreeId:     'xwleylbw',

  // ── Google Analytics 4 ──────────────────────────────────
  // 1. Ir a https://analytics.google.com → crear propiedad
  // 2. Copiar el Measurement ID (G-XXXXXXXXXX) y pegarlo aquí
  ga4Id:           'G-5YQT158RHH',

  // ── Supabase (autenticación) ─────────────────────────────
  // 1. Crear proyecto en https://supabase.com
  // 2. Settings → API → copiar Project URL y anon public key
  supabaseUrl:     'https://ldhlayiblphzyvakliaz.supabase.co',
  supabaseKey:     'sb_publishable_W2y2ewCNYGJDlfSKd8dSaw_KRNZNYlz',

  // Newsletter: Beehiiv (reemplazo de Mailchimp, 2026-09-27). La llave de
  // API y el Publication ID viven en el backend (BEEHIIV_API_KEY,
  // BEEHIIV_PUBLICATION_ID en .env / Render) -- nunca aqui, el frontend
  // solo le manda el correo a /api/newsletter/subscribe.

  // ── Cloudflare Turnstile (anti-bot en el debate) ─────────
  // Site Key: publica, segura de tener en el codigo. La Secret Key
  // NUNCA va aqui -- vive solo como variable de entorno TURNSTILE_SECRET_KEY
  // en Render (backend), y el backend la usa para verificar el token.
  turnstileSiteKey: '0x4AAAAAAFD1ChRrVsC9PVWd',
  // "Entrar con Google": el proveedor esta DESACTIVADO en Supabase (Authentication
  // -> Sign In / Providers -> Google), asi que el boton daba error al pulsarlo
  // (AUDITORIA-SEGURIDAD.md, debilidad #10). Poner en true SOLO despues de
  // activar Google en Supabase con credenciales reales de Google Cloud.
  googleLogin: true,

  // ── Apoyo voluntario (2026-10) ───────────────────────────
  // Enlace de pago de Stripe (Payment Link, monto libre) para el apoyo UNICO. Vive en la variable de entorno
  // APOYO_UNICO_URL (Netlify), igual patron que API_URL. Vacio = el boton "Apoyar una vez" no se muestra.
  // Ojo: el enlace de PRUEBA (el que tiene "test" en la direccion) NO debe quedar en produccion; en modo real se crea otro.
  apoyoUnicoUrl: process.env.APOYO_UNICO_URL || '',

  // ── YouTube Data API (panel admin — elegir video del canal) ──
  // Llave PÚBLICA restringida por dominio (HTTP referrer) en Google
  // Cloud Console — es seguro exponerla en el navegador solo si está
  // restringida así. Se lee de la variable de entorno YOUTUBE_API_KEY
  // en el momento del build (Netlify), igual patrón que API_URL.
  youtubeApiKey:   process.env.YOUTUBE_API_KEY || '',

  // ── Stripe (tienda) ──────────────────────────────────────
  // 1. En Stripe dashboard: Products → Payment Links
  // 2. Crear un link por producto y pegarlo en _content/productos.json
};

// ── CONTENIDO DESDE CMS JSON ────────────────────────────────
// Fecha que muestran Terminos y Privacidad. NO usar new Date(): cada deploy re-fecharia
// textos legales que no cambiaron. Actualizar a mano SOLO cuando cambie el texto legal.
const ACCESIBILIDAD_ACTUALIZADO = '22 de noviembre de 2026';
const LEGAL_ACTUALIZADO = '14 de noviembre de 2026'; // Apoyo voluntario (Terminos secc. 5 y Privacidad): verificar que coincida con el dia de publicacion


// Versión de assets: hash del CSS, para evitar CSS viejo en caché
const ASSET_VERSION = require('crypto').createHash('md5').update(fs.readFileSync('styles.css')).digest('hex').slice(0,8);

// Versión del diccionario de inglés (i18n/en.json): cambia solo cuando cambia
// el archivo, así el navegador/service worker no se quedan con uno viejo.
const I18N_VERSION = fs.existsSync('i18n/en.json')
  ? require('crypto').createHash('md5').update(fs.readFileSync('i18n/en.json')).digest('hex').slice(0, 8)
  : '0';

// ── HELPERS DE RENDERIZADO ──────────────────────────────────

// noticias/tienda ahora se cargan en el navegador vía la API REST
// (noticias.js / productos.js) en vez de pre-renderizarse aquí.
// El RSS ya no se genera aquí: es dinámico (backend GET /rss.xml, servido por Netlify en /rss.xml; ver netlify.toml).

// Ordena un mapa {valor: etiqueta} por la ETIQUETA mostrada (no por la
// clave interna), sensible al idioma. Se ordena aquí, en Node, al generar
// el sitio (todas estas listas son HTML estático) — cuando el sitio sea
// multilingüe, este mismo helper se llama una vez por idioma con el mapa
// de etiquetas de ese idioma, sin rediseño.
function sortLabelEntries(map, locale = 'es') {
  return Object.entries(map).sort((a, b) => a[1].localeCompare(b[1], locale));
}
function optionsHtml(map, { includeEmpty } = {}) {
  const empty = includeEmpty ? `<option value="">${includeEmpty}</option>\n` : '';
  return empty + sortLabelEntries(map).map(([v, l]) => `<option value="${v}">${l}</option>`).join('\n');
}

// ── COMPONENTES COMPARTIDOS ─────────────────────────────────

// Taxonomía compartida por Noticias, Contenidos, Revolución Humana y
// Educación. Deben coincidir con los CHECK de backend/sql/schema.sql y
// con editorial.js (CATEGORIAS / FORMATO_LABEL / etc.).
// Categorias de Noticias (las unicas que se ofrecen como boton de filtro --
// ver CATEGORIA_FILTER_BUTTONS mas abajo, que usa esta lista explicita, no
// el mapa CATEGORIAS completo, para que las categorias de Educacion no se
// cuelen como filtro de Noticias).
const CATEGORIAS_NOTICIAS_FILTRO = {
  internacionales: 'Internacionales', crimen: 'Crimen', salud: 'Salud',
  deportes: 'Deportes', finanzas: 'Finanzas', tecnologia: 'Tecnología', descubrimientos: 'Descubrimientos',
  politica: 'Política', clima: 'Clima y Medio Ambiente', cultura: 'Cultura', ciencia: 'Ciencia', servicios_publicos: 'Servicios públicos',
};
// Mapa completo de etiquetas (Noticias + Educacion) -- lo usan el badge de
// las tarjetas y el <select> de categoria del panel de admin.
const CATEGORIAS = {
  ...CATEGORIAS_NOTICIAS_FILTRO,
  'leyes-educativas': 'Leyes educativas', 'estudiantes-sobresalientes': 'Estudiantes sobresalientes',
  'sistemas-mundiales': 'Sistemas educativos mundiales', 'programas-educativos': 'Programas educativos destacados',
};
const TIPOS_FORMATO = {
  video: 'Video', audio: 'Audio', foto: 'Foto', ensayo: 'Ensayo', noticia: 'Noticia', lectura_corta: 'Lectura corta',
};
const SUBFORMATOS = {
  podcast: 'Podcast', entrevista: 'Entrevista', galeria: 'Galería', opinion: 'Opinión',
  reportaje: 'Reportaje', cronica: 'Crónica', guia: 'Guía', infografia: 'Infografía',
  tutorial: 'Tutorial', documental: 'Documental', columna: 'Columna',
    explicador: 'Explicador', chequeo: 'Chequeo', datos_interactivos: 'Datos interactivos', boletin: 'Boletín', serie: 'Serie', linea_de_tiempo: 'Línea de tiempo', resena: 'Reseña',
};
const DIVULGACION_IA = {
  no: 'No se usó IA', parcial: 'Asistencia parcial de IA', generado: 'Generado principalmente con IA',
};
const CITA_ESTILOS = {
  apa: 'APA', mla: 'MLA', chicago: 'Chicago', turabian: 'Turabian', ama: 'AMA',
  vancouver: 'Vancouver', abnt: 'ABNT', icontec: 'ICONTEC', ieee: 'IEEE', bluebook: 'Bluebook',
};
// Sub-secciones de Revolución Humana. "Lógica Humana", "Nuevos Humanos",
// "Corrupción Humana" e "Ilógica Humana" tienen pestaña pública; "Revolución
// Mundial" ya se admite en el modelo/admin para no migrar de nuevo cuando
// se active. "Nuevos Humanos" se llamó "Nueva Humanidad" hasta el
// 2026-09-25 -- el nombre se liberó al renombrar la página
// nuevos-humanos.html a revolucion-humana.html (habla más directo/personal,
// mejor conexión emocional que el nombre genérico). "Ilógica Humana" se
// agregó 2026-09-27: foro público de debate, mismo patrón que Corrupción
// Humana (18+), emparejadas como "lo peor" de la humanidad, frente a
// Nuevos Humanos + Lógica Humana como "lo mejor".
const SUBSECCIONES = {
  'nuevos-humanos': 'Nuevos Humanos', 'revolucion-mundial': 'Revolución Mundial',
  'logica-humana': 'Lógica Humana', 'corrupcion-humana': 'Corrupción Humana',
  'ilogica-humana': 'Ilógica Humana',
};
// Lista de "Sub-sección" del formulario de Contenidos por Sección (claves en clasificacion.js,
// etiquetas aquí). Se entrega al navegador como data-opciones del <select>.
const clasificacion = require('./clasificacion.js');
const OPCIONES_CLASIFICACION = Object.fromEntries(
  ['noticias', 'educacion', 'revolucion-humana', 'verificador'].map((sec) => {
    const etiquetas = sec === 'revolucion-humana' ? SUBSECCIONES : CATEGORIAS;
    return [sec, clasificacion.clavesDe(sec).map((k) => [k, etiquetas[k]])];
  })
);


// Region dentro de cualquier sub-seccion de Revolucion Humana (Corrupcion
// Humana, Ilogica Humana, Logica Humana, Nuevos Humanos) -- mismo campo que
// filtra el collage publico (ver rh-enfoque-filter). El eje "institucional/
// individual" que este campo tuvo solo para Corrupcion Humana se elimino
// 2026-09-27: las 4 secciones usan el mismo modelo de 2 niveles, Seccion ->
// Region (confirmado sin contenido existente con esos valores).
const ENFOQUES = {
  'puerto-rico': 'Puerto Rico',
  'estados-unidos': 'Estados Unidos',
  hispanoamerica: 'Hispanoamérica',
  internacionales: 'Internacionales',
};

// Botones de filtro por categoría de Noticias. Sin "Todas" (2026-10-03): son interruptores -- pulsar activa,
// pulsar otra vez desactiva, y ninguna queda activa al entrar (ver noticias.js). "General" ya no existe como
// categoría. Educación usa sus 4 categorías propias (ver EDUCACION_CATEGORIA_FILTRO).
const IMAGEN_CATEGORIA = { ciencia: 'ciencia', clima: 'clima', crimen: 'crimenes', cultura: 'cultura', deportes: 'deportes',
  descubrimientos: 'descubrimientos', finanzas: 'finanzas', politica: 'politica', salud: 'salud', tecnologia: 'tecnologia', servicios_publicos: 'servicios-publicos' };
const CATEGORIA_FILTER_BUTTONS = sortLabelEntries(CATEGORIAS_NOTICIAS_FILTRO)
  .filter(([v]) => IMAGEN_CATEGORIA[v])   // «Internacionales» ya es una región (botón con su bandera), no se repite como categoría
  .map(([v, l]) => `        <button type="button" class="foro-filter-btn cat-tile" aria-pressed="false" data-categoria="${v}" style="--cat-img:url('images/categoria-${IMAGEN_CATEGORIA[v]}.webp')"><span>${l}</span></button>`).join('\n');

// Fila de botones de filtro (misma apariencia que la de regiones de Revolucion Humana): el
// primero queda activo. `param` es el nombre del filtro y del atributo data-* de cada boton.
function filaFiltros({ id, param, etiqueta, entradas }) {
  const botones = entradas.map(([valor, texto], i) =>
    `        <button type="button" class="foro-filter-btn${i === 0 ? ' active' : ''}" aria-pressed="${i === 0}" data-${param}="${valor}">${texto}</button>`).join('\n');
  return `<nav class="foro-filters foro-filters-sub" id="${id}" data-filter-param="${param}" aria-label="${etiqueta}">\n${botones}\n      </nav>`;
}

// Noticias: botones de region con su bandera de fondo (Puerto Rico activo por defecto), a la derecha del titulo.
// Hispanoamerica no tiene una bandera unica: usa un mosaico de tres banderas; Internacionales, un globo.
const BANDERAS_SVG = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<symbol id="bd-puerto-rico" viewBox="0 0 220 84" preserveAspectRatio="none"><rect width="220" height="84" fill="#fff"/><rect width="220" height="16.8" fill="#ED0000"/><rect y="33.6" width="220" height="16.8" fill="#ED0000"/><rect y="67.2" width="220" height="16.8" fill="#ED0000"/><polygon points="0,0 96,42 0,84" fill="#0050F0"/><polygon points="32.0,25.0 35.8,36.7 48.2,36.7 38.2,44.0 42.0,55.8 32.0,48.5 22.0,55.8 25.8,44.0 15.8,36.7 28.2,36.7" fill="#fff"/></symbol>
<symbol id="bd-estados-unidos" viewBox="0 0 220 84" preserveAspectRatio="none"><rect width="220" height="84" fill="#fff"/><rect y="0.0" width="220" height="6.46" fill="#B22234"/><rect y="12.9" width="220" height="6.46" fill="#B22234"/><rect y="25.8" width="220" height="6.46" fill="#B22234"/><rect y="38.8" width="220" height="6.46" fill="#B22234"/><rect y="51.7" width="220" height="6.46" fill="#B22234"/><rect y="64.6" width="220" height="6.46" fill="#B22234"/><rect y="77.5" width="220" height="6.46" fill="#B22234"/><rect width="118" height="45.2" fill="#3C3B6E"/><polygon points="14.0,1.8 14.9,4.7 18.0,4.7 15.5,6.5 16.5,9.4 14.0,7.6 11.5,9.4 12.5,6.5 10.0,4.7 13.1,4.7" fill="#fff"/><polygon points="32.0,1.8 32.9,4.7 36.0,4.7 33.5,6.5 34.5,9.4 32.0,7.6 29.5,9.4 30.5,6.5 28.0,4.7 31.1,4.7" fill="#fff"/><polygon points="50.0,1.8 50.9,4.7 54.0,4.7 51.5,6.5 52.5,9.4 50.0,7.6 47.5,9.4 48.5,6.5 46.0,4.7 49.1,4.7" fill="#fff"/><polygon points="68.0,1.8 68.9,4.7 72.0,4.7 69.5,6.5 70.5,9.4 68.0,7.6 65.5,9.4 66.5,6.5 64.0,4.7 67.1,4.7" fill="#fff"/><polygon points="86.0,1.8 86.9,4.7 90.0,4.7 87.5,6.5 88.5,9.4 86.0,7.6 83.5,9.4 84.5,6.5 82.0,4.7 85.1,4.7" fill="#fff"/><polygon points="104.0,1.8 104.9,4.7 108.0,4.7 105.5,6.5 106.5,9.4 104.0,7.6 101.5,9.4 102.5,6.5 100.0,4.7 103.1,4.7" fill="#fff"/><polygon points="23.0,10.8 23.9,13.7 27.0,13.7 24.5,15.5 25.5,18.4 23.0,16.6 20.5,18.4 21.5,15.5 19.0,13.7 22.1,13.7" fill="#fff"/><polygon points="41.0,10.8 41.9,13.7 45.0,13.7 42.5,15.5 43.5,18.4 41.0,16.6 38.5,18.4 39.5,15.5 37.0,13.7 40.1,13.7" fill="#fff"/><polygon points="59.0,10.8 59.9,13.7 63.0,13.7 60.5,15.5 61.5,18.4 59.0,16.6 56.5,18.4 57.5,15.5 55.0,13.7 58.1,13.7" fill="#fff"/><polygon points="77.0,10.8 77.9,13.7 81.0,13.7 78.5,15.5 79.5,18.4 77.0,16.6 74.5,18.4 75.5,15.5 73.0,13.7 76.1,13.7" fill="#fff"/><polygon points="95.0,10.8 95.9,13.7 99.0,13.7 96.5,15.5 97.5,18.4 95.0,16.6 92.5,18.4 93.5,15.5 91.0,13.7 94.1,13.7" fill="#fff"/><polygon points="14.0,19.8 14.9,22.7 18.0,22.7 15.5,24.5 16.5,27.4 14.0,25.6 11.5,27.4 12.5,24.5 10.0,22.7 13.1,22.7" fill="#fff"/><polygon points="32.0,19.8 32.9,22.7 36.0,22.7 33.5,24.5 34.5,27.4 32.0,25.6 29.5,27.4 30.5,24.5 28.0,22.7 31.1,22.7" fill="#fff"/><polygon points="50.0,19.8 50.9,22.7 54.0,22.7 51.5,24.5 52.5,27.4 50.0,25.6 47.5,27.4 48.5,24.5 46.0,22.7 49.1,22.7" fill="#fff"/><polygon points="68.0,19.8 68.9,22.7 72.0,22.7 69.5,24.5 70.5,27.4 68.0,25.6 65.5,27.4 66.5,24.5 64.0,22.7 67.1,22.7" fill="#fff"/><polygon points="86.0,19.8 86.9,22.7 90.0,22.7 87.5,24.5 88.5,27.4 86.0,25.6 83.5,27.4 84.5,24.5 82.0,22.7 85.1,22.7" fill="#fff"/><polygon points="104.0,19.8 104.9,22.7 108.0,22.7 105.5,24.5 106.5,27.4 104.0,25.6 101.5,27.4 102.5,24.5 100.0,22.7 103.1,22.7" fill="#fff"/><polygon points="23.0,28.8 23.9,31.7 27.0,31.7 24.5,33.5 25.5,36.4 23.0,34.6 20.5,36.4 21.5,33.5 19.0,31.7 22.1,31.7" fill="#fff"/><polygon points="41.0,28.8 41.9,31.7 45.0,31.7 42.5,33.5 43.5,36.4 41.0,34.6 38.5,36.4 39.5,33.5 37.0,31.7 40.1,31.7" fill="#fff"/><polygon points="59.0,28.8 59.9,31.7 63.0,31.7 60.5,33.5 61.5,36.4 59.0,34.6 56.5,36.4 57.5,33.5 55.0,31.7 58.1,31.7" fill="#fff"/><polygon points="77.0,28.8 77.9,31.7 81.0,31.7 78.5,33.5 79.5,36.4 77.0,34.6 74.5,36.4 75.5,33.5 73.0,31.7 76.1,31.7" fill="#fff"/><polygon points="95.0,28.8 95.9,31.7 99.0,31.7 96.5,33.5 97.5,36.4 95.0,34.6 92.5,36.4 93.5,33.5 91.0,31.7 94.1,31.7" fill="#fff"/><polygon points="14.0,37.8 14.9,40.7 18.0,40.7 15.5,42.5 16.5,45.4 14.0,43.6 11.5,45.4 12.5,42.5 10.0,40.7 13.1,40.7" fill="#fff"/><polygon points="32.0,37.8 32.9,40.7 36.0,40.7 33.5,42.5 34.5,45.4 32.0,43.6 29.5,45.4 30.5,42.5 28.0,40.7 31.1,40.7" fill="#fff"/><polygon points="50.0,37.8 50.9,40.7 54.0,40.7 51.5,42.5 52.5,45.4 50.0,43.6 47.5,45.4 48.5,42.5 46.0,40.7 49.1,40.7" fill="#fff"/><polygon points="68.0,37.8 68.9,40.7 72.0,40.7 69.5,42.5 70.5,45.4 68.0,43.6 65.5,45.4 66.5,42.5 64.0,40.7 67.1,40.7" fill="#fff"/><polygon points="86.0,37.8 86.9,40.7 90.0,40.7 87.5,42.5 88.5,45.4 86.0,43.6 83.5,45.4 84.5,42.5 82.0,40.7 85.1,40.7" fill="#fff"/><polygon points="104.0,37.8 104.9,40.7 108.0,40.7 105.5,42.5 106.5,45.4 104.0,43.6 101.5,45.4 102.5,42.5 100.0,40.7 103.1,40.7" fill="#fff"/></symbol>
<symbol id="bd-hispanoamerica" viewBox="0 0 220 84" preserveAspectRatio="none"><rect width="24.5" height="84" fill="#006847"/><rect x="24.5" width="24.5" height="84" fill="#fff"/><rect x="49" width="24.5" height="84" fill="#CE1126"/><rect x="73.5" width="73.5" height="42" fill="#FCD116"/><rect x="73.5" y="42" width="73.5" height="21" fill="#003893"/><rect x="73.5" y="63" width="73.5" height="21" fill="#CE1126"/><rect x="147" width="73" height="42" fill="#FFDD00"/><rect x="147" y="42" width="73" height="21" fill="#034EA2"/><rect x="147" y="63" width="73" height="21" fill="#ED1C24"/></symbol>
<symbol id="bd-internacionales" viewBox="0 0 220 84" preserveAspectRatio="none"><rect width="220" height="84" fill="#009EDB"/><g fill="none" stroke="#fff" stroke-width="3"><circle cx="110" cy="42" r="30"/><ellipse cx="110" cy="42" rx="12" ry="30"/><line x1="80" y1="42" x2="140" y2="42"/><path d="M75 16 Q60 42 75 68 M145 16 Q160 42 145 68"/></g></symbol>
</defs></svg>`;
const NOTICIAS_REGION_FILTRO = `<nav class="noticias-regiones" id="noticias-enfoque-filter" data-filter-param="enfoque" aria-label="Filtrar por región">
        ${BANDERAS_SVG}
${Object.entries(ENFOQUES).map(([v, l], i) => `        <button type="button" class="foro-filter-btn region-btn${i === 0 ? ' active' : ''}" aria-pressed="${i === 0}" data-enfoque="${v}"><svg class="region-bandera" aria-hidden="true" focusable="false"><use href="#bd-${v}"/></svg><span>${l}</span></button>`).join('\n')}
      </nav>`;
// Educacion: sus 4 categorias propias (el primero activo) y, aparte, la region (2026-10-20).
const EDUCACION_CATEGORIA_FILTRO = filaFiltros({
  id: 'edu-categoria-filter', param: 'categoria', etiqueta: 'Filtrar por tema',
  entradas: ['estudiantes-sobresalientes', 'leyes-educativas', 'programas-educativos', 'sistemas-mundiales']
    .map((v) => [v, CATEGORIAS[v]]),
});

// Region de Educacion: "Todas" por defecto; independiente del tema y filtrada en el navegador (ver contenidos.js).
const EDUCACION_REGION_FILTRO = filaFiltros({
  id: 'edu-enfoque-filter', param: 'enfoque', etiqueta: 'Filtrar por región',
  entradas: [['', 'Todas'], ...Object.entries(ENFOQUES)],
}).replace('data-filter-param="enfoque"', 'data-filter-param="enfoque" data-local data-sin-reinicio');

// Educación con el estilo de Noticias (2026-11-25, William): los mismos botones de región con bandera y temas en mosaico.
// Cada tema tiene su propio mosaico (images/categoria-edu-*.webp).
const EDUCACION_REGION_NOTICIAS = NOTICIAS_REGION_FILTRO
  .replace('id="noticias-enfoque-filter"', 'id="edu-enfoque-filter"')
  .replace('data-filter-param="enfoque"', 'data-filter-param="enfoque" data-local data-sin-reinicio');
const EDUCACION_TEMAS_IMAGEN = { 'estudiantes-sobresalientes': 'edu-estudiantes', 'leyes-educativas': 'edu-leyes', 'programas-educativos': 'edu-programas', 'sistemas-mundiales': 'edu-sistemas' };
const EDUCACION_TEMAS_TILES = Object.entries(EDUCACION_TEMAS_IMAGEN).map(([v, img], i) =>
  `        <button type="button" class="foro-filter-btn cat-tile${i === 0 ? ' active' : ''}" aria-pressed="${i === 0}" data-categoria="${v}" style="--cat-img:url('images/categoria-${img}.webp')"><span>${CATEGORIAS[v]}</span></button>`).join('\n');

// Revolución Humana con el estilo de Noticias (2026-11-25, William): región con bandera y las 4 secciones en mosaico.
const RH_REGION_NOTICIAS = NOTICIAS_REGION_FILTRO
  .replace('id="noticias-enfoque-filter"', 'id="rh-enfoque-filter"')
  .replace('data-filter-param="enfoque"', 'data-filter-param="enfoque" data-local data-sin-reinicio');
const RH_SECCIONES_IMAGEN = { 'corrupcion-humana': 'rh-corrupcion', 'ilogica-humana': 'rh-ilogica', 'logica-humana': 'rh-logica', 'nuevos-humanos': 'rh-nuevos' };
const RH_SECCIONES_TILES = Object.entries(RH_SECCIONES_IMAGEN).map(([v, img]) =>
  `        <button type="button" class="foro-filter-btn cat-tile${v === 'nuevos-humanos' ? ' active' : ''}" aria-pressed="${v === 'nuevos-humanos'}" data-subseccion="${v}" style="--cat-img:url('images/categoria-${img}.webp')"><span>${SUBSECCIONES[v]}</span></button>`).join(String.fromCharCode(10));

const SOCIAL_ICONS = `
        <div class="social-links">
          <a href="https://x.com/SabiasquePR" target="_blank" rel="noopener noreferrer" aria-label="X (Twitter)">
            <img src="images/Xlogo.webp" alt="X" width="28" height="28" loading="lazy">
          </a>
          <a href="https://www.instagram.com/SabiasquePR" target="_blank" rel="noopener noreferrer" aria-label="Instagram">
            <img src="images/instagram.webp" alt="Instagram" width="28" height="28" loading="lazy">
          </a>
          <a href="https://www.youtube.com/@sabiasquePR" target="_blank" rel="noopener noreferrer" aria-label="YouTube" class="social-youtube">
            <svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="14" fill="#FF0000"/><path d="M11 9.2l8 4.8-8 4.8z" fill="#fff"/></svg>
          </a>
        </div>`;

const PASS_TOGGLE_BTN = (targetId) => `<button type="button" class="pass-toggle" data-target="${targetId}" aria-label="Mostrar contraseña" aria-pressed="false">
              <svg class="icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>
              <svg class="icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94M9.9 4.24A10.94 10.94 0 0 1 12 5c7 0 11 7 11 7a21.77 21.77 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>
            </button>`;

const LOGIN_BOX = `
      <div class="login-box" id="login-box">
        <div id="auth-logged-out">
          <label for="login-email">Usuario o correo</label>
          <input type="email" id="login-email" placeholder="tucorreo@example.com" autocomplete="email">
          <label for="login-pass">Contraseña</label>
          <div class="pass-field">
            <input type="password" id="login-pass" placeholder="••••••••" autocomplete="current-password">
            ${PASS_TOGGLE_BTN('login-pass')}
          </div>
          <div id="login-nacimiento-wrap" hidden>
            <label for="login-nacimiento">Fecha de nacimiento</label>
            <input type="date" id="login-nacimiento" autocomplete="bday">
          </div>
          <div id="auth-turnstile" class="cf-turnstile-box"></div>
          <div class="login-actions">
            <button type="button" id="btn-login">Entrar</button>
            ${SITE.googleLogin ? '<button type="button" id="btn-google" class="btn-google" title="Entrar con Google">G</button>' : ''}
          </div>
          <div class="login-links">
            <a href="#" id="link-register">Registrar</a>
            <span>|</span>
            <a href="#" id="link-forgot">¿Olvidaste tu contraseña?</a>
          </div>
          <p id="auth-status" class="auth-status" aria-live="polite"></p>
        </div>
        <div id="auth-logged-in" style="display:none;">
          <p class="user-greeting">Bienvenido/a,</p>
          <p class="user-email" id="user-email-display"></p>
          <p class="foro-badge" id="user-status-badge"></p>
          <nav class="account-menu">
            <a href="mi-cuenta.html">Mi cuenta</a>
            <a href="reset-password.html">Cambiar contraseña</a>
            <a href="admin.html" id="link-admin-shortcut" style="display:none;">Panel de administración</a>
          </nav>
          <button type="button" id="btn-logout" class="btn-logout">Cerrar sesión</button>
        </div>
      </div>`;

const FOOTER = `
    <footer class="footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <a class="brand" href="index.html">
            <img class="brand-mark" src="images/Coqui-sm.webp" alt="" width="32" height="32" loading="lazy">
            <span class="brand-name">Sabías que PR</span>
          </a>
          <p>Un proyecto para entender, cuestionar y mejorar la sociedad en la que vivimos.</p>
          <div class="footer-social">${SOCIAL_ICONS}</div>
        </div>
        <nav aria-label="Secciones">
          <h2 class="footer-h">Secciones</h2>
          <ul>
            <li><a href="noticias.html">Noticias</a></li>
            <li><a href="revolucion-humana.html">Revolución Humana</a></li>
            <li><a href="educacion.html">Educación</a></li>
            <li><a href="verificador.html">Agentes</a></li>
            <li><a href="tienda.html">Tienda</a></li>
          </ul>
        </nav>
        <nav aria-label="Proyecto">
          <h2 class="footer-h">Proyecto</h2>
          <ul>
            <li><a href="accesibilidad.html">Accesibilidad</a></li>
            <li><a href="details.html">Servicios</a></li>
            <li><a href="premium.html">Apoya el canal</a></li>
            <li><a href="como-verificamos.html">Cómo verificamos</a></li>
            <li><a href="contacto.html">Quiénes somos y manifiesto</a></li>
            <li><a href="rss.xml">RSS</a></li>
          </ul>
        </nav>
        <div>
          <h2 class="footer-h">Contacto</h2>
          <address>
            <a href="mailto:${SITE.email}">${SITE.email}</a><br>
            ${SITE.phone}<br>
            ${SITE.location}
          </address>
        </div>
      </div>
      <div class="footer-bottom">
        <p>© ${new Date().getFullYear()} Sabías que PR. Todos los derechos reservados.</p>
        <p>Concepto y contenido original: Aliado Imperfekto. Código e imágenes generadas con asistencia de Inteligencia Artificial.</p>
        <p><a href="privacidad.html">Privacidad</a> · <a href="terminos.html">Términos</a> · <a href="#arriba">↑ Volver arriba</a></p>
      </div>
    </footer>`;

const LOGIN_MODAL = `
  <div class="login-modal-overlay" id="login-modal-overlay">
    <div class="login-modal" id="login-modal" role="dialog" aria-modal="true" aria-label="Iniciar sesión">
      <button type="button" class="login-modal-close" id="login-modal-close" aria-label="Cerrar">✕</button>
      ${LOGIN_BOX}
    </div>
  </div>`;

// ── LAYOUT BASE ─────────────────────────────────────────────

function buildPage(p) {
  const heroButtons = p.heroButtons !== undefined ? p.heroButtons : '';

  // ── Schema.org JSON-LD ─────────────────────────────────────
  const jsonLd = p.jsonLd || {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    'name': p.title,
    'description': p.description,
    'url': `${SITE.url}/${p.file}`,
    'publisher': {
      '@type': 'Organization',
      'name': SITE.name,
      'url': SITE.url,
      'logo': { '@type': 'ImageObject', 'url': `${SITE.url}/images/Coqui.webp` }
    }
  };
  const jsonLdStr = JSON.stringify(jsonLd);

  const ga4Script = SITE.ga4Id === 'G-XXXXXXXXXX' ? `
  <!-- Google Analytics 4: reemplaza G-XXXXXXXXXX con tu Measurement ID real -->
  <!-- <script async src="https://www.googletagmanager.com/gtag/js?id=${SITE.ga4Id}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${SITE.ga4Id}');</script> -->` : `
  <script async src="https://www.googletagmanager.com/gtag/js?id=${SITE.ga4Id}"></script>
  <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${SITE.ga4Id}');</script>`;

  return `<!DOCTYPE html>
<html lang="es" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${p.title}</title>
  <meta name="description" content="${p.description}">${p.file === 'admin.html' ? '\n  <meta name="robots" content="noindex, nofollow">' : ''}
  <meta name="author" content="Aliado Imperfekto">
  <link rel="canonical" href="${SITE.url}/${p.file}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE.url}/${p.file}">
  <meta property="og:title" content="${p.title}">
  <meta property="og:description" content="${p.description}">
  <meta property="og:image" content="${SITE.ogImage}">
  <meta property="og:locale" content="es_PR">
  <meta property="og:site_name" content="${SITE.name}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${p.title}">
  <meta name="twitter:description" content="${p.description}">
  <meta name="twitter:image" content="${SITE.ogImage}">
  <link rel="manifest" href="manifest.json">
  <link rel="preconnect" href="https://www.googletagmanager.com">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,400&family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400&display=swap" rel="stylesheet">
  <script>try{document.documentElement.dataset.theme=localStorage.getItem('sqpr-theme')==='dark'?'dark':'light'}catch(e){}</script>
  <script src="accesibilidad.js"></script>
  <script>try{if(localStorage.getItem('sqpr-lang')==='en'&&!/(^|\\/)admin(\\.html)?$/.test(location.pathname))document.documentElement.classList.add('i18n-pending')}catch(e){}</script>
  <link rel="alternate" type="application/rss+xml" title="${SITE.name} — Noticias" href="${SITE.url}/rss.xml">
  <link rel="icon" href="favicon.ico" sizes="32x32">
  <link rel="icon" href="favicon-16.png" type="image/png" sizes="16x16">
  <link rel="icon" href="favicon-32.png" type="image/png" sizes="32x32">
  <link rel="icon" href="favicon-96.png" type="image/png" sizes="96x96">
  <link rel="apple-touch-icon" href="apple-touch-icon.png">
  <link rel="stylesheet" href="styles.css?v=${ASSET_VERSION}">
  <script type="application/ld+json">${jsonLdStr}</script>${ga4Script}
</head>
<body>
  <a href="#main-content" class="skip-nav">Saltar al contenido principal</a>

    <div id="arriba"></div>
    <header class="site-header">
      <div class="site-header-inner">
        <a class="brand" href="index.html" aria-label="Sabías que PR BETA — Inicio">
          <img class="brand-mark" src="images/Coqui-sm.webp" alt="" width="32" height="32">
          <span class="brand-name">Sabías que PR</span>
          <span class="beta-badge" title="El sitio sigue en desarrollo activo">BETA</span>
        </a>
        <nav class="nav" aria-label="Principal">
          <button class="nav-toggle" aria-expanded="false" aria-controls="nav-menu" aria-label="Abrir menú">
            <span class="hamburger-bar"></span>
            <span class="hamburger-bar"></span>
            <span class="hamburger-bar"></span>
          </button>
          <ul id="nav-menu" role="list">
            <li><a href="noticias.html">Noticias</a></li>
            <li><a href="revolucion-humana.html">Revolución Humana</a></li>
            <li><a href="educacion.html">Educación</a></li>
            <li><a href="verificador.html">Agentes</a></li>
            <li><a href="tienda.html">Tienda</a></li>
            <li><a href="contacto.html">Quiénes somos</a></li>
            <li><a href="premium.html" class="nav-premium">Apoya el canal</a></li>
          </ul>
        </nav>
        <div class="header-controls">
          <button type="button" class="lang-toggle" id="lang-toggle" aria-label="ES / EN: cambiar idioma" title="Español / English" aria-pressed="false">
            <span data-l="es" class="active">ES</span><span class="lang-sep" aria-hidden="true">/</span><span data-l="en">EN</span>
          </button>
          <button class="theme-toggle" id="theme-toggle" aria-label="Cambiar a modo oscuro">
            <span class="theme-icon" aria-hidden="true">
              <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
              <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
            </span>
            <span class="theme-label">Oscuro</span>
          </button>
          <button class="cart-btn" id="cart-btn" aria-label="Ver carrito, 0 artículos" title="Ver carrito de compras">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>
            <span class="cart-count" id="cart-count">0</span>
          </button>
          <button type="button" class="login-trigger-btn" id="login-trigger-btn" aria-haspopup="dialog" aria-expanded="false">
            <span id="login-trigger-label">Iniciar sesión</span>
          </button>
        </div>
      </div>
    </header>

    <div class="page">

    ${p.noHero ? (p.noHeading ? '' : `<section aria-labelledby="titulo-pagina"><h1 class="visually-hidden" id="titulo-pagina">${p.heroH2}</h1></section>`) : `<section class="hero${p.heroClass ? ' ' + p.heroClass : ''}" aria-labelledby="titulo-pagina">
      <div class="hero-content">
        ${p.heroEyebrow ? `<span class="hero-eyebrow">${p.heroEyebrow}</span>` : ''}
        ${p.heroSide ? `<div class="hero-fila"><h1 id="titulo-pagina">${p.heroH2}</h1>${p.heroSide}</div>` : `<h1 id="titulo-pagina">${p.heroH2}</h1>`}
        ${p.heroP ? `<p>${p.heroP}</p>` : ''}
        <div class="hero-buttons">${heroButtons}</div>
      </div>
    </section>`}

    <main class="main${p.mainClass ? ' ' + p.mainClass : ''}" id="main-content" tabindex="-1">
      ${p.mainContent}
    </main>

    </div>

    ${FOOTER}

  ${LOGIN_MODAL}

  <!-- Carrito lateral -->
  <div class="cart-drawer" id="cart-drawer" aria-hidden="true">
    <div class="cart-drawer-header">
      <h2>Tu carrito</h2>
      <button class="cart-close" id="cart-close" aria-label="Cerrar carrito">✕</button>
    </div>
    <div class="cart-items" id="cart-items"></div>
    <div class="cart-footer">
      <p class="cart-total">Total: <strong id="cart-total">$0.00</strong></p>
      <button class="cart-checkout" id="cart-checkout">Ir al pago →</button>
      <p class="cart-note">Pagos seguros vía Stripe</p>
    </div>
  </div>
  <div class="cart-overlay" id="cart-overlay"></div>

  <script>
    // Configuración para auth.js y script.js
    window.SITE_CONFIG = {
      supabaseUrl: '${SITE.supabaseUrl}',
      supabaseKey: '${SITE.supabaseKey}',
      apiUrl:      '${SITE.apiUrl}',
      youtubeApiKey: '${SITE.youtubeApiKey}',
      turnstileSiteKey: '${SITE.turnstileSiteKey}',
      i18nVersion: '${I18N_VERSION}'
    };
  </script>
  <script src="i18n.js"></script>
  <script src="auth-errores.js"></script>
  <script src="auth.js" type="module"></script>
  <script src="script.js"></script>
  ${p.extraScript || ''}
  <script>if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});</script>
</body>
</html>`;
}

// ── PÁGINAS ─────────────────────────────────────────────────

const PAGES = [
  {
    file: 'index.html',
    title: 'Sabías que PR — Noticias, Educación e Información',
    description: 'Un proyecto para entender, cuestionar y mejorar la sociedad en la que vivimos. Noticias, educación e información desde Puerto Rico.',
    heroH2: 'Sabías que PR — Noticias, Educación e Información',
    noHero: true,
    mainClass: 'main-home',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      'name': 'Sabías que PR',
      'url': 'https://sabiasquepr.com',
      'logo': 'https://sabiasquepr.com/images/Coqui.webp',
      'sameAs': [
        'https://x.com/SabiasquePR',
        'https://www.instagram.com/SabiasquePR',
        'https://www.youtube.com/@sabiasquePR'
      ],
      'contactPoint': { '@type': 'ContactPoint', 'email': 'contacto@sabiasquepr.com', 'contactType': 'customer service' },
      'publishingPrinciples': 'https://sabiasquepr.com/como-verificamos.html',
      'ethicsPolicy': 'https://sabiasquepr.com/como-verificamos.html'
    },
    mainContent: `
      <section class="featured" id="home-featured" aria-live="polite" aria-busy="true">
        <div class="card skeleton-card" aria-hidden="true">
          <div class="card-link">
            <div class="card-media skeleton"></div>
            <div class="card-body">
              <div class="skeleton skeleton-line short"></div>
              <div class="skeleton skeleton-line"></div>
              <div class="skeleton skeleton-line"></div>
            </div>
          </div>
        </div>
        <noscript><p class="empty-state">Activa JavaScript para ver las noticias más recientes.</p></noscript>
      </section>
      <p class="home-hint" id="home-hint" aria-live="polite"></p>

      <div class="section-head" id="home-latest-head">
        <h2>Lo más reciente</h2>
        <a href="noticias.html">Ver todas</a>
      </div>
      <div class="card-grid" id="home-latest">
        <div class="card skeleton-card" aria-hidden="true"><div class="card-media skeleton"></div><div class="skeleton skeleton-line short"></div><div class="skeleton skeleton-line"></div></div>
        <div class="card skeleton-card" aria-hidden="true"><div class="card-media skeleton"></div><div class="skeleton skeleton-line short"></div><div class="skeleton skeleton-line"></div></div>
        <div class="card skeleton-card" aria-hidden="true"><div class="card-media skeleton"></div><div class="skeleton skeleton-line short"></div><div class="skeleton skeleton-line"></div></div>
      </div>

      <div class="home-banda">
      <div class="section-head">
        <h2>Explora</h2>
      </div>
      <div class="section-strip">
        <div class="strip-item">
          <h3><a href="noticias.html">Noticias</a></h3>
          <p>Noticias internacionales con contexto y análisis: descubrimientos, ciencia, política y sociedad.</p>
        </div>
        <div class="strip-item">
          <h3><a href="revolucion-humana.html">Revolución Humana</a></h3>
          <p>Lo que la humanidad está logrando, descubriendo y sanando.</p>
        </div>
        <div class="strip-item">
          <h3><a href="educacion.html">Educación</a></h3>
          <p>Recursos, lecturas y proyectos para aprender, cuestionar y transformar nuestra realidad.</p>
        </div>
      </div>

      <div class="home-duo">
        <section class="home-card home-about-card" aria-labelledby="home-about-titulo">
          <h2 id="home-about-titulo">Sobre el proyecto</h2>
          <p>Sabías que PR nació en Puerto Rico para entender mejor el mundo en que vivimos y compartir lo que aprendemos con cualquiera, en cualquier lugar.</p>
          <p>Aquí encuentras noticias con contexto, lo mejor de la humanidad, educación con datos reales y una Verificadora para revisar una oferta o un mensaje antes de pagar.</p>
          <p>No te pedimos que pienses como nosotros: te damos lógica, fuentes y foros moderados para que cuestiones, debatas y decidas por ti mismo.</p>
          <p>Somos claros con lo que hacemos: todo lo creado con inteligencia artificial se avisa, y buscamos que cada dato publicado supere el 95 % de confiabilidad.</p>
          <a class="home-card-link" href="contacto.html#manifiesto">Leer el manifiesto</a> <a class="home-card-link" href="como-verificamos.html">Cómo verificamos</a>
        </section>
        <section class="home-card newsletter" aria-labelledby="home-news-titulo">
          <h2 id="home-news-titulo">Recibe nuevo contenido</h2>
          <p>Déjanos tu correo para avisarte cuando publiquemos nuevas noticias, guías y recursos.</p>
          <form class="newsletter-form">
            <label for="home-email" class="visually-hidden">Correo electrónico</label>
            <input id="home-email" type="email" placeholder="tucorreo@example.com" required autocomplete="email">
            <input type="text" name="sitio_web" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
            <button type="submit">Suscribirme</button>
          </form>
          <p class="newsletter-status" aria-live="polite"></p>
        </section>
      </div>
      </div>`,
    extraScript: `<script src="ia-herramientas.js"></script>
  <script src="editorial.js"></script>
  <script src="home.js"></script>`,
  },

  {
    file: 'noticias.html',
    title: 'Sabías que PR — Noticias',
    description: 'Noticias internacionales con contexto y análisis: descubrimientos, ciencia, política y sociedad.',
    heroH2: 'Noticias',
    heroP: '',
    heroClass: 'hero-noticias',
    heroSide: `<div class="region-bloque">${NOTICIAS_REGION_FILTRO}</div>`,
    heroButtons: `
      <div class="noticias-hero-categorias" id="noticias-filters">${CATEGORIA_FILTER_BUTTONS}</div>`,
    mainClass: 'main-block',
    mainContent: `
      <p class="home-hint" id="noticias-hint" aria-live="polite"></p>
      <div class="card-grid" id="noticias-list" aria-live="polite" aria-busy="true"></div>
      <noscript><p class="empty-state">Activa JavaScript para ver las noticias.</p></noscript>`,
    extraScript: `<script src="ia-herramientas.js"></script>
  <script src="editorial.js"></script>
  <script src="regiones.js"></script>
  <script src="noticias.js"></script>`,
  },

  {
    file: 'articulo.html',
    title: 'Sabías que PR — Artículo',
    description: 'Noticias internacionales con contexto y análisis: descubrimientos, ciencia, política y sociedad.',
    heroH2: 'Artículo',
    noHero: true,
    noHeading: true,
    mainClass: 'main-block',
    mainContent: `
      <div class="reading-progress" id="reading-progress" aria-hidden="true"></div>
      <article class="article" id="article" aria-live="polite" aria-busy="true">
        <div class="article-state" id="article-state">Cargando…</div>
        <noscript><div class="article-state">Activa JavaScript para leer este artículo.</div></noscript>
      </article>
      <section class="article-more" id="article-more" hidden>
        <div class="section-head">
          <h2>Sigue leyendo</h2>
          <a href="noticias.html">Ver todas</a>
        </div>
        <div class="card-grid" id="article-more-grid"></div>
      </section>`,
    extraScript: `<script src="ia-herramientas.js"></script>
  <script src="editorial.js"></script>
  <script src="reporte.js"></script>
  <script src="comentarios.js"></script>
  <script src="articulo.js"></script>`,
  },

  {
    file: 'recurso.html',
    title: 'Sabías que PR — Recurso',
    description: 'Videos, ensayos y lecturas curadas sobre lo que la humanidad está logrando, descubriendo y aprendiendo.',
    heroH2: 'Recurso',
    noHero: true,
    mainClass: 'main-block',
    mainContent: `
      <article class="article" id="recurso" aria-live="polite" aria-busy="true">
        <div class="article-state" id="recurso-state">Cargando…</div>
        <noscript><div class="article-state">Activa JavaScript para ver este contenido.</div></noscript>
      </article>`,
    extraScript: `<script src="ia-herramientas.js"></script>
  <script src="editorial.js"></script>
  <script src="citas.js"></script>
  <script src="reporte.js"></script>
  <script src="comentarios.js"></script>
  <script src="grafica.js"></script>
  <script src="recurso.js"></script>`,
  },

  {
    file: 'revolucion-humana.html',
    title: 'Sabías que PR — Revolución Humana',
    description: 'Videos, ensayos y noticias sobre lo mejor de la humanidad, lo que le falla, y la esperanza de que podemos ser mejores.',
    heroH2: 'Revolución Humana',
    heroP: '',
    heroClass: 'hero-noticias',
    heroSide: `<div class="region-bloque">${RH_REGION_NOTICIAS}</div>`,
    heroButtons: `<div class="noticias-hero-categorias" id="rh-subnav" data-filter-param="subseccion" aria-label="Secciones de Revolución Humana">${RH_SECCIONES_TILES}</div>`,
    mainClass: 'main-block',
    mainContent: `
      <p class="home-hint" id="rh-hint" aria-live="polite"></p>
      <div class="card-grid contenidos-grid" id="rh-list" data-seccion="revolucion-humana" data-filters="rh-subnav rh-enfoque-filter" data-hint="rh-hint" aria-live="polite" aria-busy="true"></div>
      <noscript><p class="empty-state">Activa JavaScript para ver este contenido.</p></noscript>
      <section class="lh-author-intro" id="rh-lh-intro">
        <div class="lh-author-photo-wrap">
          <img src="images/aliado-imperfekto-retrato-v2-sin-texto.webp" alt="Aliado Imperfekto: una figura encapuchada con el rostro oculto en sombra y una grieta dorada en el hombro, sostiene un farol encendido de espaldas al espectador, junto a una multitud diversa que camina hacia el horizonte al atardecer, con un mapa del mundo de fondo" class="lh-author-photo">
        </div>
        <div class="lh-author-text">
          <h2>Aliado Imperfekto</h2>
          <p>Aliado Imperfekto no es un nombre, ni una persona real — es un movimiento, una idea. No es una persona perfecta hablándote desde un pedestal — es alguien que ha cometido errores serios, que sigue cometiéndolos, y que no finge tener la moral resuelta. Lo único que puede ofrecer con certeza es una intención: estar del lado de lo que hace avanzar a la humanidad entera, no a un grupo, una tribu o una bandera. Estas son las ideas, dudas y contradicciones de alguien que sigue intentando, imperfectamente, ser mejor aliado que ayer.</p>
          <p>No busca seguidores, busca cómplices — personas dispuestas a cuestionar tanto al mundo como a sí mismas. Cada ensayo, cada pódcast, cada idea publicada aquí parte de una sola pregunta: ¿esto ayuda a que avancemos todos, o solo a unos pocos? Cuando la respuesta no sea clara, se dirá igual — con humildad, no con certeza falsa.</p>
          <div class="lh-herramientas-botones">
            <button type="button" class="btn btn-alt" id="rh-btn-significado" aria-expanded="false">Detrás del farol</button>
          </div>
          <div id="rh-imagen-significado" hidden></div>
        </div>
      </section>
      <section class="debate-seccion" id="rh-logica-gate" hidden></section>
      <section class="debate-seccion" id="rh-debate" hidden></section>`,
    extraScript: `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  <script src="ia-herramientas.js"></script>
  <script src="editorial.js"></script>
  <script src="contenidos.js"></script>
  <script src="reporte.js"></script>
  <script src="debate.js"></script>
  <script src="regiones.js"></script>
  <script src="logica-humana.js"></script>
  <script src="rh-significado.js"></script>`,
  },

  {
    file: 'educacion.html',
    title: 'Sabías que PR — Educación',
    description: 'Noticias, videos, ensayos y programas sobre educación — leyes, estudiantes sobresalientes, sistemas educativos del mundo y el foro de discusión de la sección.',
    heroH2: 'Educación',
    heroP: '',
    heroClass: 'hero-noticias',
    heroSide: `<div class="region-bloque">${EDUCACION_REGION_NOTICIAS}</div>`,
    heroButtons: `<div class="noticias-hero-categorias" id="edu-categoria-filter" data-filter-param="categoria" aria-label="Filtrar por tema">${EDUCACION_TEMAS_TILES}</div>`,
    mainClass: 'main-block',
    mainContent: `
      <div class="card-grid contenidos-grid" id="edu-list" data-seccion="educacion" data-filters="edu-categoria-filter edu-enfoque-filter" data-hint="edu-hint" aria-live="polite" aria-busy="true"></div>
      <p class="home-hint" id="edu-hint" aria-live="polite"></p>
      <noscript><p class="empty-state">Activa JavaScript para ver este contenido.</p></noscript>

      <section class="section-head" id="edu-mundo">
        <h2>Educación en el mundo</h2>
      </section>
      <p class="edu-rankings-intro">Las 10 naciones con mejor desempeño educativo del mundo, y los 10 mejores estados de Estados Unidos — con la posición real de Puerto Rico donde existe un dato comparable.</p>

      <div class="edu-ranking-box">
        <table class="edu-ranking-table">
          <caption>Top 10 mundial — PISA 2022 (OCDE), puntaje promedio en matemáticas, lectura y ciencias</caption>
          <thead>
            <tr><th scope="col">Lugar</th><th scope="col">País / economía</th><th scope="col">Puntaje</th></tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>Singapur</td><td>559.7</td></tr>
            <tr><td>2</td><td>Macao (China)</td><td>535.0</td></tr>
            <tr><td>3</td><td>Taiwán</td><td>533.0</td></tr>
            <tr><td>4</td><td>Japón</td><td>533.0</td></tr>
            <tr><td>5</td><td>Corea del Sur</td><td>523.3</td></tr>
            <tr><td>6</td><td>Hong Kong (China)</td><td>520.0</td></tr>
            <tr><td>7</td><td>Estonia</td><td>515.7</td></tr>
            <tr><td>8</td><td>Canadá</td><td>506.3</td></tr>
            <tr><td>9</td><td>Irlanda</td><td>504.0</td></tr>
            <tr><td>10</td><td>Suiza</td><td>498.0</td></tr>
          </tbody>
        </table>
        <div class="edu-pr-callout">
          <p class="edu-pr-callout-label">Puerto Rico</p>
          <p>No participó en la ronda PISA 2022. Su última participación fue en 2018 (79 sistemas evaluados): quedó <strong>último en lectura</strong> (401 puntos frente a un promedio OCDE de 487), y muy por debajo del promedio también en matemáticas (353 vs. 489) y ciencias (403 vs. 489). No ha vuelto a participar desde entonces.</p>
        </div>
        <p class="edu-ranking-fuente">Fuente: <a href="https://www.oecd.org/en/publications/pisa-2022-results-volume-i_53f23881-en.html" target="_blank" rel="noopener noreferrer">OCDE — Resultados PISA 2022</a>. Datos de Puerto Rico: <a href="https://nces.ed.gov/surveys/pisa/pisa2015/pisa2015highlights_7c_1.asp" target="_blank" rel="noopener noreferrer">National Center for Education Statistics (NCES)</a>.</p>
      </div>

      <div class="edu-ranking-box">
        <table class="edu-ranking-table">
          <caption>Top 10 estados de EE.UU. — U.S. News &amp; World Report (Pre-K–12 + educación superior)</caption>
          <thead>
            <tr><th scope="col">Lugar</th><th scope="col">Estado</th></tr>
          </thead>
          <tbody>
            <tr><td>1</td><td>New Jersey</td></tr>
            <tr><td>2</td><td>Florida</td></tr>
            <tr><td>3</td><td>Colorado</td></tr>
            <tr><td>4</td><td>Utah</td></tr>
            <tr><td>5</td><td>Massachusetts</td></tr>
            <tr><td>6</td><td>Wyoming</td></tr>
            <tr><td>7</td><td>Wisconsin</td></tr>
            <tr><td>8</td><td>South Dakota</td></tr>
            <tr><td>9</td><td>Washington</td></tr>
            <tr><td>10</td><td>Connecticut</td></tr>
          </tbody>
        </table>
        <div class="edu-pr-callout">
          <p class="edu-pr-callout-label">Puerto Rico</p>
          <p>No tiene una posición oficial en este ranking: la prueba federal NAEP evalúa a Puerto Rico por separado, con una escala distinta, porque sus preguntas estándar no se alinean bien con el currículo de la isla — por eso no aparece junto a los 50 estados. Lo que sí se sabe: sus puntuaciones históricas están muy por debajo del promedio nacional, aunque el NAEP 2024 mostró una mejora en matemáticas de 4to grado.</p>
        </div>
        <p class="edu-ranking-fuente">Fuente: <a href="https://worldpopulationreview.com/state-rankings/best-states-for-education" target="_blank" rel="noopener noreferrer">U.S. News &amp; World Report — Best States for Education</a>. Datos de Puerto Rico: <a href="https://nces.ed.gov/nationsreportcard/puertorico/" target="_blank" rel="noopener noreferrer">NAEP — Puerto Rico Studies (NCES)</a>.</p>
      </div>

      <section class="edu-reglas-banner" aria-labelledby="edu-reglas-h">
        <div>
          <h3 id="edu-reglas-h">Reglas del foro de Educación</h3>
          <p>Este espacio es para todo público. No se tolera lenguaje ofensivo, contenido sexual, ni ataques personales — el tono debe ser constructivo, igual que el resto de esta sección. Cualquier publicación o comentario que rompa estas reglas puede reportarse con el botón "Reportar"; el equipo de Sabías que PR lo revisa y actúa.</p>
        </div>
      </section>
      <section class="debate-seccion" id="edu-debate"></section>

      <section class="newsletter">
        <h3>Recibe nuevo contenido educativo</h3>
        <p>Déjanos tu correo para avisarte cuando publiquemos nuevas guías, videos y recursos.</p>
        <form class="newsletter-form">
          <label for="edu-email" class="visually-hidden">Correo electrónico</label>
          <input id="edu-email" type="email" placeholder="tucorreo@example.com" required autocomplete="email">
            <input type="text" name="sitio_web" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button type="submit">Suscribirme</button>
        </form>
        <p class="newsletter-status" aria-live="polite"></p>
      </section>
      <section class="box box-blog contact-box">
        <h3>¿Tienes ideas o sugerencias?</h3>
        <p>Escríbenos: <a href="mailto:${SITE.email}">${SITE.email}</a></p>
      </section>`,
    extraScript: `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
  <script src="ia-herramientas.js"></script>
  <script src="editorial.js"></script>
  <script src="regiones.js"></script>
  <script src="contenidos.js"></script>
  <script src="reporte.js"></script>
  <script src="debate.js"></script>`,
  },

  {
    file: 'premium.html',
    title: 'Sabías que PR — Apoya el canal',
    description: 'Sabías que PR es gratis para todas las personas. Si te sirve, ayúdanos a mantenerlo con un apoyo voluntario, mensual o único.',
    heroH2: 'Apoya el canal',
    heroP: 'Sabías que PR es gratis para todas las personas. Si te sirve, ayúdanos a mantenerlo.',
    mainClass: 'main-stack',
    mainContent: `
      <section class="box box-blog foro-intro">
        <h2>Por qué existe este apoyo</h2>
        <p>Sabías que PR es un proyecto social: busca entender, cuestionar y mejorar la sociedad en la que vivimos, sin muros de pago para leerlo. Tu apoyo es voluntario: no abre ni cierra contenido, solo ayuda a que el proyecto siga.</p>
      </section>
      <section class="box box-blog foro-intro">
        <h2>Cómo puedes apoyar</h2>
        <ul>
          <li><strong>Apoyo mensual:</strong> una aportación recurrente que puedes cancelar cuando quieras. Como agradecimiento recibes la insignia <strong>Colaborador</strong> en el foro, puedes escribir hasta <strong>1000 palabras</strong> en tus publicaciones (el límite habitual es 200) y tienes <strong>3 usos al mes de la <a href="verificador.html">Verificadora de Confianza</a></strong> para revisar ofertas y anuncios antes de pagar. Los usos que no gastes se acumulan hasta 12 meses mientras sigas apoyando cada mes. Requiere iniciar sesión.</li>
          <li><strong>Apoyo único:</strong> la cantidad que tú decidas, una sola vez; puedes hacerlo sin cuenta. Es un gesto de gratitud: no incluye insignia. Si pagas con el mismo correo de tu cuenta, recibes <strong>1 uso de la Verificadora de Confianza</strong> (vale 12 meses).</li>
          <li><strong>La tienda:</strong> cada producto que compras también sostiene el canal.</li>
        </ul>
        <p id="premium-status" class="form-status" aria-live="polite"></p>
        <fieldset class="apoyo-montos" id="apoyo-montos">
          <legend>Cantidad mensual (USD)</legend>
          <label><input type="radio" name="apoyo-monto" value="1"> $1</label>
          <label><input type="radio" name="apoyo-monto" value="5" checked> $5</label>
          <label><input type="radio" name="apoyo-monto" value="10"> $10</label>
          <label><input type="radio" name="apoyo-monto" value="25"> $25</label>
          <label class="apoyo-otro">Otra cantidad: $ <input type="number" id="apoyo-otro" min="1" max="500" step="1" inputmode="numeric" aria-label="Otra cantidad en dólares"></label>
          <p class="admin-hint">La cantidad mínima es $1. Aportar más no cambia tus usos de la Verificadora: siempre son 3 al mes.</p>
        </fieldset>
        <div class="apoyo-botones">
          <button type="button" id="premium-subscribe-btn" class="btn btn-premium">Apoyar cada mes</button>
          ${SITE.apoyoUnicoUrl ? `<a href="${SITE.apoyoUnicoUrl}" id="apoyo-unico-btn" class="btn btn-alt" target="_blank" rel="noopener noreferrer">Apoyar una vez</a>` : ''}
        </div>
        <p class="foro-login-hint" id="premium-login-hint" style="display:none;"><a href="#" class="login-modal-trigger">Inicia sesión</a> para activar el apoyo mensual y recibir tu insignia.</p>
      </section>
      <section class="box box-blog foro-intro" id="agradecimientos">
        <h2>Gracias a quienes apoyan</h2>
        <p>Estas personas apoyan cada mes y autorizaron que su nombre aparezca aquí. ¡Gracias!</p>
        <ul id="agradecimientos-lista" class="agradecimientos-lista" aria-live="polite"></ul>
        <p id="agradecimientos-vacio" class="admin-hint">Todavía no hay nombres aquí. Si apoyas cada mes, podrás aparecer en este muro si lo autorizas desde Mi cuenta.</p>
      </section>
      <section class="box box-blog foro-intro">
        <h2>Lo que debes saber</h2>
        <ul>
          <li>El apoyo es <strong>voluntario y para mayores de 18 años</strong>.</li>
          <li><strong>No es una donación deducible de impuestos.</strong> Sabías que PR no es (hoy) una organización exenta; no emitimos recibos para deducción.</li>
          <li>Los pagos los procesa Stripe; nosotros no vemos ni guardamos los datos de tu tarjeta.</li>
          <li>Puedes cancelar el apoyo mensual en cualquier momento escribiendo a <a href="mailto:${SITE.email}">${SITE.email}</a> o desde el enlace de tu recibo.</li>
          <li>Los cargos ya procesados no son reembolsables, salvo error nuestro o cargo no autorizado; en esos casos escríbenos y lo resolvemos.</li>
          <li>Si algún día el proyecto cambia la forma de sostenerse, lo anunciaremos aquí.</li>
        </ul>
      </section>`,
    extraScript: `<script src="premium.js"></script>`,
  },

  {
    file: 'verificador.html',
    title: 'Sabías que PR — Agentes de confianza',
    description: 'Revisa una oferta, un anuncio o un mensaje antes de pagar: Verificadora describe señales de confianza y de alerta. No garantiza nada.',
    heroH2: 'Tus agentes de confianza',
    heroClass: 'hero-noticias',
    heroSide: `<div class="region-bloque fondo-controles"><button type="button" class="btn btn-alt" id="fondo-ambiente" aria-expanded="false" aria-controls="ambiente-panel">Ambiente</button><div id="ambiente-panel" class="ambiente-panel" hidden role="group" aria-label="Ambiente del fondo"><p class="ambiente-t">Ambiente del fondo</p><label><input type="checkbox" id="amb-sonido"> Sonido ambiente (olas de día, coquíes de noche)</label><label class="snd-fila">Amanecer (5 a 6 a. m.) <select id="snd-amanecer"><option value="1">Coquíes suaves</option><option value="2">Coquíes y primeros pájaros</option><option value="3">Grillos y coquíes lejanos</option></select></label><label class="snd-fila">Día (6 a. m. a 6 p. m.) <select id="snd-dia"><option value="1">Olas y gaviotas</option><option value="2">Olas y pájaros de la playa</option><option value="3">Brisa y pájaros lejanos</option></select></label><label class="snd-fila">Noche (desde las 6 p. m.) <select id="snd-noche"><option value="1">Coquíes y grillos</option><option value="2">Grillos, coquíes y olas lejanas</option><option value="3">Grillos y coquíes lejanos</option></select></label><label class="snd-fila">Cuevas de Camuy <select id="snd-cueva"><option value="0">No, seguir la hora</option><option value="1">Goteo y eco</option><option value="2">Murciélagos</option><option value="3">Río subterráneo</option></select></label><p class="ambiente-n">Los sonidos los fabrica tu aparato; no se baja ningún archivo.</p><label><input type="radio" name="amb" value="auto" checked> Automático (según la hora)</label><label><input type="radio" name="amb" value="amanecer"> Amanecer</label><label><input type="radio" name="amb" value="dia"> Día</label><label><input type="radio" name="amb" value="atardecer"> Atardecer</label><label><input type="radio" name="amb" value="noche"> Noche</label><p class="ambiente-t">Mi horario (para Automático)</p><label>El día empieza a las <input type="number" id="amb-h-dia" min="0" max="23" value="6"></label><label>El atardecer empieza a las <input type="number" id="amb-h-tarde" min="0" max="23" value="17"></label><label>La noche empieza a las <input type="number" id="amb-h-noche" min="0" max="23" value="19"></label></div></div>`,
    heroButtons: `<div class="noticias-hero-categorias" id="ver-agentes" aria-label="Agentes disponibles">
        <button type="button" class="foro-filter-btn cat-tile agente-tile" data-agente="productoras" aria-pressed="false" aria-disabled="true" style="--cat-img:url('images/agente-productoras.webp');--acento:#22d3ee"><span><b>Productoras</b><small>Próximamente</small></span></button>
        <button type="button" class="foro-filter-btn cat-tile agente-tile" data-agente="jurista" aria-pressed="false" aria-disabled="true" style="--cat-img:url('images/agente-jurista.webp');--acento:#c4a35a"><span><b>Jurista</b><small>Próximamente</small></span></button>
        <button type="button" class="foro-filter-btn cat-tile agente-tile" data-agente="matematrix" aria-pressed="false" aria-disabled="true" style="--cat-img:url('images/agente-matematrix.webp');--acento:#a78bfa"><span><b>Matematrix</b><small>Próximamente</small></span></button>
        <button type="button" class="foro-filter-btn cat-tile agente-tile" data-agente="salubrista" aria-pressed="false" aria-disabled="true" style="--cat-img:url('images/agente-salubrista.webp');--acento:#fb7185"><span><b>Salubrista</b><small>Próximamente</small></span></button>
        <button type="button" class="foro-filter-btn cat-tile agente-tile" data-agente="tasadora" aria-pressed="false" aria-disabled="true" style="--cat-img:url('images/agente-tasadora.webp');--acento:#f59e0b"><span><b>Tasador de Cartas</b><small>Próximamente</small></span></button>
        <button type="button" class="foro-filter-btn cat-tile agente-tile active" data-agente="verificadora" aria-pressed="true" style="--cat-img:url('images/agente-verificadora.webp');--acento:#4ade80"><span><b>Verificadora</b><small>Beta</small></span></button>
      </div>
      <p class="ver-aviso-flota" id="ver-aviso" role="status" aria-live="polite"></p>`,
    mainClass: 'main-stack',
    mainContent: `
      <div id="ver-trabajo" class="ver-trabajo">
      <div class="ver-fila ver-intro">
        <div class="ver-col ver-col-izq">
        <section class="box ver-cuadro ver-presenta" id="ver-presenta" aria-label="Quiénes son las agentes">
          <h2><span class="ag-ico" aria-hidden="true">✨</span> Conoce a tus agentes</h2>
          <p>Son ayudantes digitales. Cada una sabe hacer un trabajo. Toca una tarjeta y entra a su taller: ahí te explica qué hace. Tú siempre decides.</p>
          <ul class="ver-lista-ag">
            <li><span class="ag-ico" aria-hidden="true">🎬</span> <strong>Productoras</strong></li>
            <li><span class="ag-ico" aria-hidden="true">⚖️</span> <strong>Jurista</strong></li>
            <li><span class="ag-ico" aria-hidden="true">🧮</span> <strong>Matematrix</strong></li>
            <li><span class="ag-ico" aria-hidden="true">🩺</span> <strong>Salubrista</strong></li>
            <li><span class="ag-ico" aria-hidden="true">🃏</span> <strong>Tasador de Cartas</strong></li>
            <li><span class="ag-ico" aria-hidden="true">🔎</span> <strong>Verificadora</strong></li>
          </ul>
          <p class="admin-hint">Todo se hace con ayuda de IA.</p>
        </section>
        </div>
        <div class="ver-col ver-col-der">
        <section class="box ver-cuadro ver-videos" id="ver-video" aria-label="Videos tutoriales">
          <h2><span class="ag-ico" aria-hidden="true">🎬</span> Videos tutoriales</h2>
          <div id="ver-video-caja"><p class="admin-hint" id="ver-video-vacio">Pronto verás aquí un video corto que explica cómo usar cada agente, en menos de dos minutos.</p></div>
        </section>
        </div>
      </div>
      <div class="ver-centro"><details class="box ver-porque ver-porque-centro"><summary><span class="ag-ico" aria-hidden="true">💙</span> Por qué usarlas</summary><ul>
            <li><strong>Ahorra tiempo:</strong> en vez de comparar precios, buscar el perfil y revisar fotos por tu cuenta, recibes un reporte en minutos.</li>
            <li><strong>Especialistas de tu lado:</strong> tu caso se mira con la experiencia de un investigador de fraude, un analista de fuentes abiertas, un especialista en protección al consumidor y un profesional de ciberseguridad.</li>
            <li><strong>Busca por ti en la web:</strong> consulta fuentes públicas y solo cita las páginas que realmente encontró.</li>
            <li><strong>Te dice qué hacer:</strong> qué evitar y qué verificar antes de pagar, en pasos concretos.</li>
            <li><strong>Disponible cuando lo necesitas:</strong> a cualquier hora, para autos, alquileres, empleos, boletos y ventas por redes sociales.</li>
            <li><strong>Tus reportes se guardan</strong> y los puedes imprimir o descargar.</li>
          </ul></details></div>
      <div class="ver-fila ver-invitado"><div class="ver-col ver-col-izq">
      <section class="box box-blog foro-intro" id="ver-login">
        <h2>Inicia sesión para usarlo</h2>
        <p>Verificadora es para personas con cuenta. <a href="#" class="login-modal-trigger">Inicia sesión</a> o crea tu cuenta gratis.</p>
      </section>
      </div></div>
      <div id="ver-taller" class="ver-taller" role="dialog" aria-modal="true" aria-labelledby="ver-taller-titulo" hidden>
      <div class="ver-taller-caja">
      <header class="ver-taller-cab">
        <h2 id="ver-taller-titulo">Taller de Verificadora</h2>
        <button type="button" class="btn btn-alt" id="ver-taller-cerrar">✕ Cerrar el taller</button>
      </header>
      <div id="ver-app" hidden>
        <div class="ver-fila">
          <div class="ver-col ver-col-izq">
            <section class="box box-blog foro-intro ver-quehace" id="ver-quehace">
              <h3>¿Qué hace?</h3>
              <p>Soy como una amiga que revisa por ti. Me das un anuncio, una oferta, un mensaje, fotos, PDF o enlaces, <strong>solos o combinados</strong> (varios archivos y varios formatos a la vez), y te digo qué <strong>señales buenas</strong> y qué <strong>señales de alerta</strong> veo, qué evitar y qué hacer antes de pagar.</p>
              <p class="ver-no"><strong>Lo que NO hago:</strong> no garantizo nada, no doy consejos legales, no acuso a nadie y no te pido claves ni tarjetas. La decisión siempre es tuya.</p>
            </section>
            <section class="box box-blog foro-intro ver-videos-taller" id="ver-taller-video" aria-label="Video tutorial">
              <h3>Video tutorial</h3>
              <div class="ver-video-vacio"><p class="admin-hint">Pronto: un video corto de cómo usar Verificadora.</p></div>
            </section>
            <section class="box box-blog foro-intro" id="ver-guia" hidden aria-label="Guía de Verificadora">
          <p class="ver-guia-paso-n" id="ver-guia-n" aria-live="polite"></p>
          <div class="ver-paso" data-paso="1"><h3>1. Qué es y qué NO es</h3><p>Verificadora mira lo que le envías y busca <strong>señales</strong> de confianza o de alerta. <strong>No garantiza nada</strong>, no da consejos legales y no acusa a nadie. Tú decides.</p></div>
          <div class="ver-paso" data-paso="2" hidden><h3>2. Qué enviar</h3><p>Pega el texto del anuncio, los enlaces y sube capturas o un PDF. Mientras más información, mejor. Y cuéntanos en unas pocas palabras qué te preocupa y qué esperas saber (máximo 200 palabras).</p></div>
          <div class="ver-paso" data-paso="3" hidden><h3>3. Cómo leer el reporte</h3><p>Verás un nivel (<em>señales favorables, mixtas, de alerta</em> o <em>información insuficiente</em>), puntos a favor y en contra, detalles raros, qué evitar y qué hacer antes de pagar. Mira uno de práctica, sin gastar ningún uso:</p><button type="button" class="btn btn-alt" id="ver-guia-ejemplo">Ver un reporte de ejemplo</button></div>
          <div class="ver-paso" data-paso="4" hidden><h3>4. Tus usos</h3><p>Cada reporte nuevo gasta un uso. Si repites una búsqueda parecida, te avisamos primero y no se gasta nada hasta que digas que sí. Tus reportes quedan guardados mientras tu cuenta esté activa.</p></div>
          <div class="ver-acciones">
            <button type="button" class="btn btn-alt" id="ver-guia-ant">Anterior</button>
            <button type="button" class="btn" id="ver-guia-sig">Siguiente</button>
            <button type="button" class="btn btn-alt" id="ver-guia-cerrar">Cerrar guía</button>
            <button type="button" class="btn btn-alt" id="ver-guia-reiniciar">Empezar de nuevo</button>
          </div>
        </section>
            <p><button type="button" class="btn btn-alt" id="ver-guia-abrir">Ver la guía</button></p>
            <section class="box box-blog foro-intro" id="ver-historial-caja">
          <h2>Tus reportes anteriores</h2>
          <p id="ver-historial-vacio" class="admin-hint">Todavía no tienes reportes.</p>
          <ul id="ver-historial" class="ver-archivos"></ul>
          <button type="button" class="btn btn-alt" id="ver-historial-mas" hidden>Ver los demás</button>
        </section>
          </div>
          <div class="ver-col ver-col-der">
            <section class="box box-blog foro-intro" id="ver-formulario">
          <h2>Qué quieres revisar</h2>
          <p id="ver-saldo" class="form-status" aria-live="polite"></p>
          <form id="ver-form" class="admin-form">
            <label for="ver-texto">Texto del anuncio o mensaje (opcional)</label>
            <textarea id="ver-texto" rows="5" maxlength="8000" placeholder="Pega aquí el anuncio, el mensaje o la oferta tal como te llegó."></textarea>
            <label for="ver-urls">Enlaces, uno por línea (opcional, hasta 3)</label>
            <textarea id="ver-urls" rows="3" placeholder="https://… (un enlace por línea)"></textarea>
            <p class="admin-hint">Facebook, Instagram y Marketplace no se pueden leer desde aquí. Nunca te pedimos tu clave ni que inicies sesión. Sube una captura o pega el texto del anuncio. Antes de subirla, tapa tu nombre, tu foto y los datos que no quieras compartir.</p>
            <label for="ver-archivos">Capturas o documentos (opcional)</label>
            <input type="file" id="ver-archivos" multiple accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain">
            <p class="admin-hint">Puedes combinar varios archivos y varios formatos a la vez: hasta 3 fotos, 3 PDF y 3 textos (.txt). Cada uno de menos de 2 MB y 4 MB entre todos.</p>
            <ul id="ver-lista-archivos" class="ver-archivos"></ul>
            <label for="ver-nota">Cuéntanos brevemente tu preocupación, tus preguntas y qué resultado esperas (máximo 200 palabras)</label>
            <textarea id="ver-nota" rows="5" placeholder="¿Es una oferta real? ¿Qué debo preguntar antes de aplicar o pagar?"></textarea>
            <p class="admin-hint ver-sugerencia">Sugerencia: toca la tecla Tab para usar ese ejemplo y luego añade lo que quieras.</p>
            <p id="ver-contador" class="admin-hint" aria-live="polite"></p>
            <button type="submit" id="ver-enviar" class="btn btn-premium">Revisar señales</button>
            <div id="ver-progreso" class="ver-progreso" hidden><div class="ver-barra"><span></span></div></div>
            <p id="ver-estado" class="form-status" aria-live="polite"></p>
            <p class="admin-hint">Verificadora describe señales. No garantiza ni asegura nada: la decisión siempre es tuya.</p>
          </form>
          <div id="ver-oracle-confirma" class="box" hidden role="status">
            <p><strong>The Oracle:</strong> <span id="ver-oracle-resumen"></span></p>
            <ul id="ver-oracle-faltan" class="ver-archivos"></ul>
            <div id="ver-oracle-preguntas" class="ver-preguntas" hidden><p class="admin-hint">Preguntas sugeridas: toca las que quieras añadir a tu pedido.</p><div id="ver-oracle-chips" class="ver-chips"></div></div>
            <p class="admin-hint">Si es correcto, continúa: ahí se gasta un uso. Si no, ajusta tu pedido.</p>
            <div id="ver-oracle-edicion" class="ver-edicion" hidden>
              <label for="ver-oracle-correccion">Lo que entendió The Oracle (corrígelo si no es así)</label>
              <textarea id="ver-oracle-correccion" rows="3"></textarea>
              <label for="ver-oracle-texto">Texto del anuncio o mensaje</label>
              <textarea id="ver-oracle-texto" rows="3"></textarea>
              <label for="ver-oracle-urls">Enlaces, uno por línea</label>
              <textarea id="ver-oracle-urls" rows="2"></textarea>
              <label for="ver-oracle-nota">Tu preocupación y qué resultado esperas</label>
              <textarea id="ver-oracle-nota" rows="4"></textarea>
              <button type="button" id="ver-oracle-reanalizar" class="btn">Actualizar lo que entendió</button>
              <button type="button" id="ver-oracle-cancelar" class="btn btn-alt">Cancelar el ajuste</button>
            </div>
            <button type="button" id="ver-oracle-si" class="btn">Sí, continuar</button>
            <button type="button" id="ver-oracle-ajustar" class="btn btn-alt">Ajustar mi pedido</button>
          </div>
          <div id="ver-similar" class="box" hidden role="alert">
            <p>Ya hiciste una búsqueda muy parecida el <strong id="ver-similar-fecha"></strong>. ¿Quieres ver ese reporte o continuar con uno nuevo? Un reporte nuevo gasta un uso.</p>
            <button type="button" id="ver-ver-anterior" class="btn btn-alt">Ver el reporte anterior</button>
            <button type="button" id="ver-continuar" class="btn">Continuar con uno nuevo</button>
          </div>
        </section>
          <section class="box box-blog foro-intro ver-reporte-caja" id="ver-reporte" hidden aria-live="polite"></section>
          </div>
        </div>
      </div>
      </div>
      </div>
      </div>
    `,
    extraScript: `<script src="verificador.js"></script>
  <script src="agentes-fondo.js"></script>`,
  },


  {
    file: 'tienda.html',
    title: 'Sabías que PR — Tienda',
    description: 'Apoya el proyecto Sabías que PR con artículos únicos: camisetas, tazas, gorras y más.',
    heroH2: 'Tienda Sabías que PR',
    heroP: 'Artículos para apoyar el proyecto y llevar el mensaje a todas partes.',
    mainClass: 'tienda-main',
    mainContent: `<div id="productos"><p class="foro-loading">Cargando productos...</p></div>`,
    extraScript: `<script src="productos.js"></script>`,
  },

  {
    file: 'admin.html',
    title: 'Sabías que PR — Panel de administración',
    description: 'Panel de administración de Sabías que PR: los contenidos y los productos se gestionan desde F.O.B. PR.',
    heroH2: 'Panel de administración',
    heroP: 'Los contenidos y los productos de la tienda se gestionan desde F.O.B. PR.',
    heroButtons: `<a href="index.html" class="btn btn-alt">← Volver al inicio</a> <a href="https://fob-panel.onrender.com/entrada" id="abrir-fob" class="btn" target="_blank" rel="noopener noreferrer">Abrir F.O.B. PR (panel remoto)</a>`,
    mainClass: 'admin-main',
    hideRefs: true,
    mainContent: `
      <section class="box box-blog admin-gate" id="admin-gate">
        <p class="foro-loading">Verificando acceso...</p>
      </section>

      <div id="admin-panel" class="consola-nocturna" style="display:none;">
        <div class="consola-body">
          <div class="consola-content">
            <section class="box box-blog" id="admin-aviso-fob" aria-labelledby="admin-aviso-titulo" style="color:#f2f2f7;">
              <h2 id="admin-aviso-titulo">Contenidos y productos: ahora en F.O.B. PR</h2>
              <p style="color:#f2f2f7;">Los contenidos y los productos de la tienda se crean, editan, ocultan y borran desde F.O.B. PR. Cada cambio espera la aprobación (✓) de la persona administradora antes de llegar al sitio.</p>
              <p style="color:#f2f2f7;">Al verificar tu código de dos pasos, entras a F.O.B. PR automáticamente. Si no, usa el botón «Abrir F.O.B. PR (panel remoto)» que aparece arriba.</p>
            </section>
          </div>
        </div>
      </div>`,
    extraScript: `<script src="admin.js"></script>`,
  },

  {
    file: 'mi-cuenta.html',
    title: 'Sabías que PR — Mi cuenta',
    description: 'Administra tu perfil y revisa el estado de tu cuenta en Sabías que PR.',
    heroH2: 'Mi cuenta',
    noHero: true,
    hideRefs: true,
    mainClass: 'main-block',
    mainContent: `
      <section class="box box-blog contact-box" id="cuenta-gate" style="max-width:460px;margin:0 auto;">
        <p class="foro-loading">Verificando acceso...</p>
      </section>

      <section class="box box-blog contact-box" id="cuenta-panel" style="max-width:460px;margin:0 auto;display:none;">
        <h2>Mi cuenta</h2>
        <p class="admin-hint">Correo</p>
        <p class="user-email" id="cuenta-email"></p>
        <p class="foro-badge" id="cuenta-estado"></p>

        <form id="cuenta-form">
          <label for="cuenta-nombre">Nombre</label>
          <input type="text" id="cuenta-nombre" maxlength="80" placeholder="Tu nombre" spellcheck="true" lang="es">
          <p class="admin-hint">Este nombre se muestra públicamente en tus publicaciones y comentarios. Si lo dejas vacío, se usa un nombre genérico como «Participante-a3f9». No uses tu correo.</p>
          <button type="submit">Guardar cambios</button>
        </form>
        <p id="cuenta-status" class="form-status" aria-live="polite"></p>

        <p class="admin-hint" style="margin-top:16px;">¿Necesitas cambiar tu contraseña?
          <a href="reset-password.html">Restablécela aquí</a>.
        </p>
        <p style="margin-top:4px;"><a href="admin.html" id="cuenta-link-admin" style="display:none;">Ir al panel de administración →</a></p>
        <p style="margin-top:14px;"><a href="index.html">← Volver al inicio</a></p>
      </section>

      <section class="box box-blog contact-box" id="cuenta-agradecimiento" style="max-width:460px;margin:24px auto 0;display:none;">
        <h2>Muro de agradecimiento</h2>
        <p class="admin-hint">Si quieres, tu nombre puede aparecer en la página Apoya el canal mientras tu apoyo mensual esté activo. Es opcional y puedes retirarlo cuando quieras.</p>
        <form id="agradecimiento-form">
          <label for="agradecimiento-nombre">Nombre que aparecerá</label>
          <input type="text" id="agradecimiento-nombre" maxlength="40" minlength="2" placeholder="Tu nombre o un alias" autocomplete="off">
          <label class="admin-checkbox"><input type="checkbox" id="agradecimiento-acepto"> Autorizo que este nombre se muestre públicamente en la página Apoya el canal.</label>
          <button type="submit">Guardar</button>
          <button type="button" id="agradecimiento-retirar" class="admin-btn-cancel" style="display:none;">Retirar mi nombre</button>
        </form>
        <p id="agradecimiento-status" class="form-status" aria-live="polite"></p>
      </section>

      <section class="box box-blog contact-box" id="cuenta-pedidos" style="max-width:460px;margin:24px auto 0;display:none;">
        <h2>Mis pedidos</h2>
        <div id="cuenta-pedidos-list"><p class="foro-loading">Cargando...</p></div>
      </section>`,
    extraScript: `<script src="mi-cuenta.js"></script>`,
  },

  {
    file: 'reset-password.html',
    title: 'Sabías que PR — Restablecer contraseña',
    description: 'Restablece la contraseña de tu cuenta de Sabías que PR.',
    heroH2: 'Restablecer contraseña',
    noHero: true,
    hideRefs: true,
    mainClass: 'main-block',
    mainContent: `
      <section class="box box-blog contact-box" id="reset-box" style="max-width:420px;margin:0 auto;">
        <h2>Restablecer contraseña</h2>
        <p id="reset-intro">Verificando el enlace...</p>
        <form id="reset-mfa-form" style="display:none; flex-direction:column; gap:8px;">
          <label for="reset-mfa-codigo">Código de verificación</label>
          <input type="text" id="reset-mfa-codigo" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000">
          <button type="submit">Verificar</button>
          <p class="reset-mfa-ayuda">¿Perdiste tu app de autenticación? Escríbenos a <a href="mailto:${SITE.email}">${SITE.email}</a> para ayudarte a recuperar el acceso.</p>
        </form>
        <form id="reset-form" style="display:none; flex-direction:column; gap:8px;">
          <label for="reset-pass">Nueva contraseña</label>
          <div class="pass-field">
            <input type="password" id="reset-pass" required minlength="8" autocomplete="new-password">
            ${PASS_TOGGLE_BTN('reset-pass')}
          </div>
          <label for="reset-pass2">Confirma la contraseña</label>
          <div class="pass-field">
            <input type="password" id="reset-pass2" required minlength="8" autocomplete="new-password">
            ${PASS_TOGGLE_BTN('reset-pass2')}
          </div>
          <button type="submit">Guardar nueva contraseña</button>
        </form>
        <p id="reset-status" class="form-status" aria-live="polite"></p>
        <p style="margin-top:14px;"><a href="index.html">← Volver al inicio</a></p>
      </section>`,
    extraScript: `<script src="reset-password.js"></script>`,
  },

  {
    file: 'contacto.html',
    title: 'Sabías que PR — Quiénes somos',
    description: 'Conoce la visión, misión y datos del proyecto Sabías que PR, y contáctanos para ideas, colaboraciones o sugerencias.',
    heroH2: 'Quiénes somos',
    heroP: 'Nuestra visión, misión, y el puente directo para ideas, sugerencias y colaboraciones.',
    mainContent: `
      <section class="manifiesto-split manifiesto-split-flip" id="manifiesto">
        <figure class="manifiesto-media">
          <img src="images/manifiesto-vision.webp" alt="Amanecer visto desde un mirador en la costa de Puerto Rico, con el sol saliendo sobre el mar" width="1000" height="750" loading="lazy">
        </figure>
        <div class="manifiesto-text">
          <h2>Visión del proyecto</h2>
          <p>Sabías que PR es una iniciativa dedicada al despertar de la conciencia humana. Nació en Puerto Rico, pero su misión no conoce fronteras: con espacios de análisis, debate y educación, buscamos entender el entorno actual para formar personas comprometidas con un futuro mejor para toda la humanidad. Es para cualquiera, en cualquier parte del mundo, dispuesto a cuestionar su realidad sin distinción de raza, género, credo, ideología, nacionalidad o condición social.</p>
          <p>A través de la lógica, el pensamiento crítico y la disposición a cuestionarnos a nosotros mismos primero, ofrecemos las herramientas para tomar mejores decisiones — personales y colectivas. El objetivo no es tener la razón, es que más personas se reconozcan como agentes de cambio capaces de construir un planeta más justo, solidario y consciente.</p>
        </div>
      </section>
      <section class="manifiesto-split">
        <figure class="manifiesto-media">
          <img src="images/manifiesto-datos.webp" alt="Libreta en blanco sobre un escritorio de madera, junto a café, una lupa y un mapa" width="1000" height="750" loading="lazy">
        </figure>
        <div class="manifiesto-text">
          <h2>Datos del proyecto</h2>
          <p><strong>Nombre:</strong> Sabías que PR</p>
          <p><strong>Año de inicio:</strong> 2025</p>
          <p><strong>Origen:</strong> Proyecto independiente creado en Puerto Rico, inspirado en la necesidad de entender mejor la realidad social, política y económica del mundo — y con la ambición de servir a cualquier persona, en cualquier lugar.</p>
          <p><strong>Enfoques principales:</strong></p>
          <ul>
            <li>Noticias variadas en distintos formatos y categorías, con el compromiso de un 95%+ de confiabilidad en cada dato.</li>
            <li>Revolución Humana: lo mejor de la humanidad (Nuevos Humanos), las ideas personales de Aliado Imperfekto (Lógica Humana), lo que le falla (Corrupción Humana), y sus decisiones más ilógicas (Ilógica Humana).</li>
            <li>Educación con datos reales — desde rankings educativos mundiales hasta leyes, estudiantes y programas que están cambiando la enseñanza.</li>
            <li>Foros de discusión moderados en cada sección, para pensar en comunidad, no solo leer en solitario.</li>
          </ul>
          <p><strong>Público al que se dirige:</strong> cualquier persona, en cualquier país, interesada en comprender la realidad desde una perspectiva humana, crítica y solidaria — y dispuesta a ser parte del cambio.</p>
        </div>
      </section>
      <section class="box box-blog contact-box">
        <h3>Cómo comunicarte</h3>
        <ul>
          <li><strong>Correo:</strong> <a href="mailto:${SITE.email}">${SITE.email}</a></li>
          <li><strong>Teléfono:</strong> ${SITE.phone}</li>
          <li><strong>Ubicación:</strong> ${SITE.location}</li>
        </ul>
        <p>Este es el canal directo con Sabías que PR: escríbenos para dejarnos una idea, pedir información sobre el proyecto, reportar un error, o proponer una colaboración — desde una investigación compartida hasta una conferencia o charla. Léelo como una invitación abierta, no como un simple formulario de soporte.</p>
        <h3>Envíanos un mensaje</h3>
        <form id="contact-form"
              action="https://formspree.io/f/${SITE.formspreeId}"
              method="POST" novalidate>
          <label for="nombre">Nombre</label>
          <input type="text" id="nombre" name="nombre" required autocomplete="name">
          <label for="email">Correo electrónico</label>
          <input type="email" id="email" name="email" required autocomplete="email">
          <p id="email-hint" class="form-hint" hidden>Usaremos este correo para responderte; puedes cambiarlo.</p>
          <label for="motivo">Motivo de contacto</label>
          <select id="motivo" name="motivo">
            <option value="general">Consulta general</option>
            <option value="colaboracion">Propuesta de colaboración</option>
            <option value="error">Reportar un error</option>
            <option value="contenido">Sugerencia de contenido</option>
            <option value="otro">Otro</option>
          </select>
          <label for="mensaje">Mensaje</label>
          <textarea id="mensaje" name="mensaje" rows="5" required></textarea>
          <button type="submit" id="submit-btn">Enviar mensaje</button>
          <p id="form-status" class="form-status" aria-live="polite"></p>
        </form>
      </section>`,
  },

  {
    file: 'como-verificamos.html',
    title: 'Sabías que PR — Cómo verificamos',
    description: 'Cómo usamos varias IA, fuentes con enlace y revisión humana para contrastar la información. Ninguna fuente es neutral: por eso comparamos.',
    heroH2: 'Cómo verificamos',
    mainClass: 'main-block',
    heroP: 'Una sola IA puede sesgarse. Varias, comparadas, dejan el sesgo a la vista.',
    heroButtons: `<a href="#comparador" class="btn">Ver el comparador</a> <a href="#semana" class="btn btn-alt">Ver la tarea de la semana</a>`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      'name': 'Cómo verificamos',
      'url': 'https://sabiasquepr.com/como-verificamos.html',
      'about': 'Política editorial de verificación con varias inteligencias artificiales y revisión humana'
    },
    mainContent: `
      <section class="cv-banda" aria-labelledby="cv-mapa-titulo">
        <h2 id="cv-mapa-titulo">Varias miradas, un solo criterio</h2>
        <p class="cv-intro">Ninguna fuente es neutral: ningún medio noticioso, ninguna persona, ninguna IA. Cada IA viene de una empresa distinta, con datos y reglas distintas. Por eso preguntamos a varias y las ponemos lado a lado: así el sesgo de una se nota al compararla con las otras.</p>
        <div class="red-flujo">
          <div class="red-nodo"><span class="red-n">1</span><strong>Preguntamos lo mismo</strong><span>a varias IA de empresas distintas.</span></div>
          <span class="red-flecha" aria-hidden="true"></span>
          <div class="red-nodo"><span class="red-n">2</span><strong>Comparamos</strong><span>dónde coinciden y dónde no.</span></div>
          <span class="red-flecha" aria-hidden="true"></span>
          <div class="red-nodo"><span class="red-n">3</span><strong>Pedimos fuentes</strong><span>que cualquiera pueda abrir.</span></div>
          <span class="red-flecha" aria-hidden="true"></span>
          <div class="red-nodo red-final"><span class="red-n">4</span><strong>Una persona revisa</strong><span>y publica, con la etiqueta de qué IA participó.</span></div>
        </div>
        <ul class="cv-ganas">
          <li><strong>Más rapidez.</strong> Menos horas buscando, más tiempo para analizar y pensar.</li>
          <li><strong>Datos contrastados.</strong> Un dato que varias fuentes confirman pesa más que uno solo.</li>
          <li><strong>Menos influencia de un solo dueño.</strong> Ninguna empresa decide por sí sola lo que publicamos.</li>
        </ul>
      </section>

      <section class="cv-seccion cv-semana" id="semana" aria-labelledby="cv-semana-titulo">
        <h2 id="cv-semana-titulo">La tarea de la semana</h2>
        <p class="cv-suave" id="cv-semana-fechas">Cada semana cambiamos la tarea y las preguntas. Lo que se crea dura 7 días y luego se reemplaza.</p>
        <div id="cv-instruccion" class="cv-instruccion"></div>
        <div id="cv-cias" class="cv-cias" role="group" aria-label="Las cuatro IA"></div>
        <div id="cv-escenario" class="cv-escenario" aria-live="polite"></div>
        <div id="cv-tablero" class="cv-tablero"></div>
      </section>

      <section class="cv-seccion" id="comparador" aria-labelledby="cv-juega-titulo">
        <h2 id="cv-juega-titulo">¿Coinciden?</h2>
        <p class="cv-aviso" id="cv-aviso"><strong>Ejemplo ilustrativo.</strong> Estas respuestas están escritas para explicar el método; no son respuestas reales de las IA. Los ejemplos reales irán apareciendo aquí.</p>
        <div id="cv-comparador">
          <p class="cv-pregunta"><span class="cv-suave">Pregunta:</span> <strong id="cv-pregunta"></strong></p>
          <div id="cv-columnas" class="cv-columnas"></div>
          <p class="cv-suave">Toca un dato, o escoge una pregunta:</p>
          <div id="cv-hechos" class="cv-hechos"></div>
          <div id="cv-veredicto" class="cv-veredicto" aria-live="polite"></div>
          <div id="cv-pie-comp"></div>
        </div>
      </section>

      <section class="cv-seccion" aria-labelledby="cv-no-titulo">
        <h2 id="cv-no-titulo">Lo que la IA no es</h2>
        <p>Decirlo claro es parte de ser neutrales. Toca cada tarjeta para ver qué hacemos nosotros.</p>
        <div class="cv-cartas">
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> Puede equivocarse</span><span class="cv-dorso">Por eso nunca publicamos con una sola IA: comparamos y una persona revisa.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> Puede inventar datos</span><span class="cv-dorso">Por eso pedimos fuentes con enlace. Un dato sin fuente que se pueda abrir no se publica.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> Hereda sesgos</span><span class="cv-dorso">Por eso usamos IA de empresas distintas: el sesgo de una se nota al compararla con las otras.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> Puede fallar junta</span><span class="cv-dorso">Por eso, aunque coincidan, una persona revisa la fuente primaria y decide.</span></button>
        </div>
        <h2 class="cv-sub">Preguntas frecuentes</h2>
        <div class="cv-cartas cv-cartas-5">
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> ¿Las IA mienten?</span><span class="cv-dorso">No mienten con intención, pero sí pueden equivocarse o inventar un dato con mucha seguridad. Por eso comparamos varias y revisamos las fuentes.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> ¿Se pueden sobornar?</span><span class="cv-dorso">Una IA no recibe pagos, pero la empresa que la hizo y los datos con que aprendió sí pueden inclinarla. Por eso no dependemos de una sola.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> ¿Y si las IA no coinciden?</span><span class="cv-dorso">Esa es la señal más útil. Investigamos la fuente primaria y, si no se aclara, lo decimos tal cual en la noticia.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> ¿Quién decide qué se publica?</span><span class="cv-dorso">Una persona. La IA ayuda a investigar y a comparar; la decisión final es humana.</span></button>
          <button type="button" class="cv-carta" aria-pressed="false"><span class="cv-frente"><i aria-hidden="true">?</i> ¿Cómo sé qué IA participó en una noticia?</span><span class="cv-dorso">Cada tarjeta y cada artículo muestran etiquetas con las IA que se usaron y el nivel de ayuda.</span></button>
        </div>
      </section>

      <section class="cv-banda cv-banda-clara" aria-labelledby="cv-compromiso-titulo">
        <h2 id="cv-compromiso-titulo">Nuestro compromiso</h2>
        <ul class="cv-ganas">
          <li><strong>Transparencia.</strong> Cada pieza muestra qué IA participó y cuánto. Lo que se hace con IA, se avisa.</li>
          <li><strong>No cobramos por cubrir ni promocionar a nadie.</strong> Nos sostienen quienes nos apoyan, la tienda y los agentes de un solo uso.</li>
          <li><strong>Corregimos en público.</strong> Si nos equivocamos, lo corregimos y lo decimos.</li>
        </ul>
        <p class="cv-error"><strong>¿Encontraste un error?</strong> Escríbenos y lo revisamos. Si tienes razón, corregimos y lo anotamos. <a href="contacto.html">Ir a contacto</a></p>
      </section>`,
    extraScript: `<script src="ia-herramientas.js"></script>
  <script src="como-verificamos.js"></script>`,
  },

  {
    file: 'details.html',
    title: 'Sabías que PR — Servicios',
    description: 'Conoce todos los servicios y formatos que ofrece Sabías que PR: noticias, educación, comunidad y más.',
    heroH2: 'Nuestros Servicios',
    heroP: 'Todo lo que Sabías que PR tiene para ti: información, formación y comunidad.',
    mainContent: `
      <section class="box box-blog">
        <h2>Noticias con Contexto</h2>
        <p>No publicamos solo titulares. Cada noticia viene acompañada de contexto histórico, análisis crítico y fuentes verificables.</p>
        <ul>
          <li>Noticias internacionales relevantes para la vida cotidiana.</li>
          <li>Descubrimientos científicos y tecnológicos.</li>
          <li>Temas de política, economía y sociedad con perspectiva puertorriqueña.</li>
        </ul>
      </section>
      <section class="box box-blog">
        <h2>Educación y Rutas de Aprendizaje</h2>
        <ul>
          <li>Guías descargables en PDF para estudiantes y educadores.</li>
          <li>Rutas de estudio en historia, derechos humanos y tecnología.</li>
          <li>Próximamente: podcasts y videos educativos.</li>
        </ul>
      </section>
      <section class="box box-blog">
        <h2>Tienda Oficial</h2>
        <p>Apoya el proyecto llevando el mensaje contigo. Cada compra contribuye al sostenimiento del proyecto.</p>
        <p class="box-link"><a class="link-arrow" href="tienda.html">Ver la tienda →</a></p>
      </section>
      <section class="box box-blog">
        <h2>Boletín Informativo</h2>
        <p>Resumen semanal de noticias, nuevos recursos educativos y novedades del proyecto.</p>
        <form class="newsletter-form">
          <label for="srv-email" class="visually-hidden">Correo electrónico</label>
          <input id="srv-email" type="email" placeholder="tucorreo@example.com" required autocomplete="email">
            <input type="text" name="sitio_web" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button type="submit">Suscribirme</button>
        </form>
        <p class="newsletter-status" aria-live="polite"></p>
      </section>
      <section class="box box-blog">
        <h2>Colaboraciones</h2>
        <ul>
          <li>Investigadores, periodistas y educadores independientes.</li>
          <li>Organizaciones comunitarias y grupos de base.</li>
          <li>Artistas y creadores comprometidos con el cambio social.</li>
        </ul>
        <p class="box-link"><a class="link-arrow" href="contacto.html">Escríbenos para colaborar →</a></p>
      </section>
      <section class="box box-blog">
        <h2>Comunidad (Próximamente)</h2>
        <ul>
          <li>Foros de discusión por temas.</li>
          <li>Comentarios en artículos.</li>
          <li>Proyectos colaborativos de investigación comunitaria.</li>
        </ul>
      </section>`,
  },

  {
    file: 'privacidad.html',
    title: 'Sabías que PR — Política de Privacidad',
    description: 'Política de privacidad de Sabías que PR: qué datos recopilamos, para qué los usamos y tus derechos como usuario.',
    heroH2: 'Política de Privacidad',
    heroP: 'Cómo recopilamos, usamos y protegemos tu información.',
    heroButtons: `<a href="index.html" class="btn btn-alt">← Volver al inicio</a>`,
    hideRefs: true,
    mainContent: `
      <section class="box box-blog contact-box">
        <p><em>Última actualización: ${LEGAL_ACTUALIZADO}</em></p>

        <h2>1. Qué datos recopilamos</h2>
        <ul>
          <li><strong>Formulario de contacto:</strong> nombre, correo electrónico y mensaje, procesados por <a href="https://formspree.io" target="_blank" rel="noopener noreferrer">Formspree</a>.</li>
          <li><strong>Boletín / Newsletter:</strong> tu correo electrónico, gestionado por <a href="https://www.beehiiv.com" target="_blank" rel="noopener noreferrer">beehiiv</a>.</li>
          <li><strong>Cuenta de usuario (login):</strong> correo y contraseña (cifrada), gestionados por <a href="https://supabase.com" target="_blank" rel="noopener noreferrer">Supabase</a>.</li>
          <li><strong>Analítica de navegación:</strong> páginas visitadas, dispositivo y ubicación aproximada, mediante <a href="https://analytics.google.com" target="_blank" rel="noopener noreferrer">Google Analytics 4</a>.</li>
          <li><strong>Compras y apoyo voluntario:</strong> los pagos (tienda, apoyo mensual y apoyo único) los procesa directamente <a href="https://stripe.com" target="_blank" rel="noopener noreferrer">Stripe</a>; nosotros no almacenamos datos de tarjetas. Guardamos solo lo necesario para atenderte: tu correo, el identificador de cliente de Stripe y el estado de tu apoyo mensual (activo o cancelado).</li>
          <li><strong>Reconocimiento de colaboradores (opcional):</strong> si autorizas que aparezca tu nombre en el muro de agradecimiento, lo mostramos mientras tu apoyo mensual esté activo; puedes retirar tu autorización en Mi cuenta o escribiéndonos y lo quitamos.</li>
          <li><strong>Moderación y seguridad:</strong> si un mensaje se reporta o el sistema lo marca como riesgo, guardamos una copia del texto, su fecha y una huella digital, visibles solo para el administrador, entre 1 y 5 años según la gravedad (los reportes a NCMEC, 5 años). Para revisar un mensaje marcado usamos un servicio de inteligencia artificial (Anthropic).</li>
        </ul>

        <h2>2. Para qué usamos tus datos</h2>
        <ul>
          <li>Responder tus mensajes y solicitudes de colaboración.</li>
          <li>Enviarte el boletín informativo, solo si te suscribiste voluntariamente.</li>
          <li>Permitirte iniciar sesión y guardar tus preferencias.</li>
          <li>Entender cómo se usa el sitio para mejorarlo (analítica agregada, no identificable individualmente).</li>
          <li>Procesar compras en la tienda oficial.</li>
        </ul>

        <h2>3. Con quién compartimos datos</h2>
        <p>No vendemos tu información. Solo la compartimos con los proveedores de servicio mencionados arriba (Formspree, beehiiv, Supabase, Google Analytics, Stripe), únicamente para cumplir la función por la que los usas.</p>

        <h2>4. Cookies</h2>
        <p>Usamos almacenamiento local del navegador (localStorage) para recordar tu preferencia de modo oscuro/claro, y cookies de Google Analytics para estadísticas de visitas.</p>

        <h2>5. Tus derechos</h2>
        <p>Puedes solicitar acceso, corrección o eliminación de tus datos personales, así como darte de baja del boletín en cualquier momento (enlace de baja incluido en cada correo). Escríbenos a <a href="mailto:${SITE.email}">${SITE.email}</a> para ejercer estos derechos.</p>

        <h2>6. Contacto</h2>
        <p>Si tienes preguntas sobre esta política, escríbenos a <a href="mailto:${SITE.email}">${SITE.email}</a>.</p>
      </section>`,
  },

  {
    file: 'accesibilidad.html',
    title: 'Sabías que PR — Declaración de accesibilidad',
    description: 'Cómo Sabías que PR trabaja para que el sitio sea accesible, qué ayudas ofrece y cómo reportar un problema.',
    heroH2: 'Declaración de accesibilidad',
    heroP: 'Queremos que todas las personas puedan leer, entender y usar este sitio.',
    heroButtons: `<a href="index.html" class="btn btn-alt">← Volver al inicio</a>`,
    hideRefs: true,
    mainContent: `
      <section class="box box-blog contact-box">
        <p><em>Última actualización: ${ACCESIBILIDAD_ACTUALIZADO}</em></p>

        <h2>1. Nuestro compromiso</h2>
        <p>Sabías que PR quiere ser un sitio que cualquier persona pueda usar, con o sin discapacidad, con cualquier aparato y con cualquier ayuda técnica. La accesibilidad no es un adorno: es parte de cómo se construye el sitio.</p>

        <h2>2. Estándar que seguimos</h2>
        <p>Trabajamos para cumplir las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2, nivel AA, del Consorcio W3C. Es un objetivo en el que seguimos trabajando: todavía no podemos afirmar que cada página cumpla cada punto del estándar.</p>

        <h2>3. Ayudas que ofrece el sitio hoy</h2>
        <ul>
          <li>Un panel de accesibilidad (botón «Accesibilidad», abajo a la izquierda en todas las páginas) para cambiar el tamaño del texto, el contraste, la fuente y el espaciado, subrayar los enlaces, pausar animaciones, usar un cursor grande, activar la lectura sencilla y una regla de lectura.</li>
          <li>Lectura en voz alta de la página, con la voz integrada en tu navegador. Funciona en tu aparato y no se envía nada a ningún servidor.</li>
          <li>Todo el sitio se puede usar solo con el teclado, con un enlace para saltar al contenido principal.</li>
          <li>Textos alternativos en las imágenes y etiquetas para lectores de pantalla (NVDA, JAWS, VoiceOver, TalkBack).</li>
          <li>Modo oscuro y respeto a las preferencias de tu aparato (reducir movimiento, alto contraste).</li>
          <li>Sitio disponible en español e inglés.</li>
        </ul>

        <h2>4. Lo que todavía estamos mejorando</h2>
        <ul>
          <li>Subtítulos y transcripciones escritas para todos los videos y audios.</li>
          <li>Pruebas continuas con lectores de pantalla y con personas usuarias.</li>
          <li>Revisión de los documentos descargables (PDF) para que sean accesibles.</li>
        </ul>

        <h2>5. Si encuentras un problema</h2>
        <p>Si algo no te funciona, cuéntanos. Escríbenos a <a href="mailto:contacto@sabiasquepr.com">contacto@sabiasquepr.com</a> y dinos qué página, qué intentabas hacer y qué ayuda técnica usas. Si lo prefieres, también puedes pedir el contenido en otro formato. Respondemos en un plazo de 5 días laborables y trabajamos para arreglarlo lo antes posible.</p>

        <h2>6. Aviso</h2>
        <p>Esta declaración describe nuestro esfuerzo actual y se actualiza cuando mejoramos el sitio. No sustituye el asesoramiento legal.</p>
      </section>`
  },

  {
    file: 'terminos.html',
    title: 'Sabías que PR — Términos y Condiciones',
    description: 'Términos y condiciones de uso del sitio Sabías que PR.',
    heroH2: 'Términos y Condiciones',
    heroP: 'Reglas de uso del sitio y de la tienda oficial.',
    heroButtons: `<a href="index.html" class="btn btn-alt">← Volver al inicio</a>`,
    hideRefs: true,
    mainContent: `
      <section class="box box-blog contact-box">
        <p><em>Última actualización: ${LEGAL_ACTUALIZADO}</em></p>

        <h2>1. Aceptación de los términos</h2>
        <p>Al usar este sitio aceptas estos términos. Si no estás de acuerdo, te pedimos no utilizar el sitio.</p>

        <h2>2. Uso del contenido</h2>
        <p>Los artículos, imágenes y análisis publicados son propiedad de Sabías que PR o de sus fuentes originales (NASA, Reuters y otras fuentes públicas citadas). Parte del código y las imágenes del sitio fueron generados con asistencia de Inteligencia Artificial. Puedes compartir enlaces a nuestro contenido, pero no reproducirlo comercialmente sin permiso escrito.</p>

        <h2>3. Cuentas de usuario</h2>
        <p>Eres responsable de mantener la confidencialidad de tu contraseña y de toda actividad realizada en tu cuenta.</p>

        <h2>4. Tienda y pagos</h2>
        <p>Los pagos de la tienda y los aportes de apoyo se procesan a través de Stripe. Los precios están en dólares estadounidenses. Para reclamos, cambios o reembolsos, escríbenos a <a href="mailto:${SITE.email}">${SITE.email}</a>.</p>

        <h2>5. Apoyo voluntario al canal</h2>
        <p>Puedes apoyar a Sabías que PR con aportaciones voluntarias, mensuales o únicas, procesadas por Stripe. Solo pueden aportar personas mayores de 18 años. Las aportaciones no son donaciones deducibles de impuestos y no crean ningún derecho de propiedad, participación ni reembolso sobre el proyecto. El apoyo mensual otorga la insignia "Colaborador" y un límite ampliado de 1000 palabras en tus publicaciones del foro mientras el apoyo esté activo; el apoyo único no otorga beneficios. Puedes cancelar el apoyo mensual en cualquier momento; los cargos ya procesados no son reembolsables, salvo error nuestro o cargo no autorizado. Podemos modificar o retirar estos beneficios avisándolo en el sitio.</p>

        <h2>6. Conducta del usuario</h2>
        <p>No está permitido usar el sitio para difundir contenido difamatorio, ilegal o que infrinja derechos de terceros.</p>
        <p>Reglas de la comunidad: respetamos la libre expresión, incluidas las opiniones críticas o incómodas sobre ideas, instituciones o grupos. No se permite amenazar a una persona concreta, acosarla ni contactar a menores con intención de hacerles daño.</p>
        <p>Moderación: si un mensaje parece una amenaza directa o pone en riesgo a alguien, podemos ocultarlo (no lo borramos), suspender la cuenta de quien lo escribió mientras lo revisamos y, para proteger a la persona amenazada, restringir temporalmente su cuenta (puede leer y reportar, pero no publicar). Una persona revisa cada caso; las herramientas automáticas ayudan a detectar y pueden equivocarse.</p>
        <p>Apelaciones: si crees que hubo un error, escríbenos a <a href="mailto:${SITE.email}">${SITE.email}</a> con el asunto «Apelación» y cuéntanos qué pasó. Revisamos cada apelación y te respondemos por correo.</p>
        <p>Seguridad de menores: para publicar en el sitio hay que tener 13 años o más. Si alguien reporta o descubrimos material de explotación sexual infantil, lo reportamos al Centro Nacional para Niños Desaparecidos y Explotados (NCMEC), como exige la ley de Estados Unidos.</p>

        <h2>7. Limitación de responsabilidad</h2>
        <p>El contenido informativo se ofrece "tal cual", con fines educativos y de divulgación. Sabías que PR no garantiza la exactitud absoluta de análisis u opiniones y no se hace responsable por decisiones tomadas con base en el contenido del sitio.</p>

        <h2>8. Cambios a estos términos</h2>
        <p>Podemos actualizar estos términos ocasionalmente. La fecha de "última actualización" indica la versión vigente.</p>

        <h2>9. Ley aplicable</h2>
        <p>Estos términos se rigen por las leyes de Puerto Rico.</p>
      </section>`,
  },

  {
    file: '404.html',
    title: 'Sabías que PR — Página no encontrada',
    description: 'La página que buscas no existe. Explora el resto del sitio.',
    heroH2: '¡Oops! Página no encontrada',
    heroP: 'La URL que buscas no existe o fue movida.',
    heroButtons: `<a href="index.html" class="btn btn-alt">← Volver al inicio</a>`,
    mainContent: `
      <section class="box box-blog error-page">
        <h2>Error 404</h2>
        <img class="error-mark" src="images/Coqui-sm.webp" alt="" width="96" height="96">
        <p>No encontramos lo que buscabas. El coquí tampoco lo vio por aquí.</p>
        <p class="box-link">
          <a class="link-arrow" href="index.html">← Regresar al inicio</a>
          &nbsp;·&nbsp;
          <a class="link-arrow" href="contacto.html">Reportar enlace roto</a>
        </p>
      </section>`,
    hideRefs: true,
  },
];

// ── GENERACIÓN DE SITEMAP.XML ───────────────────────────────

function generateSitemap() {
  const today = new Date().toISOString().split('T')[0];
  // 404, admin y la plantilla de artículo (necesita ?id=) no van en el sitemap
  const urls = PAGES.filter(p => !['404.html', 'admin.html', 'articulo.html', 'recurso.html', 'reset-password.html'].includes(p.file)).map(p => `  <url>
    <loc>${SITE.url}/${p.file}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.file === 'index.html' ? 'daily' : 'weekly'}</changefreq>
    <priority>${p.file === 'index.html' ? '1.0' : '0.8'}</priority>
  </url>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

// ── MANIFIESTO DE IMÁGENES ───────────────────────────────────
// Lista todo lo que hay en images/ (incluidas fotos que ya no se usan en
// ningún producto/categoría) para el selector visual del panel de admin
// (ac-elegir-imagen). Se regenera en cada build — cualquier imagen nueva
// que se agregue a la carpeta aparece sola la próxima vez que se corra
// `node build.js`. El picker solo puede elegir entre lo que ya está aquí;
// que esas imágenes sean originales o libres de derechos sigue siendo
// responsabilidad manual de quien las agrega a la carpeta.
const path = require('path');
function generateImagesManifest() {
  const exts = new Set(['.webp', '.png', '.jpg', '.jpeg', '.svg', '.gif']);
  const files = fs.readdirSync('images')
    .filter(f => exts.has(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map(f => `images/${f}`);
  return JSON.stringify(files, null, 2);
}

// ── ROBOTS.TXT ──────────────────────────────────────────────

const ROBOTS = `User-agent: *
Allow: /
Disallow: /_content/
Disallow: /node_modules/
Disallow: /admin.html

Sitemap: ${SITE.url}/sitemap.xml
`;

// ── EJECUCIÓN ───────────────────────────────────────────────

console.log('\n🔨 Sabías que PR — Build v2 iniciado\n');

PAGES.forEach(page => {
  fs.writeFileSync(page.file, buildPage(page), 'utf8');
  console.log(`  ✓ ${page.file}`);
});

fs.writeFileSync('sitemap.xml', generateSitemap(), 'utf8');
console.log('  ✓ sitemap.xml');

fs.writeFileSync('robots.txt', ROBOTS, 'utf8');
console.log('  ✓ robots.txt');

fs.writeFileSync('images-manifest.json', generateImagesManifest(), 'utf8');
console.log('  ✓ images-manifest.json');

// ── CABECERAS DE SEGURIDAD (_headers) ───────────────────────
// AUDITORIA-SEGURIDAD.md, debilidades #3 y #13. Antes vivian en netlify.toml
// con `script-src 'unsafe-inline'`. Ahora se GENERAN aqui en cada build, para
// poder calcular el hash SHA-256 de cada script en linea tal como quedo en el
// HTML y permitir SOLO esos: un script inyectado por un atacante (XSS) ya no
// se ejecutaria aunque lograra meterse en la pagina. Si algun dia cambia el
// texto de un script en linea (ej. I18N_VERSION en SITE_CONFIG), el hash se
// recalcula solo -- no hay nada que actualizar a mano. Hoy hay 5 scripts en
// linea distintos, iguales en las 16 paginas; si algun dia hubiera mas de 12
// el build FALLA a proposito (casi seguro es contenido que varia por pagina y
// llenaria el CSP de hashes; mejor un deploy fallido, que sigue sirviendo la
// version anterior, que revisarlo despues).
//
// 'unsafe-inline' sigue SOLO en style-src-attr (atributos style="..."): hay ~58
// en el HTML y el riesgo de un estilo en linea es muy inferior al de un script;
// las etiquetas <style> y las hojas externas siguen restringidas a 'self' y
// Google Fonts. Los manejadores onclick="..." ya no existen (el carrito usa
// data-cart-action + un listener delegado en script.js), por eso
// script-src-attr 'none' no rompe nada.
//
// Dominios permitidos (verificados leyendo el codigo real, no adivinados):
// - challenges.cloudflare.com: Turnstile (script + iframe del reto)
// - googletagmanager.com / google-analytics.com / analytics.google.com: GA4
// - fonts.googleapis.com / fonts.gstatic.com: Google Fonts
// - ldhlayiblphzyvakliaz.supabase.co: Supabase (auth + datos)
// - sabiasquepr-backend-uufz.onrender.com: la API propia
// - www.youtube.com: reproductor embebido + oEmbed del admin
// - www.googleapis.com: YouTube Data API (selector de canal del admin)
// - formspree.io: el formulario de contacto envia ahi con fetch (connect-src; sin esto el
//   navegador bloquea el envio y la pagina dice "Sin conexion") y, como respaldo sin JS,
//   con el formulario normal (form-action)
// - api.pwnedpasswords.com: chequeo de contrasenas filtradas (HIBP, k-anonymity;
//   solo se manda un prefijo de 5 caracteres del hash, nunca la contrasena)
// - cdn.jsdelivr.net: YA NO se usa (el cliente de Supabase se sirve desde
//   vendor/supabase-js.js, ver tools/vendor). Se quito del CSP el 2026-10-02.
// beehiiv no necesita dominio aqui: la suscripcion pasa por nuestro backend.
function generarHeaders() {
  const crypto = require('crypto');
  const hashes = new Set();
  for (const page of PAGES) {
    const html = fs.readFileSync(page.file, 'utf8');
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      const [, attrs, cuerpo] = m;
      if (/\bsrc\s*=/.test(attrs) || /application\/ld\+json/.test(attrs)) continue; // externos y JSON-LD no cuentan
      hashes.add(`'sha256-${crypto.createHash('sha256').update(cuerpo, 'utf8').digest('base64')}'`);
    }
  }
  if (hashes.size > 12) {
    throw new Error(`CSP: ${hashes.size} scripts en linea distintos (esperados <= 12). Revisa si algun script en linea ahora varia por pagina.`);
  }
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${[...hashes].sort().join(' ')} https://challenges.cloudflare.com https://www.googletagmanager.com`,
    "script-src-attr 'none'",
    "style-src 'self' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://ldhlayiblphzyvakliaz.supabase.co https://sabiasquepr-backend-uufz.onrender.com https://www.google-analytics.com https://analytics.google.com https://www.googletagmanager.com https://www.youtube.com https://www.googleapis.com https://api.pwnedpasswords.com https://formspree.io",
    "frame-src 'self' https://www.youtube.com https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://formspree.io",
  ].join('; ');
  const contenido = `/*
  Content-Security-Policy: ${csp}
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=63072000; includeSubDomains; preload

/semana/*
  ! Content-Security-Policy
  ! X-Frame-Options
  Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; sandbox allow-scripts
  X-Frame-Options: SAMEORIGIN
  X-Robots-Tag: noindex
`;
  return { contenido, hashes: hashes.size };
}

const headersGenerados = generarHeaders();
fs.writeFileSync('_headers', headersGenerados.contenido, 'utf8');
console.log(`  ✓ _headers (CSP con ${headersGenerados.hashes} scripts en línea permitidos por hash)`);

console.log(`\n✅ Build completo — ${PAGES.length} páginas generadas.`);
console.log('   Configurar en SITE: formspreeId · ga4Id · supabaseUrl · supabaseKey\n');
