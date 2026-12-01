// Página pública «Cómo verificamos» (2026-11-24): enfoque honesto, datos del Oráculo y traducción al inglés completa.
const fs = require('fs');
const path = require('path');

const frontend = path.join(__dirname, '..', '..', 'frontend');
const leer = (f) => fs.readFileSync(path.join(frontend, f), 'utf8');
const html = leer('como-verificamos.html');
const js = leer('como-verificamos.js');
const en = JSON.parse(leer('i18n/en.json'));

describe('Cómo verificamos: honestidad', () => {
  test('no afirma que las IA sean incorruptibles, infalibles ni que siempre coincidan', () => {
    const todo = (html + js).toLowerCase();
    ['incorruptible', 'siempre coinciden', 'nunca se equivoca', 'no se equivocan', 'infalible', 'no mienten nunca'].forEach((frase) => {
      expect(todo).not.toContain(frase);
    });
  });

  test('dice abiertamente que las IA pueden equivocarse, inventar datos y heredar sesgos', () => {
    expect(html).toContain('Puede equivocarse');
    expect(html).toContain('Puede inventar datos');
    expect(html).toContain('Hereda sesgos');
  });

  test('el comparador está marcado como ejemplo ilustrativo, no como respuestas reales', () => {
    expect(html).toContain('Ejemplo ilustrativo.');
    expect(html).toContain('no son respuestas reales de las IA');
  });

  test('el compromiso sobre dinero dice que no se cobra por cubrir ni promocionar a nadie', () => {
    expect(html).toContain('No cobramos por cubrir ni promocionar a nadie.');
  });
});

