// Pruebas de llamarClaude con una API falsa: nunca se gasta dinero real.
const { llamarClaude } = require('./verificador');

const reporteOk = { nivel: 'senales_mixtas', resumen: 'Hay señales mixtas.', puntos_a_favor: [], puntos_en_contra: [], detalles_raros: [], que_evitar: [], que_hacer: [] };
const respuesta = (contenido, stop, uso) => ({ ok: true, json: async () => ({ content: contenido, stop_reason: stop, usage: uso || { input_tokens: 100, output_tokens: 50 } }) });

describe('llamarClaude (API falsa)', () => {
  const guardado = global.fetch;
  beforeEach(() => { process.env.ANTHROPIC_API_KEY = 'clave-de-prueba'; });
  afterEach(() => { global.fetch = guardado; delete process.env.ANTHROPIC_API_KEY; });

  test('si la IA entrega el reporte a la primera, hace una sola llamada', async () => {
    global.fetch = jest.fn().mockResolvedValue(respuesta([{ type: 'tool_use', name: 'entregar_reporte', input: reporteOk }], 'tool_use'));
    const r = await llamarClaude({ texto: 'oferta' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(r.reporte.nivel).toBe('senales_mixtas');
  });

  test('si busca y termina sin entregar, se le pide el reporte forzado y se suma el costo de las dos llamadas', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce(respuesta([{ type: 'text', text: 'Encontré información.' }], 'end_turn', { input_tokens: 1000, output_tokens: 200, server_tool_use: { web_search_requests: 2 } }))
      .mockResolvedValueOnce(respuesta([{ type: 'tool_use', name: 'entregar_reporte', input: reporteOk }], 'tool_use', { input_tokens: 500, output_tokens: 300 }));
    const r = await llamarClaude({ texto: 'oferta' });
    expect(global.fetch).toHaveBeenCalledTimes(2);
    const segunda = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(segunda.tool_choice).toEqual({ type: 'tool', name: 'entregar_reporte' });
    expect(r.usage.tokensEntrada).toBe(1500);
    expect(r.usage.busquedasRealizadas).toBe(2);
  });

  test('si queda en pausa, continúa la conversación sin forzar', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce(respuesta([{ type: 'text', text: '...' }], 'pause_turn'))
      .mockResolvedValueOnce(respuesta([{ type: 'tool_use', name: 'entregar_reporte', input: reporteOk }], 'tool_use'));
    await llamarClaude({ texto: 'oferta' });
    const segunda = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(segunda.tool_choice).toBeUndefined();
  });

  test('si nunca entrega, falla con el mensaje de siempre (y no se gasta un uso)', async () => {
    global.fetch = jest.fn().mockResolvedValue(respuesta([{ type: 'text', text: 'nada' }], 'end_turn'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(llamarClaude({ texto: 'oferta' })).rejects.toThrow('no pudo armar el reporte');
    console.error.mockRestore();
  });

  test('normalizarReporte acepta las URLs permitidas como Set (así las entrega la búsqueda web)', () => {
    const { normalizarReporte } = require('./verificador');
    const { reporte } = normalizarReporte({ ...reporteOk, fuentes: [{ url: 'https://ejemplo.com/a', nota: 'x' }, { url: 'https://otra.com/b', nota: 'y' }] }, new Set(['https://ejemplo.com/a']));
    expect(reporte.fuentes).toHaveLength(1);
  });
});
