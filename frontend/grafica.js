// ============================================================
// grafica.js — Sabías que PR · Gráfica de líneas interactiva (sin librerías)
// ============================================================
// Se usa desde recurso.js cuando el cuerpo de un contenido trae un bloque:
//   [[grafica {"titulo":"…","series":[{"nombre":"…","unidad":" %","puntos":[[0,"Dic 2025",5.7],…]}],"nota":"…"}]]
// Cada punto es [posición en el eje (número), etiqueta, valor]. Si hay más de una serie, salen pestañas.
// Accesible: cada punto se alcanza con el teclado (Tab), el valor sale al pasar el cursor, al enfocar o al tocar,
// y siempre hay una tabla con los datos («Ver los datos»). No usa estilos en línea (CSP).
// ============================================================

(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const W = 680, H = 340, M = { t: 24, r: 28, b: 52, l: 56 };

  function h(tag, attrs, texto) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (texto != null) e.textContent = texto;
    return e;
  }
  function s(tag, attrs, texto) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (texto != null) e.textContent = texto;
    return e;
  }
  function fmt(v) {
    return (Math.round(v * 10) / 10).toLocaleString('es-PR', { minimumFractionDigits: Number.isInteger(v) ? 0 : 1, maximumFractionDigits: 1 });
  }
  function escala(valores) {
    let min = Math.min.apply(null, valores), max = Math.max.apply(null, valores);
    if (min === max) { min -= 1; max += 1; }
    const paso = (max - min) / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(paso)));
    const bonito = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; }).find(function (p) { return p >= paso; }) || paso;
    const lo = Math.floor(min / bonito) * bonito, hi = Math.ceil(max / bonito) * bonito;
    const marcas = [];
    for (let v = lo; v <= hi + bonito / 1000; v += bonito) marcas.push(Math.round(v * 100) / 100);
    return { lo: lo, hi: hi, marcas: marcas };
  }

  // Barras horizontales (tipo "barras"): cada punto es [posición, etiqueta, valor].
  function dibujarBarras(spec, indice, svg, tabla, cuerpoTabla) {
    const serie = spec.series[indice];
    const pts = serie.puntos.slice().sort(function (a, b) { return a[0] - b[0]; });
    const FILA = 58, ML = 168, MR = 84, MT = 16;
    const alto = MT + pts.length * FILA + 12;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + alto);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('aria-label', spec.titulo + '. ' + serie.nombre + ': ' + pts.map(function (p) { return p[1] + ' ' + fmt(p[2]) + (serie.unidad || ''); }).join(', ') + '.');
    const max = Math.max.apply(null, pts.map(function (p) { return p[2]; })) || 1;
    const ancho = W - ML - MR;
    svg.appendChild(s('line', { x1: ML, x2: ML, y1: MT, y2: alto - 12, class: 'gr-rejilla' }));
    pts.forEach(function (p, i) {
      const y = MT + i * FILA, largo = Math.max(3, (p[2] / max) * ancho);
      svg.appendChild(s('text', { x: ML - 12, y: y + 30, class: 'gr-eje gr-eje-y', 'text-anchor': 'end' }, p[1]));
      const r = s('rect', { x: ML, y: y + 8, width: largo.toFixed(1), height: 32, rx: 4, class: 'gr-barra', tabindex: 0, role: 'img', 'aria-label': p[1] + ': ' + fmt(p[2]) + (serie.unidad || '') });
      r.addEventListener('keydown', function (ev) {
        const rs = svg.querySelectorAll('.gr-barra');
        if ((ev.key === 'ArrowDown' || ev.key === 'ArrowRight') && rs[i + 1]) { ev.preventDefault(); rs[i + 1].focus(); }
        if ((ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') && rs[i - 1]) { ev.preventDefault(); rs[i - 1].focus(); }
      });
      svg.appendChild(r);
      svg.appendChild(s('text', { x: ML + largo + 10, y: y + 30, class: 'gr-ultimo' }, fmt(p[2]) + (serie.unidad || '')));
    });
    while (cuerpoTabla.firstChild) cuerpoTabla.removeChild(cuerpoTabla.firstChild);
    pts.forEach(function (p) {
      const tr = h('tr');
      tr.appendChild(h('th', { scope: 'row' }, p[1]));
      tr.appendChild(h('td', null, fmt(p[2]) + (serie.unidad || '')));
      cuerpoTabla.appendChild(tr);
    });
    tabla.querySelector('caption').textContent = serie.nombre;
  }

  function dibujar(spec, indice, svg, tabla, cuerpoTabla) {
    if (spec.tipo === 'barras') return dibujarBarras(spec, indice, svg, tabla, cuerpoTabla);
    const serie = spec.series[indice];
    const pts = serie.puntos.slice().sort(function (a, b) { return a[0] - b[0]; });
    const xs = pts.map(function (p) { return p[0]; });
    const xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs);
    const sc = escala(pts.map(function (p) { return p[2]; }));
    const X = function (x) { return M.l + (xMax === xMin ? 0.5 : (x - xMin) / (xMax - xMin)) * (W - M.l - M.r); };
    const Y = function (v) { return M.t + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - M.t - M.b); };

    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('aria-label', spec.titulo + '. ' + serie.nombre + ': ' + pts.map(function (p) { return p[1] + ' ' + fmt(p[2]) + (serie.unidad || ''); }).join(', ') + '.');

    sc.marcas.forEach(function (m) {
      svg.appendChild(s('line', { x1: M.l, x2: W - M.r, y1: Y(m), y2: Y(m), class: 'gr-rejilla' }));
      svg.appendChild(s('text', { x: M.l - 10, y: Y(m) + 4, class: 'gr-eje gr-eje-y', 'text-anchor': 'end' }, fmt(m)));
    });
    const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[2]).toFixed(1); }).join(' ');
    svg.appendChild(s('path', { d: d + ' L' + X(pts[pts.length - 1][0]).toFixed(1) + ' ' + (H - M.b) + ' L' + X(pts[0][0]).toFixed(1) + ' ' + (H - M.b) + ' Z', class: 'gr-area' }));
    svg.appendChild(s('path', { d: d, class: 'gr-linea' }));

    const tip = s('g', { class: 'gr-tip', visibility: 'hidden', 'aria-hidden': 'true' });
    const tipRect = s('rect', { rx: 6, ry: 6, width: 196, height: 44, class: 'gr-tip-caja' });
    const tipT1 = s('text', { class: 'gr-tip-t1', x: 10, y: 18 });
    const tipT2 = s('text', { class: 'gr-tip-t2', x: 10, y: 36 });
    tip.appendChild(tipRect); tip.appendChild(tipT1); tip.appendChild(tipT2);

    let fijo = null;
    function mostrar(p, g) {
      const cx = X(p[0]), cy = Y(p[2]);
      const ancho = 196;
      let tx = cx - ancho / 2; tx = Math.max(M.l, Math.min(W - M.r - ancho, tx));
      let ty = cy - 58; if (ty < 4) ty = cy + 14;
      tip.setAttribute('transform', 'translate(' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ')');
      tipT1.textContent = p[1];
      tipT2.textContent = serie.nombre.split(' (')[0] + ': ' + fmt(p[2]) + (serie.unidad || '');
      tip.setAttribute('visibility', 'visible');
      Array.prototype.forEach.call(svg.querySelectorAll('.gr-punto'), function (c) { c.classList.remove('gr-activo'); });
      if (g) g.classList.add('gr-activo');
    }
    function ocultar() {
      if (fijo) return;
      tip.setAttribute('visibility', 'hidden');
      Array.prototype.forEach.call(svg.querySelectorAll('.gr-punto'), function (c) { c.classList.remove('gr-activo'); });
    }

    pts.forEach(function (p, i) {
      svg.appendChild(s('text', { x: X(p[0]), y: H - M.b + 22, class: 'gr-eje gr-eje-x', 'text-anchor': 'middle' }, p[1]));
      const c = s('circle', { cx: X(p[0]), cy: Y(p[2]), r: 6, class: 'gr-punto', tabindex: 0, role: 'img', 'aria-label': p[1] + ': ' + fmt(p[2]) + (serie.unidad || '') });
      c.addEventListener('mouseenter', function () { mostrar(p, c); });
      c.addEventListener('mouseleave', function () { if (!fijo) ocultar(); });
      c.addEventListener('focus', function () { mostrar(p, c); });
      c.addEventListener('blur', function () { if (!fijo) ocultar(); });
      c.addEventListener('click', function (ev) { ev.stopPropagation(); fijo = (fijo === c) ? null : c; if (fijo) mostrar(p, c); else ocultar(); });
      c.addEventListener('keydown', function (ev) {
        const circulos = svg.querySelectorAll('.gr-punto');
        if (ev.key === 'ArrowRight' && circulos[i + 1]) { ev.preventDefault(); circulos[i + 1].focus(); }
        if (ev.key === 'ArrowLeft' && circulos[i - 1]) { ev.preventDefault(); circulos[i - 1].focus(); }
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fijo = (fijo === c) ? null : c; if (fijo) mostrar(p, c); else ocultar(); }
      });
      svg.appendChild(c);
    });
    const ultimo = pts[pts.length - 1];
    svg.appendChild(s('text', { x: X(ultimo[0]), y: Y(ultimo[2]) - 14, class: 'gr-ultimo', 'text-anchor': 'end' }, fmt(ultimo[2]) + (serie.unidad || '')));
    svg.appendChild(tip);
    svg.addEventListener('click', function () { fijo = null; ocultar(); });

    while (cuerpoTabla.firstChild) cuerpoTabla.removeChild(cuerpoTabla.firstChild);
    pts.forEach(function (p) {
      const tr = h('tr');
      tr.appendChild(h('th', { scope: 'row' }, p[1]));
      tr.appendChild(h('td', null, fmt(p[2]) + (serie.unidad || '')));
      cuerpoTabla.appendChild(tr);
    });
    tabla.querySelector('caption').textContent = serie.nombre;
  }

  function render(spec) {
    const fig = h('figure', { class: 'sqpr-grafica' });
    if (spec.titulo) fig.appendChild(h('figcaption', { class: 'gr-titulo' }, spec.titulo));
    const barra = h('div', { class: 'gr-pestanas', role: 'tablist', 'aria-label': 'Elegir qué mostrar' });
    const svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'gr-svg', role: 'group', 'aria-roledescription': (spec.tipo === 'barras' ? 'gráfica de barras' : 'gráfica de líneas') });
    const detalles = h('details', { class: 'gr-datos' });
    detalles.appendChild(h('summary', null, 'Ver los datos'));
    const tabla = h('table', { class: 'gr-tabla' });
    tabla.appendChild(h('caption'));
    const tb = h('tbody'); tabla.appendChild(tb);
    detalles.appendChild(tabla);

    const botones = [];
    spec.series.forEach(function (serie, i) {
      const b = h('button', { type: 'button', role: 'tab', 'aria-selected': i === 0 ? 'true' : 'false', class: 'gr-pestana' + (i === 0 ? ' activa' : '') }, serie.nombre);
      b.addEventListener('click', function () {
        botones.forEach(function (x, j) { x.classList.toggle('activa', j === i); x.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
        dibujar(spec, i, svg, tabla, tb);
      });
      botones.push(b); barra.appendChild(b);
    });
    if (spec.series.length > 1) fig.appendChild(barra);
    fig.appendChild(svg);
    fig.appendChild(h('p', { class: 'gr-ayuda' }, 'Pasa el cursor, toca o usa el teclado sobre un punto para ver su valor.'));
    if (spec.nota) fig.appendChild(h('p', { class: 'gr-nota' }, spec.nota));
    fig.appendChild(detalles);
    dibujar(spec, 0, svg, tabla, tb);
    return fig;
  }

  window.SQPR_GRAFICA = { render: render };
})();
