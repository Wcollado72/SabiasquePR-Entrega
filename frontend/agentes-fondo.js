// ============================================================
// agentes-fondo.js — Página «Agentes»: solo el ambiente del fondo (hora del día) y el clic en las tarjetas.
// (2026-11-27: se quitaron las animaciones, el sonido y las naves por lentitud; el fondo es solo la imagen.)
// El ambiente es un velo de color muy liviano sobre la imagen; cada persona lo programa en su navegador.
// ============================================================
(function () {
  const tiles = document.querySelectorAll('#ver-agentes [data-agente]');
  if (!tiles.length) return;

  const AMBIENTES = {
    dia: '',
    amanecer: 'linear-gradient(180deg, rgba(255,170,120,.3), rgba(255,215,170,.12) 55%, rgba(255,240,210,.03))',
    atardecer: 'linear-gradient(180deg, rgba(255,120,60,.36), rgba(190,80,125,.26) 55%, rgba(50,40,105,.2))',
    noche: 'linear-gradient(180deg, rgba(8,18,52,.36), rgba(10,26,66,.28))',
  };
  let modo = 'auto', hDia = 6, hTarde = 17, hNoche = 19;
  try { const g = JSON.parse(localStorage.getItem('sqpr-fondo-amb') || 'null'); if (g) { modo = g.modo || 'auto'; hDia = +g.hDia >= 0 ? +g.hDia : 6; hTarde = +g.hTarde >= 0 ? +g.hTarde : 17; hNoche = +g.hNoche >= 0 ? +g.hNoche : 19; } } catch (e) { /* sin almacenamiento */ }
  const ovl = document.createElement('div'); ovl.className = 'ver-ambiente'; ovl.setAttribute('aria-hidden', 'true'); document.body.appendChild(ovl);

  // ---- Sonido ambiente (sintetizado en el momento, sin archivos de audio: pesa casi nada y no tiene problemas de derechos) ----
  // Automático: 5:00–6:00 amanecer; 6:00–18:00 playa (solo naturaleza); desde las 18:00 noche (coquíes y grillos, subiendo al anochecer).
  // Cada horario tiene 3 opciones. Aparte hay 3 versiones de «Cuevas de Camuy» (homenaje a la Isla). Está APAGADO hasta que la persona lo prende.
  let sndOn = false;
  const SND = { amanecer: '1', dia: '1', noche: '1', cueva: '0' };
  try { Object.assign(SND, JSON.parse(localStorage.getItem('sqpr-fondo-snd2') || '{}')); } catch (e) { /* sin almacenamiento */ }
  let ac = null, master = null, escenaKey = '', escenaViva = null, tmo = [], forzada = '', tForzada = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const tout = (fn, ms) => { const t = setTimeout(fn, ms); tmo.push(t); return t; };

  function ruido(color) {
    const n = ac.sampleRate * 6, buf = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const x = buf.getChannelData(c); let u = 0; for (let i = 0; i < n; i++) { const b = Math.random() * 2 - 1; if (color === 'marron') { u = (u + 0.02 * b) / 1.02; x[i] = u * 3.5; } else x[i] = b * 0.5; } }
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; return s;
  }
  function conectarPan(nodo, destino, p) { if (ac.createStereoPanner) { const sp = ac.createStereoPanner(); sp.pan.value = p; nodo.connect(sp); sp.connect(destino); } else nodo.connect(destino); }

  // --- capas (cada una devuelve una función que la detiene) ---
  function capaOlas(bus, nivel) {
    const src = ruido('marron'), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
    const marea = ac.createGain(); marea.gain.value = 0.55 * nivel;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.11; const lg = ac.createGain(); lg.gain.value = 0.4 * nivel; lfo.connect(lg); lg.connect(marea.gain);
    src.connect(lp); lp.connect(marea); marea.connect(bus); src.start(); lfo.start();
    return () => { try { src.stop(); lfo.stop(); } catch (e) { /* ya parada */ } };
  }
  function capaBrisa(bus, nivel) {
    const src = ruido('blanco'), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    const g = ac.createGain(); g.gain.value = 0.18 * nivel; const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 0.12 * nivel;
    lfo.connect(lg); lg.connect(g.gain); src.connect(bp); bp.connect(g); g.connect(bus); src.start(); lfo.start();
    return () => { try { src.stop(); lfo.stop(); } catch (e) { /* ya parada */ } };
  }
  function coqui(bus, vol, p) {
    const t = ac.currentTime, g = ac.createGain(); g.gain.value = 0; conectarPan(g, bus, p);
    const f = 0.92 + Math.random() * 0.16;
    const co = ac.createOscillator(); co.type = 'sine'; co.frequency.setValueAtTime(900 * f, t); co.frequency.linearRampToValueAtTime(1150 * f, t + 0.12);
    const qui = ac.createOscillator(); qui.type = 'sine'; qui.frequency.setValueAtTime(1750 * f, t + 0.2); qui.frequency.exponentialRampToValueAtTime(2900 * f, t + 0.4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 0.6, t + 0.03); g.gain.linearRampToValueAtTime(0, t + 0.15);
    g.gain.setValueAtTime(0, t + 0.19); g.gain.linearRampToValueAtTime(vol, t + 0.26); g.gain.linearRampToValueAtTime(0, t + 0.42);
    co.connect(g); qui.connect(g); co.start(t); qui.start(t + 0.19); co.stop(t + 0.2); qui.stop(t + 0.45);
  }
  function capaCoquies(bus, dens) {
    let vivo = true;
    const ciclo = () => {
      if (!vivo) return;
      const veces = Math.random() < 0.3 ? 2 : 1;
      for (let i = 0; i < veces; i++) tout(() => { if (vivo) coqui(bus, 0.05 * dens + 0.01, rnd(-0.8, 0.8)); }, i * rnd(200, 600));
      tout(ciclo, rnd(700, 2400) / Math.max(dens, 0.2));
    };
    ciclo(); return () => { vivo = false; };
  }
  function capaGrillos(bus, nivel) {
    const g = ac.createGain(); g.gain.value = 0.014 * nivel; g.connect(bus); const osc = [];
    [4180, 4310, 4460].forEach((fr, i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
      const am = ac.createGain(); am.gain.value = 0;
      const lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 6.5 + i * 0.9; const lg = ac.createGain(); lg.gain.value = 0.5;
      const sesgo = ac.createConstantSource ? ac.createConstantSource() : null; if (sesgo) { sesgo.offset.value = 0.5; sesgo.connect(am.gain); sesgo.start(); osc.push(sesgo); }
      lfo.connect(lg); lg.connect(am.gain); o.connect(am); conectarPan(am, g, (i - 1) * 0.7);
      o.start(); lfo.start(); osc.push(o, lfo);
    });
    return () => osc.forEach((o) => { try { o.stop(); } catch (e) { /* ya parada */ } });
  }
  // pájaro que pasa volando por la playa: viaja de un lado al otro mientras sube y baja el volumen
  function vuelo(bus, tipo, vol) {
    const t = ac.currentTime, dur = rnd(2.4, 4), g = ac.createGain(); g.gain.value = 0;
    const sp = ac.createStereoPanner ? ac.createStereoPanner() : null; const izq = Math.random() < 0.5;
    if (sp) { sp.pan.setValueAtTime(izq ? -0.9 : 0.9, t); sp.pan.linearRampToValueAtTime(izq ? 0.9 : -0.9, t + dur); g.connect(sp); sp.connect(bus); } else g.connect(bus);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.5); g.gain.linearRampToValueAtTime(0, t + dur);
    const n = tipo === 'gaviota' ? Math.floor(rnd(2, 4)) : Math.floor(rnd(4, 9));
    for (let k = 0; k < n; k++) {
      const t0 = t + (tipo === 'gaviota' ? k * rnd(0.55, 0.9) : k * rnd(0.1, 0.22)) + 0.05, o = ac.createOscillator(), o2 = ac.createOscillator(), e = ac.createGain();
      e.gain.value = 0;
      if (tipo === 'gaviota') { o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.setValueAtTime(1500, t0); o.frequency.exponentialRampToValueAtTime(820, t0 + 0.45); o2.frequency.setValueAtTime(3000, t0); o2.frequency.exponentialRampToValueAtTime(1640, t0 + 0.45);
        e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(0.5, t0 + 0.08); e.gain.linearRampToValueAtTime(0, t0 + 0.5); o.start(t0); o2.start(t0); o.stop(t0 + 0.55); o2.stop(t0 + 0.55); }
      else if (tipo === 'pitirre') { o.type = 'sine'; o2.type = 'sine'; const f = rnd(3200, 4200); o.frequency.setValueAtTime(f, t0); o.frequency.exponentialRampToValueAtTime(f * 1.35, t0 + 0.07); o2.frequency.value = f * 2;
        e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(0.35, t0 + 0.02); e.gain.linearRampToValueAtTime(0, t0 + 0.09); o.start(t0); o2.start(t0); o.stop(t0 + 0.1); o2.stop(t0 + 0.1); }
      else { o.type = 'triangle'; o2.type = 'sine'; const f = rnd(2300, 3000); o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(f * 0.8, t0 + 0.12); o2.frequency.value = f * 1.5;
        e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(0.4, t0 + 0.02); e.gain.linearRampToValueAtTime(0, t0 + 0.13); o.start(t0); o2.start(t0); o.stop(t0 + 0.15); o2.stop(t0 + 0.15); }
      o.connect(e); o2.connect(e); e.connect(g);
    }
  }
  function capaPajaros(bus, tipos, cada, vol) {
    let vivo = true;
    const ciclo = () => { if (!vivo) return; vuelo(bus, tipos[Math.floor(Math.random() * tipos.length)], vol); tout(ciclo, rnd(cada * 0.6, cada * 1.5)); };
    tout(ciclo, rnd(800, 3000)); return () => { vivo = false; };
  }
  // --- Cuevas de Camuy ---
  function eco(bus, tiempo, retro, brillo) {
    const d = ac.createDelay(2); d.delayTime.value = tiempo; const fb = ac.createGain(); fb.gain.value = retro; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = brillo;
    d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(bus); return d;
  }
  function gota(entrada, vol) {
    const t = ac.currentTime, o = ac.createOscillator(), e = ac.createGain(); const f = rnd(700, 1600);
    o.type = 'sine'; o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(e); e.connect(entrada); o.start(t); o.stop(t + 0.25);
  }
  function capaCueva(bus, version) {
    let vivo = true; const paradas = [];
    const ret = ac.createGain(); ret.gain.value = 1; ret.connect(bus);
    const d = eco(ret, version === '1' ? 0.42 : 0.55, 0.55, 2400), seco = ac.createGain(); seco.gain.value = 0.5; seco.connect(bus);
    const entrada = ac.createGain(); entrada.connect(d); entrada.connect(seco);
    const rum = ruido('marron'), rl = ac.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = version === '3' ? 420 : 140; const rg = ac.createGain(); rg.gain.value = version === '3' ? 0.5 : 0.28; rum.connect(rl); rl.connect(rg); rg.connect(bus); rum.start(); paradas.push(() => { try { rum.stop(); } catch (e) { /* ya parada */ } });
    if (version === '3') { const r = ruido('blanco'), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5; const g = ac.createGain(); g.gain.value = 0.05; const l = ac.createOscillator(); l.frequency.value = 0.2; const lg = ac.createGain(); lg.gain.value = 0.02; l.connect(lg); lg.connect(g.gain); r.connect(bp); bp.connect(g); g.connect(bus); r.start(); l.start(); paradas.push(() => { try { r.stop(); l.stop(); } catch (e) { /* ya parada */ } }); }
    const gotear = () => { if (!vivo) return; gota(entrada, rnd(0.05, 0.12)); tout(gotear, rnd(version === '1' ? 700 : 1800, version === '1' ? 2600 : 5000)); };
    gotear();
    if (version === '2') {
      const murcis = () => { if (!vivo) return;
        const t = ac.currentTime, r = ruido('blanco'), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rnd(1800, 3200); bp.Q.value = 1.2; const g = ac.createGain(); g.gain.value = 0;
        const dur = rnd(0.9, 1.8); const sp = ac.createStereoPanner ? ac.createStereoPanner() : null; const iz = Math.random() < 0.5;
        for (let k = 0; k < Math.floor(dur * 11); k++) { g.gain.setValueAtTime(0.0001, t + k * 0.09); g.gain.linearRampToValueAtTime(0.07, t + k * 0.09 + 0.03); g.gain.linearRampToValueAtTime(0.0001, t + k * 0.09 + 0.08); }
        r.connect(bp); bp.connect(g); if (sp) { sp.pan.setValueAtTime(iz ? -0.8 : 0.8, t); sp.pan.linearRampToValueAtTime(iz ? 0.8 : -0.8, t + dur); g.connect(sp); sp.connect(entrada); } else g.connect(entrada); r.start(t); r.stop(t + dur + 0.1);
        for (let k = 0; k < 3; k++) { const o = ac.createOscillator(), e = ac.createGain(), t1 = t + rnd(0, dur); o.type = 'sine'; o.frequency.setValueAtTime(rnd(5500, 7800), t1); o.frequency.exponentialRampToValueAtTime(rnd(3800, 5000), t1 + 0.05); e.gain.setValueAtTime(0, t1); e.gain.linearRampToValueAtTime(0.012, t1 + 0.01); e.gain.linearRampToValueAtTime(0, t1 + 0.06); o.connect(e); e.connect(entrada); o.start(t1); o.stop(t1 + 0.08); }
        tout(murcis, rnd(3500, 8000)); };
      tout(murcis, 1500);
    }
    return () => { vivo = false; paradas.forEach((f) => f()); };
  }

  // --- escenas ---
  function construirEscena(key, bus) {
    const [tipo, v] = [key.replace(/[0-9]/g, ''), key.replace(/[^0-9]/g, '')];
    const dens = densidadNoche();
    const p = [];
    if (tipo === 'cueva') p.push(capaCueva(bus, v));
    else if (tipo === 'amanecer') {
      if (v === '1') { p.push(capaCoquies(bus, 0.5), capaOlas(bus, 0.1)); }
      else if (v === '2') { p.push(capaCoquies(bus, 0.35), capaPajaros(bus, ['pitirre', 'playero'], 6000, 0.05), capaOlas(bus, 0.15)); }
      else { p.push(capaGrillos(bus, 0.5), capaCoquies(bus, 0.3)); }
    } else if (tipo === 'dia') {
      if (v === '1') { p.push(capaOlas(bus, 1), capaPajaros(bus, ['gaviota'], 7000, 0.08)); }
      else if (v === '2') { p.push(capaOlas(bus, 0.8), capaPajaros(bus, ['pitirre', 'playero', 'gaviota'], 4500, 0.07)); }
      else { p.push(capaOlas(bus, 0.5), capaBrisa(bus, 1), capaPajaros(bus, ['playero', 'pitirre'], 9000, 0.035)); }
    } else {
      if (v === '1') { p.push(capaCoquies(bus, 0.85 * dens), capaGrillos(bus, 0.4)); }
      else if (v === '2') { p.push(capaCoquies(bus, 0.6 * dens), capaGrillos(bus, 0.7), capaOlas(bus, 0.1)); }
      else { p.push(capaGrillos(bus, 0.8), capaCoquies(bus, 0.3 * dens)); }
    }
    return () => p.forEach((f) => f());
  }
  function densidadNoche() {
    if (modo !== 'auto') return 1;
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    return h >= 18 && h < 20 ? 0.3 + 0.7 * ((h - 18) / 2) : 1; // sube de 18:00 a 20:00
  }
  function claveEscena() {
    if (SND.cueva !== '0') return 'cueva' + SND.cueva;
    if (forzada) return forzada;
    let m = modo;
    if (m === 'auto') { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; m = (h >= 18 || h < 5) ? 'noche' : h < 6 ? 'amanecer' : 'dia'; }
    if (m === 'atardecer') m = 'noche';
    return m + SND[m];
  }
  function sonidoActualizar() {
    if (!ac || !sndOn) return;
    const key = claveEscena();
    if (key === escenaKey) return;
    escenaKey = key;
    if (escenaViva) { const viejo = escenaViva; viejo.bus.gain.setTargetAtTime(0, ac.currentTime, 0.6); tmo.forEach(clearTimeout); tmo = []; setTimeout(() => { viejo.parar(); try { viejo.bus.disconnect(); } catch (e) { /* ya */ } }, 2500); }
    const bus = ac.createGain(); bus.gain.value = 0; bus.connect(master); bus.gain.setTargetAtTime(1, ac.currentTime, 0.8);
    escenaViva = { bus, parar: construirEscena(key, bus) };
  }
  async function sonidoPrender() {
    try {
      if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.6; master.connect(ac.destination); }
      await ac.resume(); escenaKey = ''; sonidoActualizar();
    } catch (e) { sndOn = false; }
  }
  function sonidoApagar() { tmo.forEach(clearTimeout); tmo = []; if (escenaViva) { escenaViva.parar(); try { escenaViva.bus.disconnect(); } catch (e) { /* ya */ } escenaViva = null; } escenaKey = ''; if (ac) ac.suspend(); }
  document.addEventListener('visibilitychange', () => { if (!ac || !sndOn) return; if (document.hidden) ac.suspend(); else { ac.resume(); } });
  // Al escoger una opción de un horario se oye enseguida (25 segundos) y luego vuelve a sonar lo que toca por la hora.
  function vistaPrevia(clave) { forzada = clave; clearTimeout(tForzada); tForzada = setTimeout(() => { forzada = ''; sonidoActualizar(); }, 25000); sonidoActualizar(); }

  function porHora() {
    const h = new Date().getHours();
    if (h >= hNoche || h < hDia) return 'noche';
    if (h < hDia + 2) return 'amanecer';
    if (h < hTarde) return 'dia';
    return 'atardecer';
  }
  function aplicar() {
    const a = modo === 'auto' ? porHora() : modo;
    ovl.style.background = AMBIENTES[a] || 'none'; ovl.style.opacity = a === 'dia' ? '0' : '1';
    document.documentElement.setAttribute('data-ambiente', a);
    sonidoActualizar();
  }
  function guardar() { try { localStorage.setItem('sqpr-fondo-amb', JSON.stringify({ modo, hDia, hTarde, hNoche })); } catch (e) { /* sin almacenamiento */ } }

  const boton = document.getElementById('fondo-ambiente'), panel = document.getElementById('ambiente-panel');
  if (boton && panel) {
    const radios = panel.querySelectorAll('input[name="amb"]'), iD = document.getElementById('amb-h-dia'), iT = document.getElementById('amb-h-tarde'), iN = document.getElementById('amb-h-noche');
    const chk = document.getElementById('amb-sonido');
    const guardarSnd = () => { try { localStorage.setItem('sqpr-fondo-snd2', JSON.stringify(SND)); } catch (e) { /* sin almacenamiento */ } };
    const encender = () => { if (chk && !chk.checked) chk.checked = true; if (!sndOn) { sndOn = true; sonidoPrender(); } };
    if (chk) {
      chk.checked = false;
      chk.addEventListener('change', () => { sndOn = chk.checked; if (sndOn) sonidoPrender(); else sonidoApagar(); });
    }
    ['amanecer', 'dia', 'noche', 'cueva'].forEach((k) => {
      const sel = document.getElementById('snd-' + k); if (!sel) return;
      sel.value = SND[k];
      sel.addEventListener('change', () => {
        SND[k] = sel.value; guardarSnd(); encender(); escenaKey = '';
        if (k !== 'cueva') vistaPrevia(k + sel.value); else sonidoActualizar();
      });
    });
    radios.forEach((r) => { r.checked = r.value === modo; r.addEventListener('change', () => { modo = r.value; guardar(); aplicar(); }); });
    iD.value = hDia; iT.value = hTarde; iN.value = hNoche;
    [[iD, (v) => { hDia = v; }], [iT, (v) => { hTarde = v; }], [iN, (v) => { hNoche = v; }]].forEach(([el, set]) => el.addEventListener('change', () => { const v = Math.max(0, Math.min(23, parseInt(el.value, 10) || 0)); el.value = v; set(v); guardar(); aplicar(); }));
    const cerrar = () => { panel.hidden = true; boton.setAttribute('aria-expanded', 'false'); };
    boton.addEventListener('click', () => { const abrir = panel.hidden; panel.hidden = !abrir; boton.setAttribute('aria-expanded', String(abrir)); });
    document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('.fondo-controles')) cerrar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { cerrar(); boton.focus(); } });
  }
  aplicar(); setInterval(aplicar, 60000);

  // Taller de Verificadora: ventana que se abre al tocar su tarjeta; «Cerrar» (o Esc) te devuelve a la página de agentes.
  const taller = document.getElementById('ver-taller');
  function abrirTaller() {
    if (!taller) return;
    taller.hidden = false; document.body.classList.add('ver-taller-abierto');
    const tx = document.getElementById('ver-texto'); if (tx) tx.focus({ preventScroll: true });
  }
  function cerrarTaller() { if (!taller) return; taller.hidden = true; document.body.classList.remove('ver-taller-abierto'); }
  if (taller) {
    const x = document.getElementById('ver-taller-cerrar'); if (x) x.addEventListener('click', cerrarTaller);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !taller.hidden) cerrarTaller(); });
    taller.addEventListener('click', (e) => { if (e.target === taller) cerrarTaller(); });
  }

  // Al tocar una agente: sin sesión → aviso de iniciar sesión; con sesión → Verificadora lleva al formulario y las demás avisan que llegan pronto.
  tiles.forEach((t) => t.addEventListener('click', () => {
    const app = document.getElementById('ver-app'), aviso = document.getElementById('ver-aviso');
    if (!app || app.hidden) { const l = document.querySelector('#ver-login .login-modal-trigger'); if (l) l.click(); return; }
    if (t.getAttribute('data-agente') === 'verificadora') {
      abrirTaller();
      if (aviso) aviso.textContent = '';
    } else if (aviso) { aviso.textContent = 'Esa agente llega pronto.'; }
  }));
})();
