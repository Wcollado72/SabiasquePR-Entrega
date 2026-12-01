// ============================================================
// debate.js — Sabías que PR · Debate semanal 18+ (Corrupción Humana / Ilógica Humana)
// ============================================================
// Motor de discusión embebido dentro de una sub-sección de Revolución
// Humana (no es su propia página, a diferencia del extinto Foro general).
// Reutiliza el mismo backend CRUD+JWT de siempre (backend/src/routes/foro.js)
// ahora acotado por subseccion, con limites de palabras por rol y un
// interstitial 18+ obligatorio antes de leer o escribir.
// Mismo patrón getToken/apiFetch duplicado que ya es el estándar del sitio
// (ver foro.js, comentarios.js).
// ============================================================

(function () {
  const cfg = window.SITE_CONFIG || {};
  const API_URL = cfg.apiUrl || 'http://localhost:3000';
  const TURNSTILE_SITE_KEY = cfg.turnstileSiteKey || '';
  const isSupabaseConfigured = cfg.supabaseUrl && !cfg.supabaseUrl.includes('YOUR_SUPABASE');
  let supabase = null;
  let currentUser = null;
  let currentUserRol = 'usuario';
  let currentUserEdadConfirmada = false;

  // Politica confirmada 2026-09-27: 200 palabras para cuentas regulares,
  // 1000 para premium/admin -- aplica igual en todas las sub-secciones.
  const WORD_LIMITS = { usuario: 200, premium: 1000, admin: 1000 };
  function countWords(text) {
    return (text || '').trim().split(/\s+/).filter(Boolean).length;
  }

  const ENFOQUE_LABEL = {
    institucional: 'Institucional', individual: 'Individual (Humanos Inhumanos)',
    'puerto-rico': 'Puerto Rico', 'estados-unidos': 'Estados Unidos',
    hispanoamerica: 'Hispanoamérica', internacionales: 'Internacionales',
  };
  // Politica de edad por seccion fijada 2026-09-27: solo Corrupcion Humana
  // e Ilogica Humana son 18+ (piden el interstitial). Nuevos Humanos y
  // Logica Humana son audiencia general y no lo necesitan.
  const SUBSECCIONES_18_MAS = ['corrupcion-humana', 'ilogica-humana'];
  // (El select "Enfoque" del formulario de nueva publicacion se quito 2026-10-03: la region ahora la
  // asigna el admin al crear contenido, y ENFOQUE_LABEL solo sirve para mostrar la etiqueta de las
  // publicaciones que ya la tienen.)

  const DISCLAIMER_HTML = `
    <div class="debate-disclaimer box box-blog">
      <h3>⚠️ Sección para mayores de 18 años</h3>
      <p>Esta sección trata temas fuertes de la conducta y el pensamiento humano — corrupción, decisiones ilógicas, fallos institucionales y personales — con un enfoque de moderación mínima. La base de esta sección es la libertad de expresión: no se censura una opinión por ser incómoda o impopular.</p>
      <p>Legalmente, lo que protege a este sitio de responsabilidad por lo que publican los usuarios es la <strong>Sección 230 de la Communications Decency Act</strong> de EE. UU. — no significa que "todo vale": casos extremos (amenazas de daño corporal u otro contenido ilegal similar) se reportan y se revisan.</p>
      <p>Al continuar, confirmas bajo tu propia responsabilidad que eres mayor de 18 años. No se realiza ninguna verificación de identidad — esta responsabilidad es tuya.</p>
      <label class="admin-checkbox"><input type="checkbox" id="debate-confirmar-edad-check"> Confirmo que soy mayor de 18 años y acepto los términos de esta sección.</label>
      <button type="button" id="debate-confirmar-edad-btn" class="btn btn-alt" disabled>Entrar</button>
    </div>`;

  async function waitForSharedSupabase(timeoutMs = 1500, intervalMs = 50) {
    return new Promise((resolve) => {
      const start = Date.now();
      (function check() {
        if (window.supabase) return resolve(window.supabase);
        if (Date.now() - start >= timeoutMs) return resolve(null);
        setTimeout(check, intervalMs);
      })();
    });
  }

  async function getToken() {
    if (!supabase) return null;
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || null;
  }

  async function apiFetch(path, options = {}) {
    const token = await getToken();
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(API_URL + path, Object.assign({}, options, { headers }));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  function setStatus(el, type, msg) {
    if (!el) return;
    el.textContent = msg;
    el.className = 'form-status ' + type;
  }

  // Traduce un texto armado en JS (lo estatico del HTML ya lo traduce i18n.js solo).
  function tr(texto) {
    return window.SQPR && window.SQPR.t ? window.SQPR.t(texto) : texto;
  }

  // INICIO edicion-debate
  // Datos que se reenvian al editar una publicacion: la API (PATCH) reemplaza todos los campos, asi que se
  // devuelven los que no se editan; el administrador conserva ademas "destacado" y el tema.
  function datosEdicionPost(post, titulo, cuerpo, esAdmin) {
    const datos = { titulo: titulo.trim(), cuerpo: cuerpo.trim(), subseccion: post.subseccion };
    if (post.enfoque) datos.enfoque = post.enfoque;
    if (post.enlace_media) { datos.enlaceMedia = post.enlace_media; datos.enlaceMediaTipo = post.enlace_media_tipo; }
    if (esAdmin) {
      datos.destacado = Boolean(post.destacado);
      if (post.tema_contenido_id) datos.temaContenidoId = post.tema_contenido_id;
    }
    return datos;
  }
  // FIN edicion-debate

  // El cuadro para reportar vive en reporte.js (lo comparten el debate y los comentarios de articulos).
  function pedirMotivoReporte() {
    return window.SQPR.pedirMotivoReporte();
  }

  // Widgets de Cloudflare Turnstile por id de contenedor -- se guarda el
  // widgetId que devuelve turnstile.render() para poder leer el token y
  // reiniciarlo despues de cada envio (un token solo sirve una vez).
  const turnstileWidgets = {};
  function renderTurnstile(containerId) {
    if (!TURNSTILE_SITE_KEY) return;
    const el = document.getElementById(containerId);
    if (!el) return;
    const intentar = () => {
      if (!window.turnstile) { setTimeout(intentar, 200); return; }
      turnstileWidgets[containerId] = window.turnstile.render('#' + containerId, { sitekey: TURNSTILE_SITE_KEY });
    };
    intentar();
  }
  function turnstileToken(containerId) {
    if (!TURNSTILE_SITE_KEY || !window.turnstile) return '';
    const widgetId = turnstileWidgets[containerId];
    return widgetId !== undefined ? (window.turnstile.getResponse(widgetId) || '') : '';
  }
  function turnstileReset(containerId) {
    const widgetId = turnstileWidgets[containerId];
    if (window.turnstile && widgetId !== undefined) window.turnstile.reset(widgetId);
  }

  function formatDate(iso) {
    try { return new Date(iso).toLocaleDateString(window.SQPR_LOCALE || 'es-PR', { year: 'numeric', month: 'short', day: 'numeric' }); }
    catch { return iso; }
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str ?? '';
    return d.innerHTML;
  }

  // Una sola clave compartida entre TODAS las secciones 18+ (no una por
  // sub-seccion) -- confirmar la edad es un hecho sobre la persona, no
  // sobre el contenido que esta viendo (mismo criterio que edad_confirmada
  // en el perfil de un usuario con sesion). Pedido explicito 2026-09-27:
  // entrar a Corrupcion Humana ya desbloquea Ilogica Humana (y cualquier
  // otra seccion 18+ futura) sin volver a preguntar -- menos clics.
  function sessionEdadKey() {
    return 'sqpr_edad_confirmada_18mas';
  }

  // La confirmacion de edad sin cuenta vive en sessionStorage; si el navegador no deja usarlo (Safari con todas las
  // cookies bloqueadas lanza error), se recuerda en memoria mientras la pagina siga abierta.
  const edadEnMemoria = new Set();
  function edadDeSesionConfirmada() {
    try { if (sessionStorage.getItem(sessionEdadKey()) === '1') return true; } catch { /* sin almacenamiento */ }
    return edadEnMemoria.has(sessionEdadKey());
  }
  function confirmarEdadDeSesion() {
    edadEnMemoria.add(sessionEdadKey());
    try { sessionStorage.setItem(sessionEdadKey(), '1'); } catch { /* sin almacenamiento: queda en memoria */ }
  }

  // API pública: se llama desde revolucion-humana.html cuando la pestaña de
  // una sub-seccion con debate habilitado esta activa.
  async function initDebate({ subseccion, containerId }) {
    const root = document.getElementById(containerId);
    if (!root) return;

    if (isSupabaseConfigured) {
      try {
        const shared = await waitForSharedSupabase();
        supabase = shared || (await (async () => {
          const { createClient } = await import('./vendor/supabase-js.js');
          return createClient(cfg.supabaseUrl, cfg.supabaseKey);
        })());
        const { data: { session } } = await supabase.auth.getSession();
        currentUser = session?.user ?? null;
        if (currentUser) {
          try {
            const me = await apiFetch('/api/me');
            currentUserRol = me.user?.rol || 'usuario';
            currentUserEdadConfirmada = Boolean(me.user?.edad_confirmada);
          } catch { /* sesion invalida o backend caido -- se trata como anonimo */ }
        }
      } catch (err) {
        console.warn('[Debate] Supabase no disponible:', err.message);
      }
    }

    const requiereEdad = SUBSECCIONES_18_MAS.includes(subseccion);
    const edadConfirmada = !requiereEdad || (currentUser
      ? currentUserEdadConfirmada
      : edadDeSesionConfirmada());

    if (!edadConfirmada) {
      renderDisclaimer(root, subseccion, containerId);
      return;
    }

    renderDebate(root, subseccion);
  }

  function renderDisclaimer(root, subseccion, containerId) {
    root.innerHTML = DISCLAIMER_HTML;
    const check = document.getElementById('debate-confirmar-edad-check');
    const btn = document.getElementById('debate-confirmar-edad-btn');
    check.addEventListener('change', () => { btn.disabled = !check.checked; });
    btn.addEventListener('click', async () => {
      if (currentUser) {
        try {
          await apiFetch('/api/perfil/confirmar-edad', { method: 'POST' });
          currentUserEdadConfirmada = true;
        } catch (err) { alert('' + err.message); return; }
      } else {
        confirmarEdadDeSesion();
      }
      renderDebate(root, subseccion);
    });
  }

  // Imagen grande de cada sección 18+: solo se ve después de confirmar la edad (2026-11-25, William).  
  const IMAGEN_SECCION_18 = {
    'corrupcion-humana': { src: 'images/rh-corrupcion-policia.webp', alt: 'Ilustración oscura de la corrupción: un político obeso firma una orden sobre una montaña de dinero manchado de petróleo mientras policías antimotines golpean a manifestantes desarmados, jueces con los ojos vendados con billetes, un hospital abandonado y ciudadanos encadenados bajo un cielo rojo' },
    'ilogica-humana': { src: 'images/rh-ilogica-sociedad.webp', alt: 'Ilustración oscura de una sociedad enferma: un payaso gigante en un trono de fusiles, dinero y pantallas rotas adorado por una multitud arrodillada, gente absorta en sus celulares sobre un mar de basura y peces muertos, dos personas peleando por pan junto a un contenedor lleno, un río negro con personas en máscaras de gas y relojes derretidos bajo un cielo rojo' },
  };

  async function renderDebate(root, subseccion) {
    const img18 = IMAGEN_SECCION_18[subseccion];
    root.innerHTML = `
      ${img18 ? `<figure class="debate-hero"><img src="${img18.src}" alt="${img18.alt}" loading="lazy"></figure>` : ''}
      <div id="debate-form-box"></div>
      <p class="home-hint" id="debate-hint" aria-live="polite"></p>
      <div id="debate-list"></div>`;
    renderNewPostForm(root, subseccion);
    await loadPosts(root, subseccion);
  }

  function renderNewPostForm(root, subseccion) {
    const box = root.querySelector('#debate-form-box');
    if (!currentUser) {
      box.innerHTML = '<p class="foro-login-hint"><a href="#" class="login-modal-trigger">Inicia sesión</a> para participar en el debate.</p>';
      return;
    }
    const limit = WORD_LIMITS[currentUserRol] || WORD_LIMITS.usuario;
    const esPremium = currentUserRol === 'premium' || currentUserRol === 'admin';
    const esAdmin = currentUserRol === 'admin';
    box.innerHTML = `
      <section class="box box-blog contact-box">
        <h3>Nueva publicación</h3>
        <form id="debate-post-form">
          <div class="hp-field" aria-hidden="true">
            <label for="debate-sitio-web">Sitio web</label>
            <input type="text" id="debate-sitio-web" name="sitioWeb" tabindex="-1" autocomplete="off">
          </div>
          <label for="debate-titulo">Título</label>
          <input type="text" id="debate-titulo" required maxlength="140" placeholder="Ej.: tema de esta semana">
          <label for="debate-cuerpo">Tu opinión</label>
          <textarea id="debate-cuerpo" rows="5" required minlength="10"></textarea>
          <p id="debate-cuerpo-counter" class="foro-word-counter">0/${limit} palabras</p>
          ${esPremium ? `
          <label for="debate-enlace-media">Enlace multimedia (opcional — imagen, audio o video)</label>
          <input type="url" id="debate-enlace-media" placeholder="https://...">
          <select id="debate-enlace-media-tipo">
            <option value="">Tipo de enlace</option>
            <option value="imagen">Imagen</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
          </select>` : ''}
          ${esAdmin ? `
          <label class="admin-checkbox"><input type="checkbox" id="debate-destacado"> Fijar como tema oficial de la semana</label>
          <label for="debate-tema-contenido">ID del contenido relacionado (opcional)</label>
          <input type="text" id="debate-tema-contenido" placeholder="slug del contenido en Revolución Humana">` : ''}
          ${TURNSTILE_SITE_KEY ? '<div id="debate-turnstile" class="cf-turnstile-box"></div>' : ''}
          <button type="submit">Publicar</button>
          <p id="debate-form-status" class="form-status" aria-live="polite"></p>
        </form>
      </section>`;

    renderTurnstile('debate-turnstile');
    const cuerpoTa = document.getElementById('debate-cuerpo');
    const counter = document.getElementById('debate-cuerpo-counter');
    cuerpoTa.addEventListener('input', () => {
      const n = countWords(cuerpoTa.value);
      counter.textContent = `${n}/${limit} palabras`;
      counter.classList.toggle('over-limit', n > limit);
    });

    document.getElementById('debate-post-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('debate-form-status');
      const titulo = document.getElementById('debate-titulo').value.trim();
      const cuerpo = cuerpoTa.value.trim();
      const sitioWeb = document.getElementById('debate-sitio-web').value;
      // Sin `enfoque`: el campo se quito del formulario (2026-10-03, decision del usuario: el titulo ya
      // dice de que trata). El API sigue aceptandolo como opcional, asi que nada se rompe.
      const body = { titulo, cuerpo, subseccion, sitioWeb, turnstileToken: turnstileToken('debate-turnstile') };
      if (esPremium) {
        const enlaceMedia = document.getElementById('debate-enlace-media').value.trim();
        const enlaceMediaTipo = document.getElementById('debate-enlace-media-tipo').value;
        if (enlaceMedia) { body.enlaceMedia = enlaceMedia; body.enlaceMediaTipo = enlaceMediaTipo; }
      }
      if (esAdmin) {
        body.destacado = document.getElementById('debate-destacado').checked;
        const temaContenidoId = document.getElementById('debate-tema-contenido').value.trim();
        if (temaContenidoId) body.temaContenidoId = temaContenidoId;
      }
      if (TURNSTILE_SITE_KEY && !body.turnstileToken) {
        setStatus(statusEl, 'error', 'Completa la verificación antes de publicar.');
        return;
      }
      setStatus(statusEl, 'info', 'Publicando...');
      try {
        await apiFetch('/api/foro/posts', { method: 'POST', body: JSON.stringify(body) });
        document.getElementById('debate-post-form').reset();
        turnstileReset('debate-turnstile');
        setStatus(statusEl, 'ok', '¡Publicado!');
        await loadPosts(root, subseccion);
      } catch (err) {
        turnstileReset('debate-turnstile');
        setStatus(statusEl, 'error', '' + err.message);
      }
    });
  }

  async function loadPosts(root, subseccion) {
    const listEl = root.querySelector('#debate-list');
    const hint = root.querySelector('#debate-hint');
    listEl.innerHTML = '<p class="foro-loading">Cargando publicaciones...</p>';
    try {
      const data = await apiFetch(`/api/foro/posts?subseccion=${encodeURIComponent(subseccion)}`);
      listEl.innerHTML = data.posts.length
        ? data.posts.map((p) => postCardHtml(p)).join('')
        : '<p class="foro-empty">Aún no hay publicaciones esta semana. ¡Sé el primero!</p>';
      bindPostCards(root, subseccion);
    } catch (err) {
      listEl.innerHTML = `<p class="foro-error">${escapeHtml(err.message)}</p>`;
    } finally {
      if (hint) hint.textContent = '';
    }
  }

  function postCardHtml(p) {
    const media = p.enlace_media
      ? `<p class="foro-meta">📎 <a href="${escapeHtml(p.enlace_media)}" target="_blank" rel="noopener noreferrer">Enlace (${escapeHtml(p.enlace_media_tipo || 'media')})</a></p>`
      : '';
    return `
      <article class="box box-blog foro-post-card" data-post-id="${p.id}">
        ${p.destacado ? '<span class="foro-badge foro-badge-premium">★ Tema oficial de la semana</span>' : ''}
        ${p.enfoque ? `<span class="foro-badge">${escapeHtml(ENFOQUE_LABEL[p.enfoque] || p.enfoque)}</span>` : ''}
        <h3 class="debate-post-toggle" data-id="${p.id}">${escapeHtml(p.titulo)}</h3>
        <p class="foro-meta">Por ${escapeHtml(p.autor_nombre || 'anónimo')} · ${formatDate(p.creado_en)} · ${p.comentarios_count} ${p.comentarios_count === 1 ? 'comentario' : 'comentarios'}</p>
        ${p.editado_en ? '<span class="foro-badge foro-editada">editada</span>' : ''}
        ${media}
        <div class="debate-post-body" id="debate-post-body-${p.id}" hidden></div>
      </article>`;
  }

  function bindPostCards(root, subseccion) {
    root.querySelectorAll('.debate-post-toggle').forEach((el) => {
      el.addEventListener('click', () => togglePost(root, subseccion, el.dataset.id));
    });
  }

  async function togglePost(root, subseccion, postId) {
    const body = root.querySelector(`#debate-post-body-${postId}`);
    if (!body) return;
    if (!body.hidden) { body.hidden = true; return; }
    body.hidden = false;
    body.innerHTML = '<p class="foro-loading">Cargando...</p>';
    try {
      const data = await apiFetch(`/api/foro/posts/${encodeURIComponent(postId)}`);
      renderPostDetail(body, data.post, data.comentarios, root, subseccion);
    } catch (err) {
      body.innerHTML = `<p class="foro-error">${escapeHtml(err.message)}</p>`;
    }
  }

  function renderPostDetail(body, post, comentarios, root, subseccion) {
    const isOwner = currentUser && currentUser.id === post.autor_id;
    const isAdmin = currentUserRol === 'admin';
    body.innerHTML = `
      <p class="foro-body">${escapeHtml(post.cuerpo)}</p>
      <div class="foro-actions">
        ${isOwner || isAdmin ? '<button type="button" class="btn-alt debate-editar-post">Editar</button>' : ''}
        ${isOwner ? '' : `<button type="button" class="btn-alt foro-danger debate-reportar" data-tipo="debate_post" data-id="${post.id}">Reportar</button>`}
        ${isOwner || isAdmin ? `<button type="button" class="btn-alt foro-danger debate-borrar-post" data-id="${post.id}">Eliminar</button>` : ''}
      </div>
      ${currentUser ? `
      <form class="debate-comment-form" data-post-id="${post.id}">
        <div class="hp-field" aria-hidden="true">
          <label for="debate-comment-sitio-web-${post.id}">Sitio web</label>
          <input type="text" id="debate-comment-sitio-web-${post.id}" name="sitioWeb" tabindex="-1" autocomplete="off">
        </div>
        <textarea rows="2" required minlength="2" placeholder="Comentar..."></textarea>
        ${TURNSTILE_SITE_KEY ? `<div id="debate-turnstile-c-${post.id}" class="cf-turnstile-box"></div>` : ''}
        <button type="submit">Comentar</button>
        <p class="form-status" aria-live="polite"></p>
      </form>` : '<p class="foro-login-hint"><a href="#" class="login-modal-trigger">Inicia sesión</a> para comentar.</p>'}
      <div class="foro-comments">${comentarios.length
        ? comentarios.map((c) => `
        <div class="foro-comment">
          <p class="foro-meta">${escapeHtml(c.autor_nombre || 'anónimo')} · ${formatDate(c.creado_en)}</p>
          <p>${escapeHtml(c.cuerpo)}</p>
          <div class="foro-actions">
            ${currentUser && currentUser.id === c.autor_id ? '' : `<button type="button" class="foro-comment-delete btn-alt foro-danger debate-reportar" data-tipo="debate_comentario" data-id="${c.id}">Reportar</button>`}
            ${currentUser && (currentUser.id === c.autor_id || isAdmin) ? `<button type="button" class="foro-comment-delete btn-alt foro-danger debate-borrar-comentario" data-id="${c.id}">Eliminar</button>` : ''}
          </div>
        </div>`).join('')
        : '<p class="foro-empty">Sé el primero en comentar.</p>'}</div>`;

    const tsCommentId = 'debate-turnstile-c-' + post.id;
    renderTurnstile(tsCommentId);

    body.querySelector('.debate-comment-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      const ta = form.querySelector('textarea');
      const statusEl = form.querySelector('.form-status');
      const cuerpo = ta.value.trim();
      const sitioWeb = form.querySelector('input[name="sitioWeb"]').value;
      const token = turnstileToken(tsCommentId);
      if (TURNSTILE_SITE_KEY && !token) {
        setStatus(statusEl, 'error', 'Completa la verificación antes de comentar.');
        return;
      }
      try {
        await apiFetch(`/api/foro/posts/${post.id}/comentarios`, { method: 'POST', body: JSON.stringify({ cuerpo, sitioWeb, turnstileToken: token }) });
        const data = await apiFetch(`/api/foro/posts/${encodeURIComponent(post.id)}`);
        renderPostDetail(body, data.post, data.comentarios, root, subseccion);
      } catch (err) {
        turnstileReset(tsCommentId);
        setStatus(statusEl, 'error', '' + err.message);
      }
    });

    body.querySelectorAll('.debate-borrar-comentario').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este comentario?')) return;
      try {
        await apiFetch(`/api/foro/comentarios/${btn.dataset.id}`, { method: 'DELETE' });
        const data = await apiFetch(`/api/foro/posts/${encodeURIComponent(post.id)}`);
        renderPostDetail(body, data.post, data.comentarios, root, subseccion);
      } catch (err) { alert('' + err.message); }
    }));

    body.querySelector('.debate-editar-post')?.addEventListener('click', (ev) => {
      const card = root.querySelector(`.foro-post-card[data-post-id="${post.id}"]`);
      const h3 = card && card.querySelector('.debate-post-toggle');
      const form = document.createElement('form');
      form.className = 'debate-edit-form';
      form.innerHTML = `
        <label for="debate-edit-titulo-${post.id}">Título</label>
        <input type="text" id="debate-edit-titulo-${post.id}" maxlength="140" required>
        <label for="debate-edit-cuerpo-${post.id}">Mensaje</label>
        <textarea id="debate-edit-cuerpo-${post.id}" rows="6" required></textarea>
        <p class="foro-meta debate-edit-contador"></p>
        <div class="foro-actions">
          <button type="submit">Guardar cambios</button>
          <button type="button" class="btn-alt" data-accion="cancelar">Cancelar</button>
        </div>
        <p class="form-status" aria-live="polite"></p>`;
      const inputTitulo = form.querySelector('input');
      const ta = form.querySelector('textarea');
      inputTitulo.value = h3 ? h3.textContent : '';
      ta.value = post.cuerpo;
      const limite = WORD_LIMITS[currentUserRol] || WORD_LIMITS.usuario;
      const contador = form.querySelector('.debate-edit-contador');
      const actualizar = () => {
        const n = countWords(ta.value);
        contador.textContent = `${n}/${limite} ${tr('palabras')}`;
        contador.classList.toggle('over-limit', n > limite);
      };
      ta.addEventListener('input', actualizar);
      actualizar();
      const textoOriginal = body.querySelector('.foro-body');
      const acciones = ev.currentTarget.closest('.foro-actions');
      textoOriginal.hidden = true;
      acciones.hidden = true;
      textoOriginal.after(form);
      const volver = () => { form.remove(); textoOriginal.hidden = false; acciones.hidden = false; };
      form.querySelector('[data-accion="cancelar"]').addEventListener('click', volver);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = form.querySelector('.form-status');
        setStatus(statusEl, 'info', tr('Guardando...'));
        try {
          await apiFetch(`/api/foro/posts/${post.id}`, {
            method: 'PATCH',
            body: JSON.stringify(datosEdicionPost(post, inputTitulo.value, ta.value, currentUserRol === 'admin')),
          });
          const data = await apiFetch(`/api/foro/posts/${encodeURIComponent(post.id)}`);
          if (h3) h3.textContent = data.post.titulo;
          if (card && !card.querySelector('.foro-editada')) {
            card.querySelector('.foro-meta').insertAdjacentHTML('afterend', '<span class="foro-badge foro-editada">editada</span>');
          }
          renderPostDetail(body, data.post, data.comentarios, root, subseccion);
        } catch (err) {
          setStatus(statusEl, 'error', '' + err.message);
        }
      });
      inputTitulo.focus();
    });

    body.querySelector('.debate-borrar-post')?.addEventListener('click', async () => {
      if (!confirm('¿Eliminar esta publicación? Esta acción no se puede deshacer.')) return;
      try {
        await apiFetch(`/api/foro/posts/${post.id}`, { method: 'DELETE' });
        await loadPosts(root, subseccion);
      } catch (err) { alert('' + err.message); }
    });

    body.querySelectorAll('.debate-reportar').forEach((btn) => btn.addEventListener('click', async () => {
      if (!currentUser) { alert('Inicia sesión para reportar.'); return; }
      const motivo = await pedirMotivoReporte();
      if (!motivo) return;
      try {
        await apiFetch('/api/reportes', {
          method: 'POST',
          body: JSON.stringify({ tipo: btn.dataset.tipo, itemId: btn.dataset.id, motivo }),
        });
        btn.textContent = tr('Reporte enviado');
        btn.disabled = true;
      } catch (err) { alert('' + err.message); }
    }));
  }

  // Auto-wiring para revolucion-humana.html: el bloque de debate solo se
  // muestra/inicializa cuando una pestaña con debate habilitado del sub-nav
  // de Revolución Humana está activa. Logica Humana no tiene foro publico
  // (es el area personal de Aliado Imperfekto, ver logica-humana.js) --
  // las otras 3 secciones si. El filtro de "enfoque" (region) aplica por
  // igual a las 4 secciones desde 2026-09-27 (modelo unico Sección→Región).
  const DEBATE_SUBSECCIONES = ['corrupcion-humana', 'ilogica-humana', 'nuevos-humanos'];
  const ENFOQUE_FILTRO_SUBSECCIONES = ['nuevos-humanos', 'logica-humana', 'corrupcion-humana', 'ilogica-humana'];
  document.addEventListener('DOMContentLoaded', () => {
    const subnav = document.getElementById('rh-subnav');
    const container = document.getElementById('rh-debate');
    const enfoqueFiltro = document.getElementById('rh-enfoque-filter');
    if (!subnav || !container) return;

    function activar(subseccion) {
      if (DEBATE_SUBSECCIONES.includes(subseccion)) {
        container.hidden = false;
        initDebate({ subseccion, containerId: 'rh-debate' });
      } else {
        container.hidden = true;
        container.innerHTML = '';
      }
      if (enfoqueFiltro) enfoqueFiltro.hidden = !ENFOQUE_FILTRO_SUBSECCIONES.includes(subseccion);
    }

    subnav.addEventListener('click', (e) => {
      const btn = e.target.closest('.foro-filter-btn');
      if (btn) activar(btn.dataset.subseccion || '');
    });

    const activeBtn = subnav.querySelector('.foro-filter-btn.active');
    if (activeBtn) activar(activeBtn.dataset.subseccion || '');
  });

  // Auto-wiring para educacion.html: pagina de una sola sub-seccion, sin
  // tabs -- el foro se inicializa directo al cargar, sin logica de cambio
  // de pestana ni filtro de enfoque (esta pagina no los tiene).
  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('rh-subnav')) return; // ya lo maneja el bloque de arriba
    const container = document.getElementById('edu-debate');
    if (!container) return;
    initDebate({ subseccion: 'educacion', containerId: 'edu-debate' });
  });

  window.SQPR = window.SQPR || {};
  window.SQPR.initDebate = initDebate;
})();
