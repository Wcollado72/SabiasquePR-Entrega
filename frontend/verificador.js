// ============================================================
// verificador.js — Sabías que PR · Verificador de Confianza (pantalla de la persona usuaria)
// ============================================================
// Envía lo que la persona vio (texto, enlaces, archivos seguros y una nota de hasta 200 palabras) a POST /api/verificador
// y muestra el reporte de SEÑALES (nunca garantías). Si la búsqueda se parece a una anterior, pregunta si continuar.
// Los costos nunca se muestran aquí: el servidor no los envía.
// ============================================================
(function () {
  const cfg = window.SITE_CONFIG || {};
  const API_URL = cfg.apiUrl || 'http://localhost:3000';
  const MAX_PALABRAS = 200;
  const MAX_POR_TIPO = 3, MAX_URLS = 3, MAX_TOTAL_BYTES = 4 * 1024 * 1024;
  const LIMITE_TIPO = { foto: 'Máximo 3 fotos.', PDF: 'Máximo 3 PDF.', texto: 'Máximo 3 archivos de texto.' };
  const tipoDe = (f) => (f.type === 'application/pdf' ? 'PDF' : f.type === 'text/plain' ? 'texto' : 'foto');
  const MAX_BYTES = 2 * 1024 * 1024;
  const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain'];
  const NIVELES = {
    senales_favorables: ['Señales favorables', 'ver-ok'],
    senales_mixtas: ['Señales mixtas', 'ver-mix'],
    senales_de_alerta: ['Señales de alerta', 'ver-alerta'],
    informacion_insuficiente: ['Información insuficiente', 'ver-poca'],
  };
  const SECCIONES = [
    ['puntos_a_favor', 'Puntos a favor'], ['puntos_en_contra', 'Puntos en contra'], ['detalles_raros', 'Detalles raros'],
    ['que_evitar', 'Qué evitar'], ['que_hacer', 'Qué hacer antes de pagar'],
  ];
  let supabase = null;
  let archivos = [];
  const $ = (id) => document.getElementById(id);

  document.addEventListener('DOMContentLoaded', init);
  document.addEventListener('DOMContentLoaded', cargarVideoInstruccional);

  // Espacio del video instruccional: muestra el más reciente publicado en Contenidos > sección «Verificador». Si no hay, se queda el aviso.
  async function cargarVideoInstruccional() {
    const caja = $('ver-video-caja');
    if (!caja) return;
    try {
      const res = await fetch(API_URL + '/api/contenidos?seccion=verificador');
      const data = await res.json();
      const v = res.ok && (data.contenidos || []).find((c) => c.url_media && /^https:\/\//.test(c.url_media));
      if (!v) return;
      caja.textContent = '';
      const marco = document.createElement('div');
      marco.className = 'video-embed';
      const f = document.createElement('iframe');
      f.src = v.url_media; f.title = v.titulo; f.loading = 'lazy'; f.allowFullscreen = true;
      f.setAttribute('allow', 'encrypted-media; picture-in-picture');
      marco.appendChild(f);
      const p = document.createElement('p');
      p.className = 'admin-hint';
      p.textContent = v.subtitulo_resumen || '';
      caja.append(marco, p);
      const vb = document.getElementById('ver-video'); if (vb) vb.hidden = false;
    } catch (e) { /* sin red o sin video: se queda el aviso */ }
  }

  function esperarSupabase(ms = 20000) {
    return new Promise((resolve) => {
      const t0 = Date.now();
      (function ver() {
        if (window.supabase) return resolve(window.supabase);
        if (Date.now() - t0 >= ms) return resolve(null);
        setTimeout(ver, 50);
      })();
    });
  }

  async function token() {
    if (!supabase) return null;
    const { data: { session } } = await supabase.auth.getSession();
    return session ? session.access_token : null;
  }

  async function api(path, opciones) {
    const t = await token();
    const headers = { 'Content-Type': 'application/json' };
    if (t) headers.Authorization = 'Bearer ' + t;
    const res = await fetch(API_URL + path, Object.assign({}, opciones, { headers }));
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }

  const palabras = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

  function texto(el, valor) { el.textContent = valor; return el; }
  function crear(tag, clase, valor) {
    const el = document.createElement(tag);
    if (clase) el.className = clase;
    if (valor != null) el.textContent = valor;
    return el;
  }

  let iniciado = false, oyendoSesion = false, categoriaActual = 'otro';
  const preguntasSel = new Set();
  async function init() {
    if (iniciado) return;
    supabase = await esperarSupabase();
    const t = await token();
    $('ver-login').hidden = !!t;
    $('ver-app').hidden = !t;
    if (!t) {
      // Si la sesión aparece después (la página carga lento o la persona inicia sesión ahora), se activa sola.
      if (supabase && !oyendoSesion) {
        oyendoSesion = true;
        supabase.auth.onAuthStateChange((ev, ses) => { if (ses && !iniciado) init(); });
        // Red de seguridad: revisa cada 1.5 s (hasta 2 minutos) por si el aviso de sesión no llegó.
        let vueltas = 0;
        const reloj = setInterval(async () => { vueltas++; if (iniciado || vueltas > 80) { clearInterval(reloj); return; } if (await token()) { clearInterval(reloj); init(); } }, 1500);
      }
      return;
    }
    iniciado = true;
    $('ver-nota').addEventListener('input', contarNota);
    $('ver-archivos').addEventListener('change', elegirArchivos);
    $('ver-form').addEventListener('submit', (e) => { e.preventDefault(); preguntarOracle(); });

    // Tab en «Cuéntanos…»: usa la sugerencia (sin la palabra «Ejemplo») y deja el cursor al final para añadir extras.
    (function () {
      const nota = $('ver-nota'); if (!nota) return;
      nota.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab' || e.shiftKey || nota.value.trim()) return;
        const sug = nota.getAttribute('placeholder'); if (!sug) return;
        e.preventDefault(); nota.value = sug + ' '; nota.setSelectionRange(nota.value.length, nota.value.length);
        nota.dispatchEvent(new Event('input', { bubbles: true }));
      });
    })();
    $('ver-urls').addEventListener('change', limpiarEnlaces);
    $('ver-urls').addEventListener('paste', () => setTimeout(limpiarEnlaces, 50));
    $('ver-oracle-si').addEventListener('click', () => {
      // Las preguntas sugeridas que tocaste se añaden a tu pedido (dentro del límite de palabras).
      if (preguntasSel.size) {
        let nota = $('ver-nota').value.trim();
        const extra = [];
        Array.from(preguntasSel).forEach((q) => { if (palabras([nota].concat(extra, [q]).join(' ')) <= MAX_PALABRAS) extra.push(q); });
        if (extra.length) $('ver-nota').value = (nota + ' Quiero que respondas: ' + extra.join(' ')).trim();
        contarNota();
      }
      $('ver-oracle-confirma').hidden = true;
      enviar(false);
    });
    // «Ajustar mi pedido» se edita DENTRO del mismo cuadro: no te saca de aquí ni pierde lo que The Oracle entendió.
    $('ver-oracle-ajustar').addEventListener('click', () => {
      const ed = $('ver-oracle-edicion');
      ed.hidden = !ed.hidden;
      if (ed.hidden) return;
      $('ver-oracle-correccion').value = $('ver-oracle-resumen').textContent;
      $('ver-oracle-texto').value = $('ver-texto').value;
      $('ver-oracle-urls').value = $('ver-urls').value;
      $('ver-oracle-nota').value = $('ver-nota').value;
      $('ver-oracle-nota').focus();
    });
    $('ver-oracle-cancelar').addEventListener('click', () => { $('ver-oracle-edicion').hidden = true; });
    $('ver-oracle-reanalizar').addEventListener('click', () => {
      let nota = $('ver-oracle-nota').value.trim();
      const corr = $('ver-oracle-correccion').value.trim();
      if (corr && corr !== $('ver-oracle-resumen').textContent.trim()) nota = (nota + ' Aclaración sobre lo que entendió The Oracle: ' + corr).trim();
      $('ver-texto').value = $('ver-oracle-texto').value;
      $('ver-urls').value = $('ver-oracle-urls').value;
      $('ver-nota').value = nota;
      contarNota();
      $('ver-oracle-edicion').hidden = true;
      preguntarOracle(true);
    });
    $('ver-continuar').addEventListener('click', () => enviar(true));
    $('ver-ver-anterior').addEventListener('click', () => { const id = $('ver-ver-anterior').dataset.id; if (id) mostrarGuardado(id); });
    iniciarGuia();
    contarNota();
    cargarSaldo();
    cargarReportes();
  }

  // ── Guía interactiva (4 pasos). Se abre sola la primera vez; después con el botón «Ver la guía».
  const CLAVE_GUIA = 'sqpr-verificador-guia';
  const EJEMPLO = {
    nivel: 'senales_mixtas',
    resumen: 'EJEMPLO FICTICIO. Un anuncio de un auto usado con precio por debajo del mercado, fotos que parecen de otro vehículo y pedido de un depósito antes de verlo. Hay señales que preocupan y otras favorables; falta información para opinar con más certeza.',
    puntos_a_favor: ['El anuncio incluye año, modelo y ciudad.', 'El vendedor respondió con rapidez y con datos concretos.'],
    puntos_en_contra: ['El precio está muy por debajo de autos parecidos.', 'Pide un depósito por adelantado antes de mostrar el vehículo.'],
    detalles_raros: ['Dos de las fotos tienen estilos distintos (podrían ser de otro auto).', 'El perfil que publica es muy reciente.'],
    que_evitar: ['Pagar o enviar dinero antes de ver el vehículo y el título.', 'Aceptar pagos por canales sin protección.'],
    que_hacer: ['Pedir ver el auto en persona, en un lugar público y con compañía.', 'Verificar el título y el marbete antes de pagar.', 'Hacer una búsqueda inversa de las fotos.'],
    fuentes: [],
    aviso: 'Este reporte es solo un EJEMPLO ficticio para practicar. Un reporte real describe señales y no garantiza ni asegura nada; no es asesoría legal.',
  };
  let pasoGuia = 1;

  function pintarPaso() {
    document.querySelectorAll('.ver-paso').forEach((el) => { el.hidden = Number(el.dataset.paso) !== pasoGuia; });
    $('ver-guia-n').textContent = 'Paso ' + pasoGuia + ' de 4';
    $('ver-guia-ant').disabled = pasoGuia === 1;
    $('ver-guia-sig').textContent = pasoGuia === 4 ? 'Terminar' : 'Siguiente';
  }

  function abrirGuia() { pasoGuia = 1; $('ver-guia').hidden = false; $('ver-guia-abrir').hidden = true; pintarPaso(); $('ver-guia').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function cerrarGuia() {
    $('ver-guia').hidden = true;
    $('ver-guia-abrir').hidden = false;
    try { localStorage.setItem(CLAVE_GUIA, '1'); } catch (e) { /* sin almacenamiento: la guía volverá a salir, no pasa nada */ }
  }

  function iniciarGuia() {
    $('ver-guia-abrir').addEventListener('click', abrirGuia);
    $('ver-guia-cerrar').addEventListener('click', cerrarGuia);
    $('ver-guia-reiniciar').addEventListener('click', () => { pasoGuia = 1; pintarPaso(); });
    $('ver-guia-ant').addEventListener('click', () => { if (pasoGuia > 1) { pasoGuia -= 1; pintarPaso(); } });
    $('ver-guia-sig').addEventListener('click', () => { if (pasoGuia < 4) { pasoGuia += 1; pintarPaso(); } else cerrarGuia(); });
    $('ver-guia-ejemplo').addEventListener('click', () => mostrarReporte(EJEMPLO, true));
    let vista = false;
    try { vista = localStorage.getItem(CLAVE_GUIA) === '1'; } catch (e) { vista = false; }
    // (la guía ya no se abre sola: estorbaba; queda el botón «Ver la guía»)
  }

  function contarNota() {
    const n = palabras($('ver-nota').value);
    const c = $('ver-contador');
    c.textContent = n + ' de ' + MAX_PALABRAS + ' palabras';
    c.classList.toggle('ver-exceso', n > MAX_PALABRAS);
  }

  // Las fotos grandes (por ejemplo capturas de pantalla) se reducen solas a un tamaño que se lee bien; así casi nunca se rechazan.
  function reducirFoto(f) {
    const reducible = ['image/jpeg', 'image/png', 'image/webp'].includes(f.type);
    if (!reducible || (f.size <= 700 * 1024)) return Promise.resolve(f);
    return new Promise((resolve) => {
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        try {
          const k = Math.min(1, 1600 / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          const g = c.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob((b) => {
            URL.revokeObjectURL(url);
            if (b && b.size < f.size) resolve(new File([b], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })); else resolve(f);
          }, 'image/jpeg', 0.82);
        } catch (e) { URL.revokeObjectURL(url); resolve(f); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(f); };
      img.src = url;
    });
  }

  // Quita de los enlaces las partes de rastreo (utm, fbclid, ref…); en Facebook/Instagram y enlaces larguísimos quita todo lo que va después del «?».
  function limpiarEnlace(u) {
    try {
      const x = new URL(u);
      x.hash = '';
      const rastreo = /^(utm_|fbclid|gclid|ref|referral|__cft__|__tn__|tracking|mibextid|sk$)/i;
      Array.from(x.searchParams.keys()).forEach((k) => { if (rastreo.test(k)) x.searchParams.delete(k); });
      if (/(^|\.)(facebook|instagram)\.com$/i.test(x.hostname) || x.href.length > 300) x.search = '';
      return x.href;
    } catch (e) { return u; }
  }
  function limpiarEnlaces() {
    const caja = $('ver-urls');
    const antes = caja.value.trim();
    if (!antes) return;
    const lista = antes.split(/\s+/).filter(Boolean).map(limpiarEnlace);
    const despues = lista.join('\n');
    if (despues !== antes.replace(/\s+/g, '\n')) { caja.value = despues; $('ver-estado').textContent = 'Quité las partes de rastreo de tus enlaces.'; }
  }

  async function elegirArchivos(e) {
    const estado = $('ver-estado');
    estado.textContent = '';
    const elegidos = Array.from(e.target.files);
    e.target.value = '';
    for (let f of elegidos) {
      if (!TIPOS.includes(f.type)) { estado.textContent = 'No se aceptó "' + f.name + '": usa JPG, PNG, WEBP, GIF, PDF o texto (.txt).'; continue; }
      f = await reducirFoto(f);
      // Se copia el archivo a la memoria ahora mismo: así no falla después si el original cambia o se mueve (por ejemplo, en una carpeta sincronizada).
      try { f = new File([await f.arrayBuffer()], f.name, { type: f.type }); } catch (err) { estado.textContent = 'No se pudo leer un archivo. Vuelve a subirlo.'; continue; }
      if (f.size > MAX_BYTES) { estado.textContent = '"' + f.name + '" pesa más de 2 MB.'; continue; }
      if (archivos.filter((x) => tipoDe(x) === tipoDe(f)).length >= MAX_POR_TIPO) { estado.textContent = LIMITE_TIPO[tipoDe(f)]; continue; }
      if (archivos.reduce((t, x) => t + x.size, 0) + f.size > MAX_TOTAL_BYTES) { estado.textContent = 'Los archivos pesan más de 4 MB en total. Quita alguno.'; continue; }
      archivos.push(f);
    }
    pintarArchivos();
  }

  function pintarArchivos() {
    const ul = $('ver-lista-archivos');
    ul.textContent = '';
    archivos.forEach((f, i) => {
      const li = crear('li', null, f.name + ' ');
      const b = crear('button', 'btn btn-alt ver-quitar', 'Quitar');
      b.type = 'button';
      b.addEventListener('click', () => { archivos.splice(i, 1); pintarArchivos(); });
      li.appendChild(b);
      ul.appendChild(li);
    });
    const mas = $('ver-historial-mas');
    if (mas) {
      mas.hidden = guardados.length <= 4;
      mas.textContent = 'Ver los demás (' + Math.max(0, guardados.length - 4) + ')';
      mas.onclick = () => { const t = ul.classList.toggle('ver-historial-todo'); mas.textContent = t ? 'Ver menos' : 'Ver los demás (' + (guardados.length - 4) + ')'; };
    }
  }

  function aBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      r.readAsDataURL(file);
    });
  }

  async function cargarSaldo() {
    const r = await api('/api/verificador/saldo');
    const el = $('ver-saldo');
    if (!r.ok) { el.textContent = ''; return; }
    const n = r.data.usosDisponibles || 0;
    el.textContent = n === 1 ? 'Tienes 1 uso disponible.' : 'Tienes ' + n + ' usos disponibles.';
  }


  // Barra de progreso con fases para que la espera se sienta corta y clara.
  let relojProgreso = null;
  function progreso(activo, fases) {
    const caja = $('ver-progreso'), estado = $('ver-estado');
    if (relojProgreso) { clearInterval(relojProgreso); relojProgreso = null; }
    caja.hidden = !activo;
    if (!activo) return;
    const t0 = Date.now();
    const pinta = () => { const s = (Date.now() - t0) / 1000; let txt = fases[0][1]; fases.forEach(([desde, t]) => { if (s >= desde) txt = t; }); estado.textContent = txt; };
    pinta(); relojProgreso = setInterval(pinta, 1000);
  }

  // Primer paso: The Oracle dice qué entendió y la persona lo confirma o lo ajusta ANTES de gastar un uso.
  // Si The Oracle no responde, no se bloquea nada: se sigue directo al reporte.
  async function preguntarOracle(enPlace) {
    const estado = $('ver-estado');
    const boton = $('ver-enviar');
    $('ver-similar').hidden = true;
    $('ver-reporte').hidden = true;
    if (enPlace === true) $('ver-oracle-resumen').textContent = 'Actualizando lo que entendí…'; else $('ver-oracle-confirma').hidden = true;
    const nota = $('ver-nota').value;
    if (palabras(nota) > MAX_PALABRAS) { estado.textContent = 'Tu nota tiene más de ' + MAX_PALABRAS + ' palabras. Resúmela un poco.'; return; }
    limpiarEnlaces();
    const urls = $('ver-urls').value.split(/\s+/).map((u) => u.trim()).filter(Boolean);
    if (urls.length > MAX_URLS) { estado.textContent = 'Máximo 3 enlaces.'; return; }
    boton.disabled = true;
    progreso(true, [[0, 'The Oracle está leyendo tu pedido…'], [6, 'The Oracle está resumiendo lo que entendió…']]);
    try {
      const archivosB64 = await Promise.all(archivos.map(async (f) => ({ media_type: f.type, data: await aBase64(f) })));
      const r = await api('/api/verificador/entender', { method: 'POST', body: JSON.stringify({ texto: $('ver-texto').value, urls, preocupacion: nota, archivos: archivosB64 }) });
      if (!r.ok) {
        if (r.status === 400) { estado.textContent = r.data.error || 'Revisa tu pedido.'; return; }
        progreso(false); estado.textContent = '';
        boton.disabled = false;
        enviar(false);
        return;
      }
      progreso(false); estado.textContent = '';
      $('ver-oracle-resumen').textContent = r.data.resumen || '';
      const ul = $('ver-oracle-faltan');
      ul.textContent = '';
      (r.data.faltan || []).forEach((t) => ul.appendChild(crear('li', null, t)));
      categoriaActual = r.data.categoria || 'otro';
      preguntasSel.clear();
      const chips = $('ver-oracle-chips');
      chips.textContent = '';
      (r.data.preguntas || []).forEach((q) => {
        const b = crear('button', 'ver-chip', q);
        b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => { const on = !preguntasSel.has(q); if (on) preguntasSel.add(q); else preguntasSel.delete(q); b.setAttribute('aria-pressed', String(on)); });
        chips.appendChild(b);
      });
      $('ver-oracle-preguntas').hidden = !(r.data.preguntas || []).length;
      $('ver-oracle-si').hidden = r.data.tipo !== 'verificar_oferta';
      $('ver-oracle-confirma').hidden = false;
    } catch (err) {
      estado.textContent = err.message || 'Ocurrió un error. Intenta de nuevo.';
    } finally {
      progreso(false);
      boton.disabled = false;
      document.dispatchEvent(new CustomEvent('verificadora:listo'));
    }
  }

  async function enviar(continuar) {
    const estado = $('ver-estado');
    const boton = $('ver-enviar');
    $('ver-similar').hidden = true;
    $('ver-reporte').hidden = true;
    const nota = $('ver-nota').value;
    if (palabras(nota) > MAX_PALABRAS) { estado.textContent = 'Tu nota tiene más de ' + MAX_PALABRAS + ' palabras. Resúmela un poco.'; return; }
    limpiarEnlaces();
    const urls = $('ver-urls').value.split(/\s+/).map((u) => u.trim()).filter(Boolean);
    if (urls.length > MAX_URLS) { estado.textContent = 'Máximo 3 enlaces.'; return; }
    const cuerpo = { texto: $('ver-texto').value, urls, preocupacion: nota, continuar: continuar === true, categoria: categoriaActual };
    boton.disabled = true;
    document.dispatchEvent(new CustomEvent('verificadora:trabajando'));
    progreso(true, [[0, 'Leyendo lo que enviaste…'], [8, 'Buscando señales en fuentes públicas…'], [28, 'Armando tu reporte (casi listo)…']]);
    try {
      cuerpo.archivos = await Promise.all(archivos.map(async (f) => ({ media_type: f.type, data: await aBase64(f) })));
      const r = await api('/api/verificador', { method: 'POST', body: JSON.stringify(cuerpo) });
      if (r.status === 409 && r.data.similar) {
        estado.textContent = '';
        $('ver-similar-fecha').textContent = new Date(r.data.similar.creado_en).toLocaleDateString('es-PR');
        $('ver-ver-anterior').dataset.id = r.data.similar.id;
        $('ver-similar').hidden = false;
        return;
      }
      if (!r.ok) { estado.textContent = r.data.error || 'No se pudo completar el reporte.'; return; }
      progreso(false); estado.textContent = '';
      mostrarReporte(r.data.reporte);
      cargarSaldo();
      cargarReportes();
    } catch (err) {
      progreso(false); estado.textContent = err.message || 'Ocurrió un error. Intenta de nuevo.';
    } finally {
      progreso(false); boton.disabled = false;
    }
  }

  // Todo se pinta con textContent: lo que escribe la IA nunca se interpreta como HTML.
  function mostrarReporte(rep, esEjemplo) {
    const cont = $('ver-reporte');
    cont.textContent = '';
    if (esEjemplo) cont.appendChild(crear('p', 'ver-ejemplo', 'EJEMPLO: este reporte es ficticio y no gastó ningún uso.'));
    const nivel = NIVELES[rep.nivel] || NIVELES.informacion_insuficiente;
    const cab = crear('div', 'ver-rep-cab');
    cab.appendChild(crear('h3', 'ver-nivel ' + nivel[1], nivel[0]));
    cab.appendChild(crear('p', 'ver-rep-resumen', rep.resumen));
    cont.appendChild(cab);
    const grid = crear('div', 'ver-rep-grid');
    SECCIONES.forEach(([clave, titulo]) => {
      const items = rep[clave] || [];
      if (!items.length) return;
      const caja = crear('div', 'ver-sec ver-sec-' + clave);
      caja.appendChild(crear('h4', null, titulo));
      const ul = crear('ul');
      items.forEach((t) => ul.appendChild(crear('li', null, t)));
      caja.appendChild(ul);
      grid.appendChild(caja);
    });
    cont.appendChild(grid);
    if ((rep.fuentes || []).length) {
      const det = crear('details', 'ver-fuentes');
      det.appendChild(crear('summary', null, 'Fuentes consultadas (' + rep.fuentes.length + ')'));
      const ul = crear('ul');
      rep.fuentes.forEach((f) => {
        const li = crear('li');
        const a = crear('a', null, f.url);
        a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        li.appendChild(a);
        li.appendChild(document.createTextNode(' — ' + f.nota));
        ul.appendChild(li);
      });
      det.appendChild(ul);
      cont.appendChild(det);
    }
    cont.appendChild(crear('p', 'ver-aviso', rep.aviso));
    const acciones = crear('div', 'ver-acciones');
    const imp = crear('button', 'btn', 'Imprimir o guardar como PDF');
    imp.type = 'button';
    imp.addEventListener('click', () => window.print());
    const desc = crear('button', 'btn btn-alt', 'Descargar (.txt)');
    desc.type = 'button';
    desc.addEventListener('click', () => descargar(rep));
    acciones.appendChild(imp); acciones.appendChild(desc);
    cont.appendChild(acciones);
    cont.hidden = false;
    setTimeout(() => cont.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }

  function descargar(rep) {
    const lineas = ['REPORTE DEL VERIFICADOR DE CONFIANZA — Sabías que PR', '', (NIVELES[rep.nivel] || NIVELES.informacion_insuficiente)[0], rep.resumen, ''];
    SECCIONES.forEach(([k, t]) => { if ((rep[k] || []).length) { lineas.push(t.toUpperCase()); rep[k].forEach((x) => lineas.push('- ' + x)); lineas.push(''); } });
    (rep.fuentes || []).forEach((f) => lineas.push('Fuente: ' + f.url + ' — ' + f.nota));
    lineas.push('', rep.aviso);
    const url = URL.createObjectURL(new Blob([lineas.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'reporte-verificador.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let guardados = [];
  function mostrarGuardado(id) {
    const r = guardados.find((x) => x.id === id);
    if (r) mostrarReporte(r.resultado);
    else cargarReportes().then(() => { const x = guardados.find((y) => y.id === id); if (x) mostrarReporte(x.resultado); });
  }

  async function cargarReportes() {
    const r = await api('/api/verificador/reportes');
    const ul = $('ver-historial');
    ul.textContent = '';
    if (!r.ok) return;
    guardados = r.data.reportes || [];
    $('ver-historial-vacio').hidden = guardados.length > 0;
    ul.classList.remove('ver-historial-todo');
    guardados.forEach((g, idx) => {
      const li = crear('li', idx >= 4 ? 'ver-hist-extra' : null);
      const nv = NIVELES[g.resultado.nivel] || NIVELES.informacion_insuficiente;
      const b = crear('button', 'ver-hist-item');
      b.appendChild(crear('span', 'ver-hist-fecha', new Date(g.creado_en).toLocaleDateString('es-PR', { day: 'numeric', month: 'short', year: 'numeric' })));
      b.appendChild(crear('span', 'ver-hist-nivel ' + nv[1], nv[0]));
      b.type = 'button';
      b.addEventListener('click', () => mostrarReporte(g.resultado));
      li.appendChild(b);
      ul.appendChild(li);
    });
  }
})();
