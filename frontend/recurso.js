// ============================================================
// recurso.js — Sabías que PR · Detalle de un contenido (video/ensayo/noticia/lectura corta)
// ============================================================
// Lee ?id=... de la URL, pide GET /api/contenidos/:id y lo pinta.
// Si es video, embebe el reproductor arriba del texto en vez de una imagen.
// Requiere editorial.js (window.SQPR).
// ============================================================

(function () {
  const cfg = window.SITE_CONFIG || {};
  const API_URL = cfg.apiUrl || 'http://localhost:3000';
  const SITE_NAME = 'Sabías que PR';
  const SLOW_MS = 6000;
  const S = window.SQPR;

  const FORMATO_LABEL = {
    video: 'Video',
    audio: 'Audio',
    foto: 'Foto',
    ensayo: 'Ensayo',
    noticia: 'Noticia',
    lectura_corta: 'Lectura corta',
  };
  const SECCION_LABEL = {
    'revolucion-humana': 'Revolución Humana',
    'educacion': 'Educación',
    'noticias': 'Noticias',
    'verificador': 'Verificador',
  };
  const SECCION_HREF = {
    'revolucion-humana': 'revolucion-humana.html',
    'educacion': 'educacion.html',
    'noticias': 'noticias.html',
    'verificador': 'verificador.html',
  };

  document.addEventListener('DOMContentLoaded', load);

  async function load() {
    const root = document.getElementById('recurso');
    if (!root) return;
    const id = new URLSearchParams(location.search).get('id');
    if (!id) return showError(root, 'No encontramos este contenido.');

    const slowTimer = setTimeout(() => {
      const st = document.getElementById('recurso-state');
      if (st) st.textContent = 'Cargando… el servidor puede tardar unos segundos en despertar.';
    }, SLOW_MS);

    try {
      const res = await fetch(S.withLang(API_URL + '/api/contenidos/' + encodeURIComponent(id)));
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) return showError(root, 'No encontramos este contenido.');
      if (!res.ok) throw new Error(data.error || 'Error ' + res.status);
      render(root, data.contenido);
    } catch (err) {
      showError(root, 'No se pudo cargar el contenido: ' + err.message);
    } finally {
      clearTimeout(slowTimer);
      root.setAttribute('aria-busy', 'false');
    }
  }

  function showError(root, msg) {
    root.innerHTML = '<div class="article-state">' + S.escapeHtml(msg)
      + '<br><br><a class="btn" href="index.html">Volver al inicio</a></div>';
  }

  function render(root, item) {
    const seccionHref = SECCION_HREF[item.seccion] || 'index.html';
    const seccionLabel = SECCION_LABEL[item.seccion] || item.seccion;
    const categoriaLabel = (S.CATEGORIAS && S.CATEGORIAS[item.categoria]) || item.categoria;
    const subformatoLabel = item.subformato && S.SUBFORMATO_LABEL && S.SUBFORMATO_LABEL[item.subformato];
    const formatoLabel = (FORMATO_LABEL[item.tipo_formato] || item.tipo_formato) + (subformatoLabel ? ' · ' + subformatoLabel : '');
    const iaBadge = S.iaBadgesHtml(item);

    const avisoIdioma = item.sin_traduccion
      ? '<p class="idioma-aviso">Este contenido todavía no está traducido al inglés — se muestra en español.</p>'
      : '';

    // Accesibilidad: los videos de YouTube arrancan con los subtitulos puestos, en el idioma de quien lee.
    function urlConSubtitulos(u) {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(u) || u.indexOf('?') !== -1) return u;
      return u + '?cc_load_policy=1&hl=' + (window.SQPR_LANG === 'en' ? 'en' : 'es') + '&cc_lang_pref=' + (window.SQPR_LANG === 'en' ? 'en' : 'es');
    }
    const media = item.tipo_formato === 'video' && item.url_media
      ? '<figure class="article-figure"><div class="video-embed">'
        + '<iframe src="' + S.escapeHtml(urlConSubtitulos(item.url_media)) + '" title="' + S.escapeHtml(item.titulo) + '"'
        + ' allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>'
        + (item.portada_alt ? '<figcaption>' + S.escapeHtml(item.portada_alt) + '</figcaption>' : '') + '</figure>'
      : (item.url_portada
        ? '<figure class="article-figure"><img src="' + S.escapeHtml(item.url_portada) + '" alt="' + S.escapeHtml(item.portada_alt || '') + '" width="1200" height="675" fetchpriority="high"></figure>'
        : '');

    // El audio conserva la imagen de portada arriba (rama "media" de arriba)
    // y agrega el reproductor de ancho completo aparte, en vez de forzarlo
    // dentro de la caja 16:9 de .video-embed (pensada para iframes de video).
    const audioEmbed = item.tipo_formato === 'audio' && item.url_media
      ? '<div class="audio-embed"><audio controls src="' + S.escapeHtml(item.url_media) + '">'
        + (item.subtitulos_url ? '<track kind="captions" srclang="' + (item.idioma_original === 'en' ? 'en' : 'es') + '" label="' + (item.idioma_original === 'en' ? 'English' : 'Español') + '" src="' + S.escapeHtml(item.subtitulos_url) + '" default>' : '')
        + '</audio></div>'
      : '';

    // Texto equivalente del video o audio (WCAG 1.2.1-1.2.3): transcripcion desplegable, o un aviso honesto si todavia no existe.
    const esMedia = (item.tipo_formato === 'video' || item.tipo_formato === 'audio') && item.url_media;
    const transcripcion = esMedia && item.transcripcion
      ? '<details class="transcripcion"><summary>Transcripción de este ' + (item.tipo_formato === 'audio' ? 'audio' : 'video') + '</summary><div class="transcripcion-texto">'
        + item.transcripcion.split(/\n{2,}/).map((p) => '<p>' + S.escapeHtml(p.trim()).replace(/\n/g, '<br>') + '</p>').join('') + '</div></details>'
      : (esMedia ? '<p class="transcripcion-aviso">La transcripción escrita de este ' + (item.tipo_formato === 'audio' ? 'audio' : 'video') + ' está en preparación. Si la necesitas ya, escríbenos a <a href="mailto:contacto@sabiasquepr.com">contacto@sabiasquepr.com</a> y la priorizamos.</p>' : '');

    // Gráficas interactivas (2026-11-25): un párrafo «[[grafica {…json…}]]» se dibuja con grafica.js (sin librerías).
    const graficas = [];
    const cuerpoTexto = item.cuerpo
      ? item.cuerpo.split(/\n{2,}/).map(function (raw) {
        const t = raw.trim();
        const g = t.match(/^\[\[grafica\s+([\s\S]+)\]\]$/);
        if (g) {
          try { const spec = JSON.parse(g[1]); if (spec && Array.isArray(spec.series)) { graficas.push(spec); return '<div class="grafica-slot" data-i="' + (graficas.length - 1) + '"></div>'; } } catch (e) { /* bloque mal formado: se omite */ }
          return '';
        }
        const p = S.sanitizeHtml(raw);
        // Ensayos (2026-11-24): «## Subtítulo» = encabezado; bloque de líneas «- …» = lista (p. ej. Fuentes). Lo demás, párrafo.
        const tt = p.trim();
        if (/^## /.test(tt)) return '<h2 class="article-h2">' + tt.slice(3) + '</h2>';
        const lineas = tt.split(/\n/);
        if (lineas.every(function (l) { return /^- /.test(l.trim()); })) return '<ul class="article-lista">' + lineas.map(function (l) { return '<li>' + l.trim().slice(2) + '</li>'; }).join('') + '</ul>';
        return '<p>' + p + '</p>';
      }).join('')
      : '<p>' + S.escapeHtml(item.subtitulo_resumen) + '</p>';

    // Muro de pago: el backend ya trunco cuerpo/anulo url_media si
    // item.bloqueado -- aqui solo se agrega la presentacion visual
    // (vista previa cortada + degradado + CTA), nunca se decide el acceso.
    const cuerpo = item.bloqueado
      ? '<div class="article-body paywall-teaser">' + cuerpoTexto + '<div class="paywall-fade"></div></div>'
        + '<div class="paywall-cta">'
        + '<p>Este contenido es para quienes apoyan el canal. Apoya cada mes para seguir leyendo/viendo completo.</p>'
        + '<a href="premium.html" class="btn btn-premium">Apoya el canal →</a>'
        + '</div>'
      : '<div class="article-body">' + cuerpoTexto + '</div>';

    const sourceUrl = S.safeUrl(item.fuente_url);
    const fuente = item.fuente_texto
      ? '<p class="article-source">Fuente: '
        + (sourceUrl ? '<a href="' + S.escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + S.escapeHtml(item.fuente_texto) + '</a>' : S.escapeHtml(item.fuente_texto))
        + '</p>'
      : '';
    const citaTexto = (item.cita_estilo && !item.cita_sin_fuente_externa && S.formatCitation)
      ? S.formatCitation(item.cita_estilo, {
          autor: item.cita_autor,
          anio: item.cita_anio,
          tituloOriginal: item.cita_titulo_original,
          publicacion: item.fuente_texto,
          url: item.fuente_url,
          fechaAcceso: item.cita_fecha_acceso,
        })
      : '';
    const cita = citaTexto ? '<p class="article-citation">Cómo citar esta fuente: <em>' + S.escapeHtml(citaTexto) + '</em></p>' : '';
    const autor = item.autor ? '<p class="article-meta article-author">Por ' + S.escapeHtml(item.autor) + '</p>' : '';

    root.innerHTML =
      '<header class="article-head">'
      + '<p class="eyebrow-trail"><a class="eyebrow" href="' + seccionHref + '">' + S.escapeHtml(seccionLabel) + '</a>'
      + ' <span aria-hidden="true">·</span> <span class="eyebrow">' + S.escapeHtml(formatoLabel) + '</span>'
      + ' <span aria-hidden="true">·</span> <span class="eyebrow">' + S.escapeHtml(categoriaLabel) + '</span></p>'
      + '<h1 class="article-title">' + S.escapeHtml(item.titulo) + '</h1>'
      + '<p class="article-meta">' + S.escapeHtml(String(item.fecha_publicacion).slice(0, 10)) + ' · ' + (item.duracion_min || 1) + (item.tipo_formato === 'video' ? ' min de video' : item.tipo_formato === 'audio' ? ' min de audio' : ' min de lectura') + '</p>'
      + autor
      + (S.casillasBadgesHtml ? S.casillasBadgesHtml(item) : '')
      + iaBadge
      + '</header>'
      + avisoIdioma
      + media
      + audioEmbed
      + transcripcion
      + cuerpo
      + fuente
      + S.otrasFuentesHtml(item.fuentes)
      + cita;

    Array.prototype.forEach.call(root.querySelectorAll('.grafica-slot'), function (slot) {
      const spec = graficas[Number(slot.getAttribute('data-i'))];
      if (spec && window.SQPR_GRAFICA) slot.replaceWith(window.SQPR_GRAFICA.render(spec));
    });

    root.insertAdjacentHTML('afterend', '<div id="recurso-comentarios"></div>');

    updateMeta(item);
    document.title = item.titulo + ' — ' + SITE_NAME;
    const h1Provisional = document.getElementById('titulo-pagina');   // el título real del recurso pasa a ser el único h1
    if (h1Provisional && h1Provisional.parentNode) h1Provisional.parentNode.remove();
    window.SQPR.initComentarios?.({ tipo: 'contenido', itemId: item.id, containerId: 'recurso-comentarios' });
  }

  function setMeta(selector, attr, value) {
    let el = document.head.querySelector(selector);
    if (!el) {
      el = document.createElement(selector.startsWith('link') ? 'link' : 'meta');
      const m = selector.match(/\[(.+?)="(.+?)"\]/);
      if (m) el.setAttribute(m[1], m[2]);
      document.head.appendChild(el);
    }
    el.setAttribute(attr, value);
  }

  function updateMeta(item) {
    const url = location.origin + location.pathname + '?id=' + encodeURIComponent(item.id);
    const description = item.subtitulo_resumen;
    const image = item.url_portada ? new URL(item.url_portada, location.href).href : '';
    setMeta('meta[name="description"]', 'content', description);
    setMeta('link[rel="canonical"]', 'href', url);
    setMeta('meta[property="og:type"]', 'content', 'article');
    setMeta('meta[property="og:title"]', 'content', item.titulo);
    setMeta('meta[property="og:description"]', 'content', description);
    setMeta('meta[property="og:url"]', 'content', url);
    setMeta('meta[name="twitter:title"]', 'content', item.titulo);
    setMeta('meta[name="twitter:description"]', 'content', description);
    if (image) {
      setMeta('meta[property="og:image"]', 'content', image);
      setMeta('meta[name="twitter:image"]', 'content', image);
    }
  }
})();
