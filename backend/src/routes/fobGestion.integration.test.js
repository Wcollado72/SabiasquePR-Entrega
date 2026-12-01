// Puerta de gestión de F.O.B. para productos y contenidos (con aprobación ✓ en cada cambio).
jest.mock('../middleware/auth', () => require('../test-utils/authMock'));
jest.mock('../db', () => ({ pool: { query: jest.fn(), connect: jest.fn() } }));

const crypto = require('crypto');
const request = require('supertest');
const { buildApp } = require('../app');
const { pool } = require('../db');

const LLAVE = 'llave-de-prueba-fob';
const HASH = crypto.createHash('sha256').update(LLAVE, 'utf8').digest('hex');
const APROBACION = 'aprobacion-abc12345';
const PRODUCTO_VALIDO = {
  nombre: 'Taza PRUEBA-borrar',
  descripcion: 'Una taza de ceramica.',
  precio: 12.5,
  imagen: 'images/taza.webp',
  imagenAlt: 'Foto de la taza',
};

let app;
beforeAll(() => {
  process.env.FOB_GESTION_KEY_SHA256 = HASH;
  app = buildApp();
});
afterAll(() => { delete process.env.FOB_GESTION_KEY_SHA256; delete process.env.FOB_SERVICE_KEY_SHA256; });
beforeEach(() => { pool.query.mockReset(); pool.connect.mockReset(); });

const conLlave = (r) => r.set('x-fob-key', LLAVE);

describe('guardia de la llave', () => {
  test('401 sin llave', async () => {
    const res = await request(app).get('/api/fob/gestion/estado');
    expect(res.status).toBe(401);
  });
  test('401 con llave equivocada', async () => {
    const res = await request(app).get('/api/fob/gestion/estado').set('x-fob-key', 'otra');
    expect(res.status).toBe(401);
  });
  test('404 si la puerta esta apagada (sin variable en el servidor)', async () => {
    delete process.env.FOB_GESTION_KEY_SHA256;
    const res = await conLlave(request(app).get('/api/fob/gestion/estado'));
    process.env.FOB_GESTION_KEY_SHA256 = HASH;
    expect(res.status).toBe(404);
  });
  test('la llave de borradores NO sirve en la puerta de gestion', async () => {
    process.env.FOB_SERVICE_KEY_SHA256 = crypto.createHash('sha256').update('llave-de-borradores', 'utf8').digest('hex');
    const res = await request(app).get('/api/fob/gestion/estado').set('x-fob-key', 'llave-de-borradores');
    expect(res.status).toBe(401);
  });
  test('acepta varios hashes separados por coma (laptop y nube)', async () => {
    const otra = crypto.createHash('sha256').update('llave-de-la-nube', 'utf8').digest('hex');
    process.env.FOB_GESTION_KEY_SHA256 = HASH + ',' + otra;
    const a = await request(app).get('/api/fob/gestion/estado').set('x-fob-key', LLAVE);
    const b = await request(app).get('/api/fob/gestion/estado').set('x-fob-key', 'llave-de-la-nube');
    const c = await request(app).get('/api/fob/gestion/estado').set('x-fob-key', 'ninguna');
    process.env.FOB_GESTION_KEY_SHA256 = HASH;
    expect([a.status, b.status, c.status]).toEqual([200, 200, 401]);
  });
  test('con llave buena, /estado dice el alcance', async () => {
    const res = await conLlave(request(app).get('/api/fob/gestion/estado'));
    expect(res.status).toBe(200);
    expect(res.body.alcance).toEqual(['productos', 'contenidos', 'traducciones']);
  });
  test('no alcanza rutas fuera de productos y contenidos', async () => {
    const res = await conLlave(request(app).get('/api/fob/gestion/perfil'));
    expect(res.status).toBe(404);
  });
});

describe('lectura (no pide aprobacion)', () => {
  test('lista de contenidos incluye borradores', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 'a', publicado: false, titulo: 'Borrador' }] });
    pool.query.mockResolvedValue({ rows: [] });
    const res = await conLlave(request(app).get('/api/fob/gestion/contenidos'));
    expect(res.status).toBe(200);
    expect(pool.query.mock.calls[0][0]).not.toMatch(/publicado = true/);
  });
});

