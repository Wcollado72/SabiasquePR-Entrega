// Pruebas de las rutas del Verificador (calculadora, lectura de enlaces, categoría de The Oracle). Sin red y sin gastar dinero.
const { calcularFinanciamiento, CATEGORIAS, textoRuta } = require('./rutasVerificador');
const { leerEnlaces } = require('./leerEnlaces');
const { construirContenido, llamarClaude } = require('./verificador');
const { entenderSolicitud } = require('./oracleEntender');

describe('calcularFinanciamiento', () => {
  test('cuota fija: $200,000 al 6 % a 30 años', () => {
    const r = calcularFinanciamiento({ monto: 200000, tasa_anual_pct: 6, plazo_anios: 30 });
    expect(r.pago_mensual).toBeCloseTo(1199.1, 1);
    expect(r.total_pagado).toBeCloseTo(431676.38, 0);
    expect(r.intereses_totales).toBeCloseTo(231676.38, 0);
  });
  test('con pronto y tasa 0', () => {
    const r = calcularFinanciamiento({ monto: 120000, pronto: 20000, tasa_anual_pct: 0, plazo_anios: 10 });
    expect(r.monto_financiado).toBe(100000);
    expect(r.pago_mensual).toBeCloseTo(833.33, 2);
  });
  test('datos inválidos devuelven un error en vez de inventar', () => {
    expect(calcularFinanciamiento({ monto: 0, tasa_anual_pct: 5, plazo_anios: 10 }).error).toBeTruthy();
  });
});

describe('leerEnlaces', () => {
  test('devuelve el texto de la página y marca las que no se pueden leer', async () => {
    const descargar = jest.fn()
      .mockResolvedValueOnce({ html: '<html><body><p>' + 'Oferta de empleo con paga de 12 dólares por hora. '.repeat(10) + '</p></body></html>' })
      .mockRejectedValueOnce(new Error('bloqueada'));
    const r = await leerEnlaces(['https://a.com/x', 'https://b.com/y'], { descargar });
    expect(r[0].texto).toContain('12 dólares por hora');
    expect(r[1].error).toBeTruthy();
  });
  test('solo lee hasta 3 enlaces', async () => {
    const descargar = jest.fn().mockResolvedValue({ html: '<p>' + 'x'.repeat(400) + '</p>' });
    await leerEnlaces(['https://1.com', 'https://2.com', 'https://3.com', 'https://4.com'], { descargar });
    expect(descargar).toHaveBeenCalledTimes(3);
  });
});

describe('construirContenido con páginas leídas', () => {
  test('incluye el texto leído y avisa de las páginas que no se pudieron leer', () => {
    const partes = construirContenido({ texto: 'hola', urls: ['https://a.com'], preocupacion: '', archivos: [], paginas: [{ url: 'https://a.com', texto: 'Paga $12 por hora' }, { url: 'https://b.com', error: 'No se pudo abrir' }] });
    const t = partes[partes.length - 1].text;
    expect(t).toContain('Paga $12 por hora');
    expect(t).toContain('No se pudo leer https://b.com');
  });
});

describe('llamarClaude con la calculadora', () => {
  const guardado = global.fetch;
  beforeEach(() => { process.env.ANTHROPIC_API_KEY = 'prueba'; });
  afterEach(() => { global.fetch = guardado; delete process.env.ANTHROPIC_API_KEY; });
  const ok = (content, stop) => ({ ok: true, json: async () => ({ content, stop_reason: stop, usage: { input_tokens: 10, output_tokens: 5 } }) });
  const rep = { nivel: 'senales_mixtas', resumen: 'r', puntos_a_favor: [], puntos_en_contra: [], detalles_raros: [], que_evitar: [], que_hacer: [] };
  test('si la IA pide calcular, el código calcula y la conversación sigue hasta el reporte', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce(ok([{ type: 'tool_use', id: 'c1', name: 'calcular_financiamiento', input: { monto: 200000, tasa_anual_pct: 6, plazo_anios: 30 } }], 'tool_use'))
      .mockResolvedValueOnce(ok([{ type: 'tool_use', id: 'r1', name: 'entregar_reporte', input: rep }], 'tool_use'));
    await llamarClaude({ texto: 'casa', categoria: 'compra_vivienda' });
    const segunda = JSON.parse(global.fetch.mock.calls[1][1].body);
    const ultimo = segunda.messages[segunda.messages.length - 1];
    expect(ultimo.content[0].type).toBe('tool_result');
    expect(ultimo.content[0].content).toContain('1199.1');
    expect(segunda.system).toContain('COMPRA DE VIVIENDA');
  });
});

describe('The Oracle reconoce la categoría y propone preguntas', () => {
  test('categoría desconocida cae en «otro» y se limitan las preguntas', async () => {
    const llamar = async () => ({ entrada: { tipo: 'verificar_oferta', resumen: 'Entendí…', categoria: 'inventada', preguntas_guia: ['¿a?', '¿b?', '¿c?', '¿d?', '¿e?', '¿f?', '¿g?', 5] }, usage: {} });
    const r = await entenderSolicitud({ texto: 'x', urls: [], preocupacion: '', archivos: [] }, { llamar });
    expect(r.categoria).toBe('otro');
    expect(r.preguntas).toHaveLength(6);
  });
  test('pasa los archivos a la IA como contenido (para que los lea)', async () => {
    let visto;
    const llamar = async (o) => { visto = o; return { entrada: { tipo: 'otra', resumen: 'r', categoria: 'compra_vivienda', preguntas_guia: [] }, usage: {} }; };
    await entenderSolicitud({ texto: '', urls: [], preocupacion: '', archivos: [{ media_type: 'image/png', data: 'AAAA' }] }, { llamar });
    expect(visto.contenido.some((b) => b.type === 'image')).toBe(true);
  });
  test('todas las categorías tienen guía o son «otro»', () => {
    CATEGORIAS.filter((c) => c !== 'otro').forEach((c) => expect(textoRuta(c)).toContain('RUTA'));
  });
});
