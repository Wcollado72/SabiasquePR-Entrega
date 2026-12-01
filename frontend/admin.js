// ============================================================
// admin.js — Sabías que PR · Panel de administración
// ============================================================
// Página protegida: solo usuarios con rol "admin" ven el panel. Verifica sesión (Supabase),
// rol (GET /api/me) y verificación en dos pasos. Desde 2026-11-23 los contenidos y los productos
// se gestionan desde F.O.B. PR (con la aprobación ✓); aquí solo queda la entrada segura y el enlace a F.O.B.
// ============================================================

(function () {
  const cfg = window.SITE_CONFIG || {};
  const API_URL = cfg.apiUrl || 'http://localhost:3000';
  const isSupabaseConfigured = cfg.supabaseUrl && !cfg.supabaseUrl.includes('YOUR_SUPABASE');
  let supabase = null;
  let currentUser = null;


  document.addEventListener('DOMContentLoaded', init);

  // Igual que en foro.js: espera a que auth.js termine de inicializar
  // su propio cliente de Supabase para reutilizarlo (una sola sesión).
  function waitForSharedSupabase(timeoutMs = 1500, intervalMs = 50) {
    return new Promise((resolve) => {
      const start = Date.now();
      (function check() {
        if (window.supabase) return resolve(window.supabase);
        if (Date.now() - start >= timeoutMs) return resolve(null);
        setTimeout(check, intervalMs);
      })();
    });
  }

  // Botón «Abrir el panel externo»: lleva al Núcleo (panel remoto de solo lectura) el permiso de ESTA sesión, que ya pasó la verificación en dos pasos.
  // Va en la parte «#» de la dirección: no viaja al servidor ni queda en registros, y el Núcleo la borra de la barra de direcciones al abrir.
  function prepararEnlaceFob(sesion) {
    const a = document.getElementById('abrir-fob');
    if (!a) return;
    const base = a.dataset.base || a.getAttribute('href').split('#')[0];
    a.dataset.base = base;
    a.href = sesion && sesion.access_token ? base + '#t=' + encodeURIComponent(sesion.access_token) : base;
  }


  const MARCA_ABRIR_FOB = 'sqpr-abrir-fob-tras-2fa';
  const MARCA_TS_FOB = 'sqpr-abrir-fob-ultimo-2fa';

  async function init() {
    if (!isSupabaseConfigured) {
      showGate('⚠️ La autenticación no está configurada en este sitio.');
      return;
    }
    try {
      const shared = await waitForSharedSupabase();
      supabase = shared || (await (async () => {
        const { createClient } = await import('./vendor/supabase-js.js');
        return createClient(cfg.supabaseUrl, cfg.supabaseKey);
      })());
      const { data: { session } } = await supabase.auth.getSession();
      currentUser = session?.user ?? null;
      prepararEnlaceFob(session);
      supabase.auth.onAuthStateChange((_ev, s) => prepararEnlaceFob(s));
      // Si se cierra sesion (aqui o en otra pestana) mientras el panel esta
      // abierto, hay que volver a tapar el contenido -- init() solo corre
      // una vez al cargar la pagina, sin esto el admin-panel se queda
      // visible en el DOM (con datos ya cargados) despues del logout.
      // Al reves tambien: si se inicia sesion (o se cambia de cuenta) estando ya
      // en esta pagina, la compuerta se evaluaba solo al cargar y se quedaba en
      // "Inicia sesion" aunque el encabezado ya mostrara la cuenta. Solo se
      // recarga cuando NO habia sesion al cargar (`currentUser` nulo): supabase-js
      // vuelve a emitir SIGNED_IN cada vez que la pestana recupera el foco, y
      // recargar con el panel abierto haria perder lo que se esta editando.
      supabase.auth.onAuthStateChange((evento, sesionActual) => {
        if (!sesionActual) cerrarPanelPorLogout();
        else if (!currentUser && (evento === 'SIGNED_IN' || evento === 'TOKEN_REFRESHED')) location.reload();
      });
    } catch (err) {
      showGate('⚠️ No se pudo verificar tu sesión: ' + err.message);
      return;
    }

    if (!currentUser) {
      showGate('<a href="#" class="login-modal-trigger">Inicia sesión</a> para acceder al panel de administración.');
      return;
    }

    let rol;
    try {
      const data = await apiFetch('/api/me');
      rol = data.user.rol;
      if (!['admin', 'moderador'].includes(rol)) {
        showGate('⛔ Tu cuenta no tiene permisos de administrador ni de moderador.');
        return;
      }
      // Verificacion en dos pasos (AUDITORIA-SEGURIDAD.md, debilidad #2): el
      // servidor ya degrada el poder de esta sesion mientras no sea aal2, asi
      // que aqui solo se le pide al admin inscribir o ingresar su codigo.
      if (data.mfaPendiente) {
        await pasoMfa();
        return;
      }
    } catch (err) {
      showGate('⚠️ ' + err.message);
      return;
    }

    document.getElementById('admin-gate').style.display = 'none';
    document.getElementById('admin-panel').style.display = 'block';

    // Entrada directa: justo despues de verificar el codigo de dos pasos, el admin pasa a F.O.B. PR sin pulsar nada.
    // La marca se borra al usarse, asi que volver desde F.O.B. al sitio no lo manda otra vez.
    let entrarDirecto = false;
    try { entrarDirecto = sessionStorage.getItem(MARCA_ABRIR_FOB) === '1'; sessionStorage.removeItem(MARCA_ABRIR_FOB); } catch (_) { /* sin almacenamiento */ }
    // Respaldo: el permiso de la sesion dice CUANDO se verifico el codigo. Si fue hace menos de 2 minutos y aun no se uso, tambien cuenta.
    if (!entrarDirecto) entrarDirecto = await codigoVerificadoReciente();
    const enlaceFob = document.getElementById('abrir-fob');
    if (entrarDirecto && rol === 'admin' && enlaceFob && enlaceFob.href.includes('#t=')) {
      location.replace(enlaceFob.href);
      return;
    }

    if (rol !== 'admin') {
      // La moderación ya no vive en el sitio (está en el panel externo): una cuenta de moderador no tiene pantallas aquí.
      document.getElementById('admin-panel').style.display = 'none';
      document.getElementById('admin-gate').style.display = 'block';
      showGate('La moderación ahora se hace en F.O.B. Este panel es solo para administración.');
    }
  }

  function elemento(tag, props = {}, hijos = []) {
    const el = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (k === 'texto') el.textContent = v;
      else if (k === 'clase') el.className = v;
      else el.setAttribute(k, v);
    });
    hijos.forEach((h) => el.appendChild(h));
    return el;
  }

  function pintarMfa(titulo, hijos) {
    const gate = document.getElementById('admin-gate');
    if (!gate) return;
    const panel = document.getElementById('admin-panel');
    if (panel) panel.style.display = 'none';
    gate.style.display = '';
    gate.replaceChildren(elemento('div', { clase: 'mfa-paso' }, [
      elemento('h2', { texto: titulo }),
      ...hijos,
    ]));
  }

  // INICIO codigo-automatico
  // El campo del codigo de 6 digitos: deja solo numeros (tambien al pegar) y avisa cuando ya estan los 6,
  // para verificar sin pulsar el boton, como hace Supabase.
  function soloDigitos(valor) {
    return String(valor).replace(/\D/g, '').slice(0, 6);
  }
  function codigoCompleto(valor) {
    return /^\d{6}$/.test(valor);
  }
  // FIN codigo-automatico

  function formularioCodigo(alEnviar) {
    const estado = elemento('p', { clase: 'form-status', role: 'status', 'aria-live': 'polite' });
    const input = elemento('input', {
      type: 'text', id: 'mfa-codigo', inputmode: 'numeric', autocomplete: 'one-time-code',
      maxlength: '6', pattern: '[0-9]{6}', placeholder: '000000', 'aria-label': 'Código de 6 dígitos',
    });
    const boton = elemento('button', { type: 'submit', texto: 'Verificar' });
    const form = elemento('form', { clase: 'mfa-form' }, [input, boton]);
    input.addEventListener('input', () => {
      input.value = soloDigitos(input.value);
      if (codigoCompleto(input.value) && !boton.disabled) form.requestSubmit();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const codigo = input.value.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(codigo)) {
        estado.textContent = 'Escribe los 6 dígitos que muestra tu app.';
        estado.className = 'form-status error';
        return;
      }
      boton.disabled = true;
      estado.textContent = 'Verificando...';
      estado.className = 'form-status info';
      try {
        await alEnviar(codigo);
        estado.textContent = 'Verificado. Abriendo F.O.B. PR...';
        estado.className = 'form-status ok';
        // Al recargar, init() ve esta marca y entra directo a F.O.B. PR (una sola vez, solo justo despues de verificar el codigo).
        try { sessionStorage.setItem(MARCA_ABRIR_FOB, '1'); } catch (_) { /* sin almacenamiento: queda el boton */ }
        location.reload();
      } catch (err) {
        estado.textContent = 'No se pudo verificar: ' + (window.sqprErrorAuth ? window.sqprErrorAuth(err) : err.message);
        estado.className = 'form-status error';
        input.value = '';
        input.focus();
        boton.disabled = false;
      }
    });
    form.appendChild(estado);
    return { form, estado, input };
  }

  async function verificarCodigo(factorId, codigo) {
    const { data: reto, error: e1 } = await supabase.auth.mfa.challenge({ factorId });
    if (e1) throw e1;
    const { error: e2 } = await supabase.auth.mfa.verify({ factorId, challengeId: reto.id, code: codigo });
    if (e2) throw e2;
  }

  function botonCerrarSesion() {
    const b = elemento('button', { type: 'button', clase: 'mfa-salir', texto: 'Cerrar sesión' });
    b.addEventListener('click', () => supabase.auth.signOut());
    return b;
  }

  async function pasoMfa() {
    const { data: lista, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      showGate('⚠️ No se pudo consultar la verificación en dos pasos: ' + error.message);
      return;
    }
    // `totp` solo trae los factores ya verificados.
    const verificado = (lista?.totp || [])[0];
    if (verificado) {
      const { form, input } = formularioCodigo((codigo) => verificarCodigo(verificado.id, codigo));
      pintarMfa('Verificación en dos pasos', [
        elemento('p', { texto: 'Escribe el código de 6 dígitos que muestra tu app de autenticación.' }),
        form,
        botonCerrarSesion(),
      ]);
      input.focus();
      return;
    }
    await inscribirMfa(lista);
  }

  async function inscribirMfa(lista) {
    // Una inscripcion abandonada (QR creado pero nunca confirmado) bloquea
    // crear otra con el mismo nombre -- se limpian antes de empezar de nuevo.
    const pendientes = (lista?.all || []).filter((f) => f.factor_type === 'totp' && f.status !== 'verified');
    for (const f of pendientes) await supabase.auth.mfa.unenroll({ factorId: f.id });

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Sabías que PR · admin · ' + new Date().toISOString().slice(0, 10) + ' ' + Math.random().toString(36).slice(2, 6),
    });
    if (error) {
      showGate('⚠️ No se pudo iniciar la verificación en dos pasos: ' + error.message);
      return;
    }
    const factorId = data.id;
    const qr = elemento('img', { alt: 'Código QR para tu app de autenticación', width: '200', height: '200', clase: 'mfa-qr' });
    qr.src = data.totp.qr_code;
    const { form, input } = formularioCodigo((codigo) => verificarCodigo(factorId, codigo));
    pintarMfa('Activa la verificación en dos pasos', [
      elemento('p', { texto: 'Tu cuenta tiene permisos de administración, así que necesita un segundo paso al entrar.' }),
      elemento('ol', { clase: 'mfa-pasos' }, [
        elemento('li', { texto: 'Abre una app de autenticación (Google Authenticator, Microsoft Authenticator, Authy, 1Password...).' }),
        elemento('li', { texto: 'Escanea este código QR.' }),
        elemento('li', { texto: 'Escribe aquí el código de 6 dígitos que te muestra.' }),
      ]),
      qr,
      elemento('p', { clase: 'mfa-secreto' }, [
        elemento('span', { texto: 'Si no puedes escanear, escribe esta clave a mano: ' }),
        elemento('code', { texto: data.totp.secret }),
      ]),
      elemento('p', { clase: 'mfa-aviso', texto: 'Guarda esa clave en tu gestor de contraseñas: es la única forma de recuperar el acceso si pierdes el teléfono.' }),
      form,
      botonCerrarSesion(),
    ]);
    input.focus();
  }

  function showGate(msg) {
    const el = document.getElementById('admin-gate');
    if (el) el.innerHTML = `<p>${msg}</p>`;
  }


  // Vuelve a tapar el panel cuando la sesion desaparece (logout, token expirado o sesion cerrada en otra pestana).
  function cerrarPanelPorLogout() {
    currentUser = null;
    document.getElementById('admin-panel').style.display = 'none';
    const gate = document.getElementById('admin-gate');
    if (gate) gate.style.display = '';
    showGate('<a href="#" class="login-modal-trigger">Inicia sesión</a> para acceder al panel de administración.');
  }

  async function codigoVerificadoReciente() {
    try {
      const token = await getToken();
      const carga = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      const marca = Math.max(0, ...(carga.amr || []).filter((m) => m.method === 'totp').map((m) => Number(m.timestamp) || 0));
      if (!marca || Date.now() / 1000 - marca > 120) return false;
      if (Number(sessionStorage.getItem(MARCA_TS_FOB) || 0) >= marca) return false;
      sessionStorage.setItem(MARCA_TS_FOB, String(marca));
      return true;
    } catch (_) { return false; }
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
    if (data.code === 'mfa_required') { pasoMfa(); throw new Error(data.error); }
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }
})();
