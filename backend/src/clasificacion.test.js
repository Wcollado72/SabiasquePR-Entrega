// Sub-sección única del formulario de Contenidos (frontend/clasificacion.js).
const clasif = require('../../frontend/clasificacion.js');
const validador = require('./validators/contenido');

describe('clasificacion', () => {
  test('las listas coinciden con las que valida el backend', () => {
    const todas = [...clasif.CATEGORIAS_NOTICIAS, ...clasif.CATEGORIAS_EDUCACION];
    expect([...todas].sort()).toEqual([...validador.CATEGORIAS_VALIDAS].sort());
    expect([...clasif.SUBSECCIONES_RH].sort()).toEqual([...validador.SUBSECCIONES_VALIDAS].sort());
    expect(validador.CATEGORIAS_VALIDAS).toContain(clasif.CATEGORIA_POR_DEFECTO_RH);
  });

  test('clavesDe devuelve la lista de cada sección', () => {
    expect(clasif.clavesDe('noticias')).toHaveLength(12);
    expect(clasif.clavesDe('educacion')).toHaveLength(4);
    expect(clasif.clavesDe('revolucion-humana')).toHaveLength(5);
  });

  test('solo Revolución Humana permite dejarla vacía', () => {
    expect(clasif.esObligatoria('noticias')).toBe(true);
    expect(clasif.esObligatoria('educacion')).toBe(true);
    expect(clasif.esObligatoria('revolucion-humana')).toBe(false);
  });

  test('aCampos: Noticias y Educación guardan la categoría y ninguna sub-sección', () => {
    expect(clasif.aCampos('noticias', 'crimen')).toEqual({ categoria: 'crimen', subseccion: null });
    expect(clasif.aCampos('educacion', 'leyes-educativas')).toEqual({ categoria: 'leyes-educativas', subseccion: null });
  });

  test('aCampos: Revolución Humana usa la categoría por defecto o conserva la guardada', () => {
    expect(clasif.aCampos('revolucion-humana', 'logica-humana')).toEqual({ categoria: 'cultura', subseccion: 'logica-humana' });
    expect(clasif.aCampos('revolucion-humana', '')).toEqual({ categoria: 'cultura', subseccion: null });
    expect(clasif.aCampos('revolucion-humana', 'nuevos-humanos', 'salud')).toEqual({ categoria: 'salud', subseccion: 'nuevos-humanos' });
  });

  test('aValor es la operación inversa al cargar una pieza', () => {
    expect(clasif.aValor('noticias', null, 'crimen')).toBe('crimen');
    expect(clasif.aValor('revolucion-humana', 'logica-humana', 'cultura')).toBe('logica-humana');
    expect(clasif.aValor('revolucion-humana', null, 'cultura')).toBe('');
  });
});

describe('seccion «verificador» (video instruccional, 2026-11-16)', () => {
  test('no tiene sub-secciones, no las exige y guarda la categoria por defecto', () => {
    expect(clasif.clavesDe('verificador')).toEqual([]);
    expect(clasif.esObligatoria('verificador')).toBe(false);
    expect(clasif.aCampos('verificador', '', undefined)).toEqual({ categoria: 'cultura', subseccion: null });
    expect(clasif.aValor('verificador', null, 'cultura')).toBe('');
  });
  test('el servidor acepta esa seccion', () => {
    expect(validador.SECCIONES_VALIDAS).toContain('verificador');
  });
});
