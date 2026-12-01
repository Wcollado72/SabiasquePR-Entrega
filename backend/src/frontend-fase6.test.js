// Frontend de la Fase 6: reporte de comentarios de artículos y avisos de Mi cuenta.
const fs = require('fs');
const path = require('path');

const frontend = path.join(__dirname, '..', '..', 'frontend');
const leer = (f) => fs.readFileSync(path.join(frontend, f), 'utf8');
const dic = JSON.parse(leer('i18n/en.json'));

describe('Reportar comentarios de artículos', () => {
  test('el cuadro de reporte es compartido y se carga antes que debate.js y comentarios.js', () => {
    const paginas = ['articulo.html', 'recurso.html', 'educacion.html', 'revolucion-humana.html'];
    paginas.forEach((p) => {
      const h = leer(p);
      expect(h).toContain('reporte.js');
      const consumidor = h.includes('comentarios.js') ? 'comentarios.js' : 'debate.js';
      expect(h.indexOf('reporte.js')).toBeLessThan(h.indexOf(consumidor));
    });
    expect(leer('sw.js')).toContain("'/reporte.js'");
  });

  test('comentarios.js reporta con el tipo articulo_comentario y el moderador puede eliminar', () => {
    const js = leer('comentarios.js');
    expect(js).toContain("tipo: 'articulo_comentario'");
    expect(js).toContain("currentUserRol === 'moderador'");
    expect(js).toMatch(/currentUser\.id === c\.autor_id\) \? '' : `<button[^`]*comentario-reportar/);
  });

  test('los textos nuevos tienen traducción al inglés', () => {
    ['Moderador', 'Reportar', 'Reporte enviado', 'Inicia sesión para reportar.', 'Ya reportaste esto y sigue pendiente de revisión.',
      'Este nombre se muestra públicamente en tus publicaciones y comentarios. Si lo dejas vacío, se usa un nombre genérico como «Participante-a3f9». No uses tu correo.']
      .forEach((t) => expect(dic[t]).toBeTruthy());
  });
});

describe('Mi cuenta', () => {
  test('avisa que el nombre es público y muestra la etiqueta y el enlace del moderador', () => {
    const cuenta = leer('mi-cuenta.html');
    expect(cuenta).toContain('Este nombre se muestra públicamente');
    const js = leer('mi-cuenta.js');
    expect(js).toContain("moderador: 'Moderador'");
    expect(js).toContain("user.rol === 'admin' || user.rol === 'moderador'");
  });
});
