// como-verificamos.js — página interactiva «Cómo verificamos» (varias IA, un solo criterio).
//  1. La tarea de la semana: las 4 IA hacen la MISMA tarea; se ve cada resultado (si es una app, se juega), las instrucciones y quién la hizo mejor.
//  2. El comparador «¿Coinciden?»: la misma pregunta a las 4 IA y dónde coinciden (data/ia-comparacion.json; si falta, un ejemplo ilustrativo).
//  3. Tarjetas que se voltean: «Lo que la IA no es» y preguntas frecuentes.
// Sin scripts en línea (la política de seguridad del sitio no los permite): todo se engancha desde aquí.
// Lo creado por las IA se muestra en un recuadro aislado (sandbox, sin permisos) y solo para ver y jugar: aquí no se ofrece descargar ni copiar.
(function () {
  'use strict';

  const $ = (sel, raiz) => (raiz || document).querySelector(sel);
  const $$ = (sel, raiz) => Array.from((raiz || document).querySelectorAll(sel));
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let RANK = null;
  let TAREA = null;
  let iaActiva = null;
  let pestana = 'jugar';

  async function leerJson(ruta) {
    try {
      const r = await fetch(ruta, { cache: 'no-cache' });
      return r.ok ? await r.json() : null;
    } catch (e) { return null; }
  }

  // ── 1. La tarea de la semana ────────────────────────────────────────────────
  const participan = () => TAREA.entregas.filter((e) => !e.no_participa);
  const aciertos = (e) => Object.entries(e.resultado || {}).filter(([k, v]) => k !== 'nota' && v === true).length;

  function pintarSemana() {
    if (!$('#semana')) return;
    if (!TAREA || !(TAREA.entregas || []).length) {
      $('#cv-instruccion').innerHTML = '<p class="cv-suave">La tarea de esta semana se publica cada domingo.</p>';
      return;
    }
    $('#cv-semana-fechas').innerHTML = 'Tarea del ' + esc(TAREA.fecha) + ' · se reemplaza el ' + esc(TAREA.vence) + '. Cada semana cambiamos la tarea y las preguntas.';
    $('#cv-instruccion').innerHTML = '<h3>' + esc(TAREA.titulo) + '</h3><p class="cv-suave">Esta fue la instrucción exacta que recibieron las 4 IA:</p><blockquote>' + esc(TAREA.instruccion) + '</blockquote>';
    const total = (TAREA.criterios || []).length;
    $('#cv-cias').innerHTML = TAREA.entregas.map((e) => (e.no_participa
      ? '<div class="cv-cia cv-cia-fuera cia-' + esc(e.ia) + '"><span class="cv-cia-nombre">' + esc(e.nombre) + '</span><span class="cv-cia-res">No participó</span></div>'
      : '<button type="button" class="cv-cia cia-' + esc(e.ia) + '" data-ia="' + esc(e.ia) + '" aria-pressed="false">'
        + '<span class="cv-cia-nombre">' + esc(e.nombre) + '</span>'
        + '<span class="cv-cia-res">' + aciertos(e) + ' de ' + total + ' cumplidos</span></button>')).join('');
    $('#cv-cias').addEventListener('click', (ev) => {
      const b = ev.target.closest('.cv-cia');
      if (b) { iaActiva = b.dataset.ia; pestana = 'jugar'; pintarEscenario(); }
    });
    pintarTablero();
    iaActiva = participan()[0].ia;
    pintarEscenario();
  }

    // Pantalla fija del juego (2026-11-24): el juego se dibuja siempre en un tamaño fijo (1000×860 en computadora, 420×820 en teléfono) y se escala para que se vea COMPLETO, sin barras de desplazamiento.
  function ajustarEscena() {
    const caja = document.getElementById('cv-escena');
    if (!caja) return;
    const fr = caja.firstElementChild;
    const ancho = caja.parentElement.clientWidth || 1000;
    const movil = ancho < 700;
    const W = movil ? 420 : 1000, H = movil ? 820 : 860;
    const k = Math.min(ancho / W, Math.max(window.innerHeight - 170, 420) / H, 1.15);
    fr.style.width = W + 'px'; fr.style.height = H + 'px'; fr.style.transform = 'scale(' + k + ')'; fr.style.transformOrigin = 'top left';
    caja.style.width = Math.round(W * k) + 'px'; caja.style.height = Math.round(H * k) + 'px';
  }
  window.addEventListener('resize', ajustarEscena);
  function pintarEscenario() {
    const e = TAREA.entregas.find((x) => x.ia === iaActiva);
    const cont = $('#cv-escenario');
    if (!e || !cont) return;
    $$('.cv-cia').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ia === iaActiva)));
    const tipo = TAREA.tipo || 'app';
    const pest = [['jugar', { app: 'Jugar', documento: 'Leer', diagrama: 'Ver' }[tipo]], ['codigo', tipo === 'documento' ? 'Ver el texto' : 'Ver el código'], ['desempeno', 'Desempeño']];
    cont.innerHTML = '<div class="cv-pest" role="tablist">' + pest.map(([k, t]) => '<button type="button" role="tab" class="cv-tab' + (k === pestana ? ' activo' : '') + '" data-pest="' + k + '" aria-selected="' + (k === pestana) + '">' + t + '</button>').join('') + '</div>'
      + '<div class="cv-cuerpo" id="cv-cuerpo"></div>';
    $$('.cv-tab', cont).forEach((t) => t.addEventListener('click', () => { pestana = t.dataset.pest; pintarEscenario(); }));
    const cuerpo = $('#cv-cuerpo');
    if (pestana === 'jugar') {
      const nota = { app: 'Se juega aquí mismo.', documento: 'Se lee aquí mismo.', diagrama: 'Se ve aquí mismo.' }[tipo];
      const marco = '<iframe class="cv-juego cv-' + esc(tipo) + '" title="Obra de ' + esc(e.nombre) + '" src="semana/' + esc(e.archivo) + '" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>';
      cuerpo.innerHTML = (tipo === 'app' ? '<div class="cv-escena" id="cv-escena">' + marco + '</div>' : marco)
        + '<p class="cv-suave">Esto lo creó ' + esc(e.nombre) + ' con la instrucción de arriba, sin cambios. ' + nota + '</p>';
      ajustarEscena();
    } else if (pestana === 'codigo') {
      cuerpo.innerHTML = '<p class="cv-suave">Este es ' + (tipo === 'documento' ? 'el texto' : 'el código') + ' tal como lo escribió ' + esc(e.nombre) + '. Es solo para leerlo.</p><pre class="cv-codigo" id="cv-codigo" tabindex="0">Cargando…</pre>';
      const pre = $('#cv-codigo');
      ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach((ev) => pre.addEventListener(ev, (x) => x.preventDefault()));
      fetch('semana/' + (e.codigo || e.archivo), { cache: 'no-cache' }).then((r) => r.text()).then((t) => { pre.textContent = t; }).catch(() => { pre.textContent = 'No se pudo cargar el código.'; });
    } else {
      cuerpo.innerHTML = desempeno(e);
    }
  }

  function desempeno(e) {
    const f = RANK && (RANK.semanal || []).find((x) => x.ia === e.ia);
    const lista = (items, vacio) => (items && items.length ? '<ul>' + items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul>' : '<p class="cv-suave">' + vacio + '</p>');
    let html = '<div class="cv-dos">';
    html += '<div><h4>Esta tarea</h4><p>' + esc(e.resultado.nota) + '</p><p class="cv-suave">Modelo: ' + esc(e.modelo) + ' · Tiempo: ' + esc(e.segundos) + ' s · Costo: $' + esc(Number(e.costo).toFixed(3)) + ' · ' + (TAREA.tipo === 'documento' ? esc(e.palabras) + ' palabras' : esc(e.lineas) + ' líneas de código') + '</p></div>';
    if (f) {
      html += '<div><h4>Ranking semanal del Oráculo</h4><div class="cv-pista"><span class="cv-relleno visible" style="--ancho:' + Math.round(f.puntaje) + '%"></span></div>'
        + '<p><strong>' + esc(f.puntaje) + '</strong> <span class="cv-suave">' + (f.cambio > 0 ? '▲ ' + f.cambio : f.cambio < 0 ? '▼ ' + Math.abs(f.cambio) : '') + '</span></p>'
        + '<h4>Dónde destaca</h4>' + lista(f.destaca, 'Esta semana no destacó en nada en particular.') + '<h4>Dónde flojea</h4>' + lista(f.flojea, 'Esta semana no se detectó nada flojo.') + '</div>';
    }
    html += '</div>';
    const p = RANK && RANK.prompts && (RANK.prompts.orden || []).find((o) => o.ia === e.ia);
    if (p) html += '<p class="cv-suave"><strong>Medición propia (instrucciones):</strong> ' + esc(p.puntaje) + ' ± ' + esc(p.intervalo) + ' · ' + (RANK.prompts.ganador_claro ? 'hay una diferencia clara entre la primera y las demás.' : 'todavía no hay una ganadora clara: los márgenes de error se cruzan.') + '</p>';
    if (RANK && RANK.actualizado) html += '<p class="cv-suave">Actualizado: ' + esc(RANK.actualizado) + ' · Los puntajes cambian cada semana y no son una verdad absoluta.</p>';
    return html;
  }

  function pintarTablero() {
    const t = $('#cv-tablero');
    const es = participan();
    let html = '<h3>¿Quién la hizo mejor?</h3><div class="cv-grid" style="--n:' + es.length + '"><span></span>'
      + es.map((e) => '<span class="cv-cab"><img src="images/ia/' + esc(e.ia) + '.svg" alt="" width="18" height="18"> ' + esc(e.nombre) + '</span>').join('');
    TAREA.criterios.forEach((c) => {
      html += '<span class="cv-crit">' + esc(c.texto) + '</span>' + es.map((e) => '<span class="cv-celda ' + (e.resultado[c.id] ? 'si' : 'no') + '" aria-label="' + (e.resultado[c.id] ? 'Sí' : 'No') + '">' + (e.resultado[c.id] ? '✔' : '✖') + '</span>').join('');
    });
    html += '</div><h3 class="cv-sub3">Resultados en pocas palabras</h3><ul class="cv-resumen">' + TAREA.entregas.filter((e) => e.no_participa).map((e) => '<li><strong>' + esc(e.nombre) + '.</strong> No participó: ' + esc(e.no_participa) + '</li>').join('') + es.map((e) => '<li><strong>' + esc(e.nombre) + '.</strong> ' + esc(e.resultado.nota)
      + ' <span class="cv-suave">(' + esc(e.modelo) + ' · ' + esc(e.segundos) + ' s · $' + esc(Number(e.costo).toFixed(3)) + ' · ' + (TAREA.tipo === 'documento' ? esc(e.palabras) + ' palabras' : esc(e.lineas) + ' líneas') + ')</span></li>').join('') + '</ul>';
    if (TAREA.nivel_etiqueta) html += '<p class="cv-nivel"><strong>Competencia justa:</strong> en esta tarea las 4 IA usaron <span>' + esc(TAREA.nivel_etiqueta) + '</span>.</p>';
    html += '<h3 class="cv-sub3">Veredicto</h3><p class="cv-veredicto-txt">' + esc(TAREA.veredicto) + '</p><p class="cv-suave">' + esc(TAREA.nota) + '</p><p class="cv-suave">Costo real de la tarea con las 4 IA: $' + esc(Number(TAREA.costo_total).toFixed(2)) + '.</p>';
    t.innerHTML = html;
  }

  // ── 2. El comparador (ejemplo REAL o, si no hay, ilustrativo) ───────────────
  const ILUSTRATIVO = {
    real: false,
    pregunta: '¿Quién escribió «Don Quijote de la Mancha» y cuándo se publicó?',
    respuestas: [
      { ia: 'chatgpt', nombre: 'ChatGPT', texto: 'Lo escribió Miguel de Cervantes. La primera parte salió en 1605 y la segunda en 1615.' },
      { ia: 'claude', nombre: 'Claude', texto: 'Su autor es Miguel de Cervantes Saavedra. Primera parte: 1605. Segunda parte: 1615.' },
      { ia: 'gemini', nombre: 'Gemini', texto: 'Fue escrito por Cervantes y publicado en 1605.' },
      { ia: 'perplexity', nombre: 'Perplexity', texto: 'La obra es de Miguel de Cervantes; la primera parte apareció en 1604.' },
    ],
    hechos: [
      { id: 'autor', titulo: 'Quién lo escribió', veredicto: 'ok', coinciden: 4, total: 4, texto: 'Las 4 coinciden y dan la misma persona. Con eso hay confianza alta, pero igual se confirma con una fuente.' },
      { id: 'primera', titulo: 'Año de la primera parte', veredicto: 'alerta', coinciden: 3, total: 4, texto: 'Tres dicen 1605 y una dice 1604. Esa diferencia es la señal: una persona revisa la fuente primaria antes de publicar. (Algunas fuentes citan la fecha de la licencia, no la de la publicación.)' },
      { id: 'segunda', titulo: 'Año de la segunda parte', veredicto: 'parcial', coinciden: 2, total: 2, texto: 'Solo dos IA lo mencionan y coinciden. Las otras dos no dijeron nada: no es un error, pero tampoco una confirmación completa.' },
    ],
    marcas: {
      autor: { chatgpt: 'Miguel de Cervantes', claude: 'Miguel de Cervantes Saavedra', gemini: 'Cervantes', perplexity: 'Miguel de Cervantes' },
      primera: { chatgpt: '1605', claude: '1605', gemini: '1605', perplexity: '1604' },
      segunda: { chatgpt: '1615', claude: '1615' },
    },
  };
  let COMP = ILUSTRATIVO;

  function textoConDatos(r) {
    const hallados = [];
    Object.keys(COMP.marcas || {}).forEach((hecho) => {
      const frag = (COMP.marcas[hecho] || {})[r.ia];
      const i = frag ? r.texto.indexOf(frag) : -1;
      if (i >= 0) hallados.push({ i, f: frag, hecho });
    });
    hallados.sort((x, y) => x.i - y.i);
    let pos = 0, html = '';
    hallados.forEach((h) => {
      if (h.i < pos) return;
      html += esc(r.texto.slice(pos, h.i)) + '<span role="button" tabindex="0" class="cv-dato" data-hecho="' + esc(h.hecho) + '">' + esc(h.f) + '</span>';
      pos = h.i + h.f.length;
    });
    return html + esc(r.texto.slice(pos));
  }

  function pintarComparador() {
    const cont = $('#cv-comparador');
    if (!cont) return;
    $('#cv-pregunta').textContent = COMP.pregunta;
    $('#cv-columnas').innerHTML = COMP.respuestas.map((r) => '<article class="cv-col"><h3 class="cv-col-cab cia-' + esc(r.ia) + '"><span class="cv-col-nombre">' + esc(r.nombre) + '</span></h3><p>'
      + textoConDatos(r).replace(/\n/g, '<br>') + '</p>' + (r.aviso ? '<p class="cv-suave cv-aviso-ia">' + esc(r.aviso) + '</p>' : '') + '</article>').join('');
    $('#cv-hechos').innerHTML = COMP.hechos.map((h) => '<button type="button" class="cv-chip" data-hecho="' + esc(h.id) + '" aria-pressed="false">' + esc(h.titulo) + '</button>').join('');
    if (COMP.real) {
      const aviso = $('#cv-aviso');
      if (aviso) aviso.innerHTML = '<strong>Ejemplo real.</strong> Preguntamos lo mismo a las 4 IA. Estas son sus respuestas, sin el formato. Una persona eligió qué datos resaltar y verificó el resultado. <span class="cv-suave">Consultado el ' + esc(COMP.fecha) + '.</span>';
      const pie = $('#cv-pie-comp');
      if (pie) pie.innerHTML = '<p class="cv-suave"><strong>Verificación humana:</strong> ' + esc(COMP.verificacion_humana) + '</p>'
        + (COMP.costo_total != null ? '<p class="cv-suave">Costo real de esta consulta a las 4 IA: $' + esc(Number(COMP.costo_total).toFixed(2)) + '.</p>' : '');
    }
    if (!cont.dataset.enlazado) {
      cont.dataset.enlazado = '1';
      cont.addEventListener('click', (e) => { const b = e.target.closest('[data-hecho]'); if (b) elegirHecho(b.dataset.hecho); });
      cont.addEventListener('keydown', (e) => {
        const b = e.target.closest('.cv-dato');
        if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); elegirHecho(b.dataset.hecho); }
      });
    }
  }

  function elegirHecho(clave) {
    const h = COMP.hechos.find((x) => x.id === clave);
    if (!h) return;
    $$('#cv-comparador [data-hecho]').forEach((b) => {
      const on = b.dataset.hecho === clave;
      b.classList.toggle('activo', on);
      if (b.classList.contains('cv-chip')) b.setAttribute('aria-pressed', String(on));
    });
    const caja = $('#cv-veredicto');
    caja.className = 'cv-veredicto cv-' + h.veredicto;
    const icono = { ok: '✔', alerta: '⚠', parcial: '◐' }[h.veredicto];
    caja.innerHTML = '<strong>' + icono + ' <span class="cv-num">Coinciden ' + h.coinciden + ' de ' + h.total + '</span></strong><p>' + esc(h.texto) + '</p>';
  }

  // ── 3. Tarjetas que se voltean ──────────────────────────────────────────────
  function activarTarjetas() {
    $$('.cv-carta').forEach((c) => c.addEventListener('click', () => {
      const on = c.getAttribute('aria-pressed') !== 'true';
      c.setAttribute('aria-pressed', String(on));
      c.classList.toggle('volteada', on);
    }));
  }

  async function iniciar() {
    [RANK, TAREA] = await Promise.all([leerJson('data/ia-rankings.json'), leerJson('data/tarea-semanal.json')]);
    const c = await leerJson('data/ia-comparacion.json');
    if (c) COMP = Object.assign({ real: true }, c);
    pintarSemana();
    pintarComparador();
    activarTarjetas();
    elegirHecho(COMP.hechos[COMP.real ? 2 : 1].id);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
