// Debate (editar y reportar) y verificacion en dos pasos del panel. Los formularios de Contenidos y Productos del
// panel se retiraron el 2026-11-23 (ahora viven en F.O.B. PR) y sus pruebas se quitaron con ellos.
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..', '..');
const frontend = path.join(raiz, 'frontend');
const leer = (f) => fs.readFileSync(path.join(/^(docs|backend)\/|^netlify\.toml$/.test(f) ? raiz : frontend, f), 'utf8');
const entre = (texto, inicio) => {
  const a = texto.indexOf(`// INICIO ${inicio}`);
  const b = texto.indexOf(`// FIN ${inicio}`);
  if (a < 0 || b < 0) throw new Error(`Faltan las marcas ${inicio} en el archivo`);
  return texto.slice(a, b);
};
const dic = JSON.parse(leer('i18n/en.json'));

describe('Debate: editar y reportar', () => {
  const js = leer('debate.js');
  const { datosEdicionPost } = new Function(`${entre(js, 'edicion-debate')}\nreturn { datosEdicionPost };`)();

  test('la edición reenvía lo que la API reemplaza (sub-sección, región, enlace) y recorta el texto', () => {
    const post = { subseccion: 'nuevos-humanos', enfoque: 'puerto-rico', enlace_media: 'https://x.test/a', enlace_media_tipo: 'video' };
    expect(datosEdicionPost(post, '  Hola  ', '  Cuerpo largo de prueba  ', false)).toEqual({
      titulo: 'Hola', cuerpo: 'Cuerpo largo de prueba', subseccion: 'nuevos-humanos',
      enfoque: 'puerto-rico', enlaceMedia: 'https://x.test/a', enlaceMediaTipo: 'video',
    });
  });

  test('sin región ni enlace no manda esos campos; el administrador conserva destacado y tema', () => {
    const post = { subseccion: 'educacion', destacado: true, tema_contenido_id: 'mi-tema' };
    expect(datosEdicionPost(post, 'Titulo', 'Cuerpo largo de prueba', false)).toEqual({
      titulo: 'Titulo', cuerpo: 'Cuerpo largo de prueba', subseccion: 'educacion',
    });
    expect(datosEdicionPost(post, 'Titulo', 'Cuerpo largo de prueba', true)).toMatchObject({ destacado: true, temaContenidoId: 'mi-tema' });
  });

  test('Editar llama a PATCH /api/foro/posts/:id y solo lo ve el dueño o el administrador', () => {
    expect(js).toMatch(/method: 'PATCH'/);
    expect(js).toMatch(/\$\{isOwner \|\| isAdmin \? '<button type="button" class="btn-alt debate-editar-post">Editar<\/button>'/);
  });

  test('Reportar usa un cuadro propio (no prompt) y no aparece en lo propio', () => {
    expect(js).not.toMatch(/\bprompt\(/);
    expect(js).toContain('pedirMotivoReporte');
    expect(leer('reporte.js')).toContain("document.createElement('dialog')");
    expect(js).toMatch(/\$\{isOwner \? '' : `<button[^`]*debate-reportar" data-tipo="debate_post"/);
    expect(js).toMatch(/currentUser\.id === c\.autor_id \? '' : `<button[^`]*debate-reportar" data-tipo="debate_comentario"/);
  });

  test('los textos nuevos del debate tienen traducción al inglés', () => {
    for (const t of ['Editar', 'Reportar contenido', 'Enviar reporte', 'Escribe al menos 5 caracteres.', 'Reporte enviado', 'editada', 'palabras']) {
      expect(dic[t]).toBeTruthy();
    }
  });
});

describe('2FA del panel: verifica solo al escribir el sexto dígito', () => {
  const js = leer('admin.js');
  const { soloDigitos, codigoCompleto } = new Function(`${entre(js, 'codigo-automatico')}\nreturn { soloDigitos, codigoCompleto };`)();

  test('deja solo números (también al pegar) y recorta a 6', () => {
    expect(soloDigitos('123 456')).toBe('123456');
    expect(soloDigitos('12a3-4b5c6d7')).toBe('123456');
    expect(soloDigitos('')).toBe('');
  });

  test('el código está completo solo con exactamente 6 dígitos', () => {
    expect(codigoCompleto('123456')).toBe(true);
    expect(codigoCompleto('12345')).toBe(false);
    expect(codigoCompleto('1234567')).toBe(false);
    expect(codigoCompleto('12345a')).toBe(false);
  });

  test('el campo envía el formulario al completar el código y no si ya se está verificando', () => {
    expect(js).toMatch(/input\.addEventListener\('input', \(\) => \{\s*input\.value = soloDigitos\(input\.value\);\s*if \(codigoCompleto\(input\.value\) && !boton\.disabled\) form\.requestSubmit\(\);/);
  });
});
