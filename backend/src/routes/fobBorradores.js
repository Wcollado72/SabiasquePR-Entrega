// ============================================================
// fobBorradores.js — puerta de el panel externo para DEJAR BORRADORES (2026-11-16)
// ============================================================
// Idea (decision del administrador): el panel externo puede DEPOSITAR piezas como BORRADOR, pero NUNCA publicar.
// Publicar sigue siendo del admin con verificación en dos pasos (MFA) desde el panel del sitio.
//
// Seguridad:
//  - APAGADA por defecto: si no existe la variable FOB_SERVICE_KEY_SHA256 en el servidor, estas rutas responden 404 como si no existieran.
//  - La llave se guarda en el servidor SOLO como hash SHA-256 (nunca la llave); en el panel externo vive en el Administrador de credenciales de Windows.
//  - Comparación en tiempo constante. Una llave mala = 401 sin detalles.
//  - Fuerza publicado=false, destacado=false y fijada=false: lo que entra queda oculto al público hasta que el admin lo revise y publique.
//  - Solo dos rutas: GET /estado (¿la llave sirve?) y POST /borradores (crear un borrador). No lee, edita ni borra nada existente.
//  - Escritura limitada por el mismo limitador estricto de las demás rutas de escritura (ver app.js).
const crypto = require('crypto');
const express = require('express');
const { crearContenido } = require('./contenidos');
const { enviarError500 } = require('../util/errores');

const router = express.Router();

function hashHex(texto) {
  return crypto.createHash('sha256').update(String(texto), 'utf8').digest('hex');
}

function iguales(a, b) {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Guardia de llave: cada puerta usa SU variable (solo el hash SHA-256). Sin la variable, la puerta no existe (404).
function crearGuardia(nombreVariable) {
  return function guardia(req, res, next) {
    // Puede haber VARIOS hashes separados por coma (una llave por equipo: la laptop y la nube).
    const esperados = (process.env[nombreVariable] || '').split(',').map((h) => h.trim().toLowerCase()).filter((h) => /^[0-9a-f]{64}$/.test(h));
    if (esperados.length === 0) {
      // Apagada: se comporta como una ruta que no existe.
      return res.status(404).json({ ok: false, error: 'No encontrado.' });
    }
    const llave = req.headers['x-fob-key'];
    if (!llave || !esperados.some((esperado) => iguales(hashHex(llave), esperado))) {
      return res.status(401).json({ ok: false, error: 'No autorizado.' });
    }
    req.fobServicio = true;
    next();
  };
}

const requireFobServicio = crearGuardia('FOB_SERVICE_KEY_SHA256');

// GET /api/fob/estado -- para que el panel externo compruebe que la conexión funciona (no devuelve datos del sitio).
router.get('/estado', requireFobServicio, (_req, res) => {
  res.json({ ok: true, modo: 'solo-borradores' });
});

// POST /api/fob/borradores -- crea UN borrador. Nunca publica.
router.post('/borradores', requireFobServicio, async (req, res) => {
  const cuerpo = { ...(req.body || {}), publicado: false, destacado: false, fijada: false };
  try {
    const r = await crearContenido(cuerpo);
    res.status(r.status).json(r.json);
  } catch (err) { enviarError500(res, err); }
});

module.exports = router;
module.exports.hashHex = hashHex;
module.exports.requireFobServicio = requireFobServicio;
module.exports.crearGuardia = crearGuardia;