describe('cambios exigen la aprobacion (✓)', () => {
  test('403 al crear un producto sin aprobacion', async () => {
    const res = await conLlave(request(app).post('/api/fob/gestion/productos')).send(PRODUCTO_VALIDO);
    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });
  test('403 con una aprobacion mal formada', async () => {
    const res = await conLlave(request(app).post('/api/fob/gestion/productos')).set('x-fob-aprobacion', 'x').send(PRODUCTO_VALIDO);
    expect(res.status).toBe(403);
  });
  test('201 al crear un producto con aprobacion', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] }); // slug libre
    pool.query.mockResolvedValueOnce({ rows: [{ id: 'taza-prueba-borrar', nombre: 'Taza PRUEBA-borrar' }] });
    const res = await conLlave(request(app).post('/api/fob/gestion/productos'))
      .set('x-fob-aprobacion', APROBACION).send(PRODUCTO_VALIDO);
    expect(res.status).toBe(201);
    expect(res.body.producto.id).toBe('taza-prueba-borrar');
  });
  test('403 al borrar sin aprobacion y 200 con aprobacion', async () => {
    const sin = await conLlave(request(app).delete('/api/fob/gestion/productos/taza-prueba-borrar'));
    expect(sin.status).toBe(403);
    pool.query.mockResolvedValueOnce({ rowCount: 1 });
    const con = await conLlave(request(app).delete('/api/fob/gestion/productos/taza-prueba-borrar'))
      .set('x-fob-aprobacion', APROBACION);
    expect(con.status).toBe(200);
  });
  test('403 al editar un contenido sin aprobacion', async () => {
    const res = await conLlave(request(app).put('/api/fob/gestion/contenidos/algo')).send({ titulo: 'Nuevo titulo' });
    expect(res.status).toBe(403);
  });
});

describe('traducciones al inglés desde F.O.B. (con aprobación ✓)', () => {
  const TRAD = { campos: { nombre: 'PRUEBA Mug', descripcion: 'A ceramic mug.', imagen_alt: 'Photo of the mug' } };
  test('leer la traducción de un producto no pide aprobación', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 'taza' }] })
      .mockResolvedValueOnce({ rows: [{ idioma: 'en', campos: { nombre: 'Mug' }, actualizado_en: '2026-11-23T00:00:00Z' }] });
    const res = await conLlave(request(app).get('/api/fob/gestion/traducciones/producto/taza'));
    expect(res.status).toBe(200);
    expect(res.body.idiomaOriginal).toBe('es');
    expect(res.body.traducciones.en.campos).toEqual({ nombre: 'Mug' });
  });
  test('403 al guardar una traducción sin aprobación y 200 con aprobación', async () => {
    const sin = await conLlave(request(app).put('/api/fob/gestion/traducciones/producto/taza/en')).send(TRAD);
    expect(sin.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
    pool.query.mockResolvedValueOnce({ rows: [{ id: 'taza' }] }).mockResolvedValueOnce({ rows: [] });
    const con = await conLlave(request(app).put('/api/fob/gestion/traducciones/producto/taza/en'))
      .set('x-fob-aprobacion', APROBACION).send(TRAD);
    expect(con.status).toBe(200);
    expect(con.body.campos.nombre).toBe('PRUEBA Mug');
  });
  test('F.O.B. guarda la traducción sin autor uuid (la columna es uuid: se manda null, no «servicio-fob»)', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 'taza' }] }).mockResolvedValueOnce({ rows: [] });
    await conLlave(request(app).put('/api/fob/gestion/traducciones/producto/taza/en')).set('x-fob-aprobacion', APROBACION).send(TRAD);
    expect(pool.query.mock.calls[1][1][4]).toBeNull();
  });
  test('403 al quitar una traducción sin aprobación', async () => {
    const res = await conLlave(request(app).delete('/api/fob/gestion/traducciones/contenido/algo/en'));
    expect(res.status).toBe(403);
  });
  test('las noticias antiguas no se traducen desde F.O.B. (404) y no se toca la base', async () => {
    const res = await conLlave(request(app).get('/api/fob/gestion/traducciones/noticia/algo'));
    expect(res.status).toBe(404);
    expect(pool.query).not.toHaveBeenCalled();
  });
  test('sin llave no se entra a las traducciones', async () => {
    const res = await request(app).get('/api/fob/gestion/traducciones/producto/taza');
    expect(res.status).toBe(401);
  });
});

describe('el marcador no se puede mandar desde fuera', () => {
  test('las rutas normales siguen pidiendo sesion aunque se mande la llave', async () => {
    const res = await request(app).post('/api/productos').set('x-fob-key', LLAVE)
      .set('x-fob-aprobacion', APROBACION).send(PRODUCTO_VALIDO);
    expect(res.status).toBe(401);
  });
});
