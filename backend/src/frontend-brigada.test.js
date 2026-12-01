// Desde 2026-11-23 el panel de administración del sitio ya NO tiene los formularios de contenidos ni de productos
// (ni la mesa de agentes, ni las pestañas, ni las cajas de URL e idioma): se gestionan desde F.O.B. PR con la
// aprobación (✓) de la persona administradora. Estas pruebas aseguran que no quedó nada de ellos en la página.
const fs = require('fs');
const path = require('path');

const frontend = path.join(__dirname, '..', '..', 'frontend');
const leer = (f) => fs.readFileSync(path.join(frontend, f), 'utf8');
const html = leer('admin.html');
const js = leer('admin.js');

describe('el admin del sitio solo conserva la entrada segura y el aviso hacia F.O.B. PR', () => {
  test.each(['contenidos', 'productos', 'seguridad', 'agentes', 'gastos', 'reportes', 'taller', 'noticias'])('no existe la pestaña %s', (tab) => {
    expect(html).not.toContain(`data-tab="${tab}"`);
    expect(html).not.toContain(`id="admin-panel-${tab}"`);
  });

  test('no quedan la mesa de agentes, los niveles de Contenidos ni las cajas de URL e idioma', () => {
    ['synth-levels', 'brigada-mesa', 'brigada-url-contenido', 'ac-idioma-original', 'ac-fuente-url', 'ia-url', 'an-fuente-url'].forEach((id) => {
      expect(html).not.toContain(id);
    });
    expect(html).not.toContain('NIVEL 1 — CLASIFICACIÓN');
  });

  test('no quedan los selectores de imagen ni de video, ni las cajas de traducción', () => {
    ['image-picker-modal', 'youtube-picker-modal', 'tr-contenido', 'tr-producto'].forEach((id) => expect(html).not.toContain(id));
  });

  test('admin.js ya no maneja contenidos, productos ni traducciones, pero conserva la verificación en dos pasos', () => {
    ['loadContenidos', 'loadProductos', 'bindTraducciones', 'activarSynthPanel', 'openImagePicker'].forEach((nombre) => {
      expect(js).not.toContain(nombre);
    });
    expect(js).toContain('pasoMfa');
    expect(js).toContain('prepararEnlaceFob');
  });

  test('el aviso explica dónde se gestionan ahora y el botón de F.O.B. sigue en la página', () => {
    expect(html).toContain('id="admin-aviso-fob"');
    expect(html).toContain('Contenidos y productos: ahora en F.O.B. PR');
    expect(html).toContain('id="abrir-fob"');
  });
});
