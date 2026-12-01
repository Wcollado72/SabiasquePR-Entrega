/* ============================================================
   accesibilidad.js — Panel de accesibilidad de Sabías que PR (2026-11-22)
   Cada persona ajusta el sitio a su necesidad y el ajuste se recuerda en su aparato (localStorage, clave 'sqpr-a11y').
   No envía nada a ningún servidor y no usa servicios externos. Opciones:
     tamaño de letra, contraste, fuente legible (dislexia), espaciado de texto (WCAG 1.4.12), subrayar enlaces,
     pausar animaciones, cursor grande, modo lectura sencilla, regla de lectura y lectura en voz alta (voz del propio navegador).
   El propio panel cumple lo que ofrece: se opera con teclado, tiene nombres accesibles, anuncia los cambios y respeta Esc.
   ============================================================ */
(function () {
  'use strict';
  var CLAVE = 'sqpr-a11y';
  var TAMANOS = [100, 115, 130, 150, 175, 200];
  var DEFECTO = { tam: 0, contraste: 'normal', fuente: false, espaciado: false, subrayar: false, sinmov: false, cursor: false, lectura: false, regla: false };
  var pref = Object.assign({}, DEFECTO);
  try { var g = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (g && typeof g === 'object') Object.keys(DEFECTO).forEach(function (k) { if (k in g && typeof g[k] === typeof DEFECTO[k]) pref[k] = g[k]; }); } catch (e) { /* sin almacenamiento: se usa lo predeterminado */ }

  var TXT = {
    es: {
      boton: 'Accesibilidad', titulo: 'Opciones de accesibilidad', cerrar: 'Cerrar', restablecer: 'Restablecer todo',
      nota: 'Tus ajustes se guardan solo en este aparato. No se envían a ningún servidor.',
      tam: 'Tamaño del texto', menos: 'Hacer el texto más pequeño', mas: 'Hacer el texto más grande', actual: 'Texto al',
      contraste: 'Contraste', c_normal: 'Normal', c_oscuro: 'Alto contraste oscuro', c_claro: 'Alto contraste claro',
      fuente: 'Fuente legible (ayuda con la dislexia)', espaciado: 'Más espacio entre letras, palabras y líneas', subrayar: 'Subrayar todos los enlaces',
      sinmov: 'Pausar animaciones y movimiento', cursor: 'Cursor grande', lectura: 'Modo de lectura sencilla', regla: 'Regla de lectura (resalta la línea)',
      voz: 'Escuchar esta página', escuchar: 'Escuchar', pausar: 'Pausar', seguir: 'Continuar', detener: 'Detener', vel: 'Velocidad de la voz', lenta: 'Lenta', normal: 'Normal', rapida: 'Rápida',
      sinvoz: 'Tu navegador no tiene voz integrada. Prueba con Chrome, Edge o Safari.', leyendo: 'Leyendo la página…', fin: 'Lectura terminada.',
      declaracion: 'Declaración de accesibilidad', activado: 'activado', desactivado: 'desactivado', restablecido: 'Se restablecieron todos los ajustes.'
    },
    en: {
      boton: 'Accessibility', titulo: 'Accessibility options', cerrar: 'Close', restablecer: 'Reset everything',
      nota: 'Your settings are saved only on this device. They are not sent to any server.',
      tam: 'Text size', menos: 'Make text smaller', mas: 'Make text larger', actual: 'Text at',
      contraste: 'Contrast', c_normal: 'Normal', c_oscuro: 'High contrast dark', c_claro: 'High contrast light',
      fuente: 'Readable font (helps with dyslexia)', espaciado: 'More space between letters, words and lines', subrayar: 'Underline all links',
      sinmov: 'Pause animations and motion', cursor: 'Large cursor', lectura: 'Simple reading mode', regla: 'Reading ruler (highlights the line)',
      voz: 'Listen to this page', escuchar: 'Listen', pausar: 'Pause', seguir: 'Resume', detener: 'Stop', vel: 'Voice speed', lenta: 'Slow', normal: 'Normal', rapida: 'Fast',
      sinvoz: 'Your browser has no built-in voice. Try Chrome, Edge or Safari.', leyendo: 'Reading the page…', fin: 'Reading finished.',
      declaracion: 'Accessibility statement', activado: 'on', desactivado: 'off', restablecido: 'All settings were reset.'
    }
  };
  function idioma() { try { if (localStorage.getItem('sqpr-lang') === 'en') return 'en'; } catch (e) { /* español */ } return (document.documentElement.lang || 'es').slice(0, 2) === 'en' ? 'en' : 'es'; }
  function t(k) { return (TXT[idioma()] || TXT.es)[k] || TXT.es[k] || k; }

  var html = document.documentElement;
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(pref)); } catch (e) { /* sin almacenamiento */ } }
  function aplicar() {
    html.style.fontSize = pref.tam > 0 ? TAMANOS[pref.tam] + '%' : '';
    html.setAttribute('data-a11y-contraste', pref.contraste === 'normal' ? '' : pref.contraste);
    if (pref.contraste === 'normal') html.removeAttribute('data-a11y-contraste');
    [['fuente', 'a11y-fuente'], ['espaciado', 'a11y-espaciado'], ['subrayar', 'a11y-subrayar'], ['sinmov', 'a11y-sinmov'], ['cursor', 'a11y-cursor'], ['lectura', 'a11y-lectura']]
      .forEach(function (p) { html.classList.toggle(p[1], !!pref[p[0]]); });
    reglaActualizar();
  }
  aplicar();   // lo antes posible: sin parpadeo al cargar

  // ── regla de lectura ──
  var regla = null;
  function reglaActualizar() {
    if (!pref.regla) { if (regla) { regla.remove(); regla = null; } return; }
    if (!regla) {
      regla = document.createElement('div'); regla.id = 'a11y-regla'; regla.setAttribute('aria-hidden', 'true'); document.body && document.body.appendChild(regla);
      document.addEventListener('mousemove', moverRegla, { passive: true });
      document.addEventListener('focusin', moverReglaFoco);
    }
  }
  function moverRegla(ev) { if (regla) regla.style.top = Math.max(0, ev.clientY - 20) + 'px'; }
  function moverReglaFoco(ev) { if (regla && ev.target && ev.target.getBoundingClientRect) { var r = ev.target.getBoundingClientRect(); regla.style.top = Math.max(0, r.top + r.height / 2 - 20) + 'px'; } }

  // ── voz (voz del propio navegador; gratis y sin enviar nada) ──
  var voz = { vel: 1, activa: false };
  function textoPagina() {
    var main = document.getElementById('main-content') || document.querySelector('main') || document.body;
    var clon = main.cloneNode(true);
    Array.prototype.forEach.call(clon.querySelectorAll('script,style,nav,[aria-hidden="true"],.cart-drawer,form,button,.skip-nav'), function (n) { n.remove(); });
    return (clon.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function hablar(estado) {
    if (!('speechSynthesis' in window)) { anunciar(t('sinvoz')); return; }
    var s = window.speechSynthesis;
    if (estado === 'detener') { s.cancel(); voz.activa = false; anunciar(t('fin')); actualizarVoz(); return; }
    if (estado === 'pausar') { s.pause(); actualizarVoz('pausa'); return; }
    if (estado === 'seguir') { s.resume(); actualizarVoz(); return; }
    s.cancel();
    var texto = textoPagina(); if (!texto) return;
    var trozos = texto.match(/[^.!?]+[.!?]?/g) || [texto], i = 0, lang = idioma() === 'en' ? 'en-US' : 'es-ES';
    voz.activa = true; anunciar(t('leyendo')); actualizarVoz();
    (function siguiente() {
      if (!voz.activa || i >= trozos.length) { voz.activa = false; anunciar(t('fin')); actualizarVoz(); return; }
      var u = new SpeechSynthesisUtterance(trozos[i++].trim()); u.lang = lang; u.rate = voz.vel;
      u.onend = siguiente; u.onerror = function () { voz.activa = false; actualizarVoz(); };
      s.speak(u);
    })();
  }
  function actualizarVoz(pausa) {
    var b = document.getElementById('a11y-voz-estado'); if (!b) return;
    b.textContent = voz.activa ? (pausa ? t('pausar') : t('leyendo')) : '';
  }

  // ── región para anunciar cambios a lectores de pantalla ──
  var aviso = null;
  function anunciar(msg) { if (!aviso) return; aviso.textContent = ''; setTimeout(function () { aviso.textContent = msg; }, 30); }

  // ── panel ──
  var panel, boton, ultimoFoco;
  function interruptor(id, clave, etiqueta) {
    return '<button type="button" class="a11y-switch" role="switch" id="a11y-sw-' + id + '" data-clave="' + clave + '" aria-checked="' + (pref[clave] ? 'true' : 'false') + '"><span class="a11y-switch-caja" aria-hidden="true"></span><span>' + etiqueta + '</span></button>';
  }
  function construir() {
    boton = document.createElement('button');
    boton.type = 'button'; boton.id = 'a11y-boton'; boton.className = 'a11y-boton';
    boton.setAttribute('aria-expanded', 'false'); boton.setAttribute('aria-controls', 'a11y-panel');
    boton.innerHTML = '<svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="4.5" r="2.2" fill="currentColor"/><path d="M4 8.5h16M12 8.5v5.5m0 0-3.5 6.5M12 14l3.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="a11y-boton-txt"></span>';
    document.body.appendChild(boton);

    panel = document.createElement('div');
    panel.id = 'a11y-panel'; panel.className = 'a11y-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'a11y-titulo'); panel.hidden = true;
    document.body.appendChild(panel);

    aviso = document.createElement('div'); aviso.className = 'visually-hidden'; aviso.setAttribute('role', 'status'); aviso.setAttribute('aria-live', 'polite'); aviso.id = 'a11y-aviso';
    document.body.appendChild(aviso);

    boton.addEventListener('click', function () { panel.hidden ? abrir() : cerrar(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !panel.hidden) { cerrar(); } });
    pintar();
  }
  function pintar() {
    boton.querySelector('.a11y-boton-txt').textContent = t('boton');
    boton.setAttribute('aria-label', t('boton'));
    var c = pref.contraste;
    panel.innerHTML =
      '<div class="a11y-cab"><h2 id="a11y-titulo" tabindex="-1">' + t('titulo') + '</h2><button type="button" class="a11y-x" data-acc="cerrar" aria-label="' + t('cerrar') + '">✕</button></div>' +
      '<p class="a11y-nota">' + t('nota') + '</p>' +
      '<fieldset class="a11y-grupo"><legend>' + t('tam') + '</legend><div class="a11y-fila">' +
        '<button type="button" data-acc="menos" aria-label="' + t('menos') + '">A−</button>' +
        '<output id="a11y-tam" aria-live="polite">' + TAMANOS[pref.tam] + '%</output>' +
        '<button type="button" data-acc="mas" aria-label="' + t('mas') + '">A+</button></div></fieldset>' +
      '<fieldset class="a11y-grupo"><legend>' + t('contraste') + '</legend><div class="a11y-opciones">' +
        ['normal', 'oscuro', 'claro'].map(function (v) { return '<button type="button" class="a11y-op" data-acc="contraste" data-v="' + v + '" aria-pressed="' + (c === v) + '">' + t('c_' + v) + '</button>'; }).join('') + '</div></fieldset>' +
      '<div class="a11y-grupo">' + interruptor('fuente', 'fuente', t('fuente')) + interruptor('espaciado', 'espaciado', t('espaciado')) + interruptor('subrayar', 'subrayar', t('subrayar')) +
        interruptor('sinmov', 'sinmov', t('sinmov')) + interruptor('cursor', 'cursor', t('cursor')) + interruptor('lectura', 'lectura', t('lectura')) + interruptor('regla', 'regla', t('regla')) + '</div>' +
      '<fieldset class="a11y-grupo"><legend>' + t('voz') + '</legend><div class="a11y-fila">' +
        '<button type="button" data-acc="voz-escuchar">▶ ' + t('escuchar') + '</button><button type="button" data-acc="voz-pausar">⏸ ' + t('pausar') + '</button><button type="button" data-acc="voz-seguir">⏯ ' + t('seguir') + '</button><button type="button" data-acc="voz-detener">⏹ ' + t('detener') + '</button></div>' +
        '<label class="a11y-vel">' + t('vel') + ' <select id="a11y-vel"><option value="0.8">' + t('lenta') + '</option><option value="1" selected>' + t('normal') + '</option><option value="1.3">' + t('rapida') + '</option></select></label>' +
        '<span id="a11y-voz-estado" class="a11y-nota"></span></fieldset>' +
      '<div class="a11y-pie"><button type="button" class="a11y-reset" data-acc="reset">' + t('restablecer') + '</button><a href="accesibilidad.html">' + t('declaracion') + '</a></div>';
    panel.querySelector('#a11y-vel').value = String(voz.vel);
  }
  function abrir() { ultimoFoco = document.activeElement; panel.hidden = false; boton.setAttribute('aria-expanded', 'true'); var h = panel.querySelector('#a11y-titulo'); if (h) h.focus(); }
  function cerrar() { panel.hidden = true; boton.setAttribute('aria-expanded', 'false'); boton.focus(); }

  function clic(ev) {
    var b = ev.target.closest('[data-acc],[data-clave]'); if (!b || !panel.contains(b)) return;
    var acc = b.getAttribute('data-acc');
    if (b.hasAttribute('data-clave')) {
      var k = b.getAttribute('data-clave'); pref[k] = !pref[k]; b.setAttribute('aria-checked', pref[k] ? 'true' : 'false'); guardar(); aplicar();
      anunciar(b.textContent.trim() + ': ' + (pref[k] ? t('activado') : t('desactivado'))); return;
    }
    if (acc === 'cerrar') cerrar();
    else if (acc === 'mas' || acc === 'menos') { pref.tam = Math.max(0, Math.min(TAMANOS.length - 1, pref.tam + (acc === 'mas' ? 1 : -1))); guardar(); aplicar(); panel.querySelector('#a11y-tam').textContent = TAMANOS[pref.tam] + '%'; anunciar(t('actual') + ' ' + TAMANOS[pref.tam] + '%'); }
    else if (acc === 'contraste') { pref.contraste = b.getAttribute('data-v'); guardar(); aplicar(); Array.prototype.forEach.call(panel.querySelectorAll('[data-acc="contraste"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); anunciar(t('contraste') + ': ' + b.textContent.trim()); }
    else if (acc === 'voz-escuchar') hablar('iniciar');
    else if (acc === 'voz-pausar') hablar('pausar');
    else if (acc === 'voz-seguir') hablar('seguir');
    else if (acc === 'voz-detener') hablar('detener');
    else if (acc === 'reset') { pref = Object.assign({}, DEFECTO); guardar(); aplicar(); hablar('detener'); pintar(); anunciar(t('restablecido')); }
  }

  function iniciar() {
    construir();
    panel.addEventListener('click', clic);
    panel.addEventListener('change', function (ev) { if (ev.target.id === 'a11y-vel') voz.vel = parseFloat(ev.target.value) || 1; });
    reglaActualizar();
    // si cambia el idioma del sitio, el panel cambia con él
    new MutationObserver(function () { pintar(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    window.addEventListener('storage', function (ev) { if (ev.key === 'sqpr-lang') pintar(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.sqprAccesibilidad = { abrir: function () { if (panel) abrir(); }, preferencias: function () { return Object.assign({}, pref); } };
})();