describe('Cómo verificamos: enlaces y datos', () => {
  test('está en el sitemap, en el pie y en la tarjeta «Sobre el proyecto» del inicio', () => {
    expect(leer('sitemap.xml')).toContain('como-verificamos.html');
    expect(leer('index.html')).toContain('href="como-verificamos.html"');
    expect(leer('contacto.html')).toContain('href="como-verificamos.html"');
  });

  test('el inicio declara la página como política de ética del sitio', () => {
    const i = leer('index.html');
    expect(i).toContain('ethicsPolicy');
    expect(i).toContain('publishingPrinciples');
  });

  test('data/ia-rankings.json tiene la forma que la página espera', () => {
    const d = JSON.parse(leer('data/ia-rankings.json'));
    expect(d.actualizado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(d.semanal.length).toBeGreaterThanOrEqual(1);
    d.semanal.forEach((f) => {
      expect(['claude', 'chatgpt', 'gemini', 'perplexity']).toContain(f.ia);
      expect(typeof f.puntaje).toBe('number');
      expect(Array.isArray(f.destaca)).toBe(true);
      expect(Array.isArray(f.flojea)).toBe(true);
      expect(fs.existsSync(path.join(frontend, 'images', 'ia', f.ia + '.svg'))).toBe(true);
    });
    if (d.prompts) {
      expect(typeof d.prompts.ganador_claro).toBe('boolean');
      d.prompts.orden.forEach((o) => expect(typeof o.intervalo).toBe('number'));
    }
  });

  test('el ejemplo real (data/ia-comparacion.json) trae las 4 IA y sus datos resaltados son texto exacto de cada respuesta', () => {
    const c = JSON.parse(leer('data/ia-comparacion.json'));
    expect(c.respuestas.map((r) => r.ia)).toEqual(['chatgpt', 'claude', 'gemini', 'perplexity']);
    expect(typeof c.verificacion_humana).toBe('string');
    const textos = Object.fromEntries(c.respuestas.map((r) => [r.ia, r.texto]));
    Object.entries(c.marcas).forEach(([hecho, porIa]) => {
      expect(c.hechos.map((h) => h.id)).toContain(hecho);
      Object.entries(porIa).forEach(([ia, frag]) => expect(textos[ia]).toContain(frag));
    });
    c.hechos.forEach((h) => {
      expect(['ok', 'alerta', 'parcial']).toContain(h.veredicto);
      expect(h.coinciden).toBeLessThanOrEqual(h.total);
    });
  });

  test('los logos de las 4 IA existen', () => {
    ['chatgpt', 'claude', 'gemini', 'perplexity'].forEach((k) => expect(fs.existsSync(path.join(frontend, 'images', 'ia', k + '.svg'))).toBe(true));
  });

  test('no hay scripts en línea ni atributos onclick (la política de seguridad no los permite)', () => {
    const principal = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    expect(principal).not.toContain('<script');
    expect(html).not.toMatch(/\son(click|load|error)=/i);
    expect(js).not.toMatch(/\son(click|load|error)=/i);
  });
});

describe('Cómo verificamos: inglés', () => {
  const normalizar = (s) => s.replace(/\s+/g, ' ').trim();
  test('cada texto visible de la página tiene su traducción', () => {
    const cuerpo = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
    const nodos = [...cuerpo.matchAll(/>([^<>]+)</g)].map((m) => normalizar(m[1])).filter((t) => /[A-Za-zÁÉÍÓÚáéíóúñ¿¡]{3,}/.test(t));
    const comunes = new Set(['ChatGPT', 'OpenAI', 'Claude', 'Anthropic', 'Gemini', 'Google', 'Perplexity', 'Perplexity AI', 'X']);
    const faltan = [...new Set(nodos)].filter((t) => !comunes.has(t) && !(t in en));
    // El teléfono, el correo y similares del pie común no cuentan; solo se exige lo propio de esta página.
    const propios = faltan.filter((t) => !/^\(?\d|@|©|Todos los derechos/.test(t));
    expect(propios).toEqual([]);
  });

  test('las frases que arma el script también están traducidas', () => {
    ['Dónde destaca', 'Dónde flojea', 'Coinciden {a} de {b}', 'Tarea del {a} · se reemplaza el {b}. Cada semana cambiamos la tarea y las preguntas.', '{a} de {b} cumplidos'].forEach((k) => {
      expect(typeof en[k]).toBe('string');
    });
  });
});

describe('Cómo verificamos: tarea de la semana', () => {
  const t = JSON.parse(leer('data/tarea-semanal.json'));

  test('trae la instrucción exacta, las 4 IA y un resultado por cada criterio', () => {
    expect(t.instruccion.length).toBeGreaterThan(40);
    expect(t.entregas.map((e) => e.ia)).toEqual(['chatgpt', 'claude', 'gemini', 'perplexity']);
    t.entregas.forEach((e) => t.criterios.forEach((c) => expect(typeof e.resultado[c.id]).toBe('boolean')));
  });

  test('dura 7 días: «vence» es 7 días después de la fecha', () => {
    const dias = (Date.parse(t.vence) - Date.parse(t.fecha)) / 86400000;
    expect(dias).toBe(7);
  });

  test('cada juego existe en semana/ tal como lo escribió la IA y no pide nada de internet', () => {
    t.entregas.forEach((e) => {
      const cod = leer('semana/' + e.archivo);
      expect(cod.toLowerCase()).toContain('<html');
      expect(cod).not.toMatch(/<script[^>]+src=|<link[^>]+href=|fetch\(|XMLHttpRequest|WebSocket|document\.cookie|window\.(top|parent)|localStorage/);
    });
  });

  test('el recuadro del juego va aislado (sandbox sin same-origin) y sin descargas', () => {
    expect(js).toContain('sandbox="allow-scripts"');
    expect(js).not.toContain('allow-same-origin');
    expect(js).not.toContain('allow-downloads');
  });

  test('solo /semana/ tiene su propia política (cerrada, con sandbox); el resto del sitio conserva la general', () => {
    const h = leer('_headers');
    const bloque = h.slice(h.indexOf('/semana/*'));
    expect(bloque).toContain("default-src 'none'");
    expect(bloque).toContain("connect-src 'none'");
    expect(bloque).toContain('sandbox allow-scripts');
    expect(h.slice(0, h.indexOf('/semana/*'))).toContain("frame-ancestors 'none'");
  });
});

describe('Cómo verificamos: sin zona de pruebas (William la quitó el 2026-11-24)', () => {
  test('la página y el script ya no la tienen y nunca usan eval', () => {
    expect(html).not.toContain('Zona de pruebas');
    expect(js).not.toContain('responderPrueba');
    expect(js).not.toMatch(/\beval\(|new Function|import\(/);
  });
});

describe('Cómo verificamos: competencia justa (datos)', () => {
  test('la tarea publicada dice a qué nivel corrieron las 4 IA y qué modelo usó cada una', () => {
    const t = JSON.parse(leer('data/tarea-semanal.json'));
    expect(['el modelo de punta (y más caro) de cada IA', 'los modelos de nivel alto de cada IA (no los más nuevos)', 'el modelo más económico de cada IA']).toContain(t.nivel_etiqueta);
    t.entregas.forEach((e) => {
      expect(typeof e.modelo).toBe('string');
      expect(e.costo).toBeGreaterThan(0);
    });
    expect(t.nota).toContain('Modelos usados');
  });
  test('cada texto de la tarea publicada (instrucción, criterios, notas y veredicto) está traducido', () => {
    const t = JSON.parse(leer('data/tarea-semanal.json'));
    const textos = [t.titulo, t.instruccion, t.veredicto, t.nota, t.nivel_etiqueta, ...t.criterios.map((c) => c.texto), ...t.entregas.map((e) => e.resultado.nota)];
    expect(textos.filter((x) => !(x in en))).toEqual([]);
  });
});

describe('Cómo verificamos: competencia justa', () => {
  test('el script muestra el nivel de los modelos y el modelo de cada IA', () => {
    expect(js).toContain('Competencia justa:');
    expect(js).toContain('esc(e.modelo)');
  });
});
