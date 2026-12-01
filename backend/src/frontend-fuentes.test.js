// Taller E4: «otras fuentes» en las páginas públicas (las cajas del panel se retiraron el 2026-11-23 con los formularios).
const fs = require('fs');
const path = require('path');

const frontend = path.join(__dirname, '..', '..', 'frontend');
const leer = (f) => fs.readFileSync(path.join(frontend, f), 'utf8');

describe('páginas públicas: «Otras fuentes»', () => {
  // Un «document» minimo: lo unico que usa escapeHtml es createElement('div') con textContent -> innerHTML.
  const documentoFalso = {
    createElement: () => {
      let texto = '';
      return {
        set textContent(v) { texto = v; },
        get innerHTML() { return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
      };
    },
  };
  const ventana = {};
  new Function('window', 'document', leer('editorial.js'))(ventana, documentoFalso);
  const otras = ventana.SQPR.otrasFuentesHtml;

  test('lista cada fuente, con enlace solo si es http(s) seguro, y escapa el nombre', () => {
    const h = otras([
      { nombre: 'El Nuevo Día', url: 'https://elnuevodia.com/a?x=1&y=2' }, { nombre: 'Libro <i>', url: '' }, { nombre: 'Trampa', url: 'javascript:alert(1)' },
    ]);
    expect(h).toContain('<p class="article-source article-source-extra">Otras fuentes:</p>');
    expect(h).toContain('<a href="https://elnuevodia.com/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">El Nuevo Día</a>');
    expect(h).toContain('<li>Libro &lt;i&gt;</li>');
    expect(h).toContain('<li>Trampa</li>');
    expect(h).not.toContain('javascript:');
  });

  test('sin fuentes (o datos raros) no pinta nada', () => {
    expect(otras([])).toBe('');
    expect(otras(undefined)).toBe('');
    expect(otras('x')).toBe('');
    expect(otras([null, { url: 'https://x.com' }])).toBe('');
  });

  test('la página de contenido la usa y el texto está traducido al inglés', () => {
    expect(leer('recurso.js')).toContain('S.otrasFuentesHtml(item.fuentes)');
    expect(JSON.parse(leer('i18n/en.json'))['Otras fuentes:']).toBe('Other sources:');
  });
});
