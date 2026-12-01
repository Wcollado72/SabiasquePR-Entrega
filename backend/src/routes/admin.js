const express = require('express');
const { pool } = require('../db');
const { enviarError500 } = require('../util/errores');
const { requireAuth, requireAdmin, requireModerador } = require('../middleware/auth');

const router = express.Router();

// Limites configurados en app.js (rate limiting) -- se muestran como dato de
// configuracion, no de uso en vivo: express-rate-limit usa un MemoryStore
// interno no expuesto fuera de app.js, asi que no hay forma honesta de leer
// "uso actual %" sin instrumentar un store custom (fuera de alcance hoy).
const RATE_LIMIT_CONFIG = { general: 300, escritura: 20, ventanaMin: 15 };
const COOLDOWN_HORAS_CUENTA_NUEVA = 1;

// GET /api/admin/estado-seguridad -- admin o moderador. Solo devuelve datos
// que se pueden calcular de verdad hoy (ver comentarios de cada campo) --
// nunca numeros de ejemplo/inventados.
router.get('/estado-seguridad', requireAuth, requireModerador, async (req, res) => {
  try {
    const [cooldown, edad] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS n FROM perfiles WHERE creado_en > now() - interval '${COOLDOWN_HORAS_CUENTA_NUEVA} hour'`),
      pool.query('SELECT COUNT(*)::int AS n FROM perfiles WHERE edad_confirmada = true'),
    ]);
    res.json({
      ok: true,
      cooldownActivos: cooldown.rows[0].n,
      cooldownHoras: COOLDOWN_HORAS_CUENTA_NUEVA,
      edadConfirmadasTotal: edad.rows[0].n,
      turnstileActivo: Boolean(process.env.TURNSTILE_SECRET_KEY),
      rateLimitConfig: RATE_LIMIT_CONFIG,
    });
  } catch (err) { enviarError500(res, err); }
});

// GET /api/admin/ordenes -- solo admin. Pedidos de la tienda, los mas recientes
// primero, con la direccion de envio/facturacion para poder despacharlos.
// Incluye el correo del comprador (dato de contacto, solo visible aqui).
router.get('/ordenes', requireAuth, requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const { rows } = await pool.query(
      `SELECT o.id, o.estado, o.total, o.items, o.envio_nombre, o.envio_direccion, o.facturacion_direccion,
              o.creado_en, o.usuario_id, pf.email AS comprador_email
       FROM ordenes o LEFT JOIN perfiles pf ON pf.id = o.usuario_id
       ORDER BY o.creado_en DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json({ ok: true, ordenes: rows, limit, offset });
  } catch (err) { enviarError500(res, err); }
});

// ── TRADUCCIONES (Fase C2): viven en ./traducciones.js (compartidas con la puerta de F.O.B.) ──
router.use('/traducciones', require('./traducciones'));

module.exports = router;
