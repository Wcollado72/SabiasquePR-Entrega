// Traducciones (Fase C2) de noticias, contenidos y productos. Se monta en DOS lugares con las mismas reglas:
//  - /api/admin/traducciones  (panel del sitio, sesion de admin)
//  - /api/fob/gestion/traducciones  (F.O.B. PR, con la llave de gestion y la aprobacion ✓ de William; solo producto y contenido)
// Desde 2026-11-23 el panel del sitio ya no tiene formularios de traduccion: se escriben desde F.O.B. PR.
const express = require('express');
const { pool } = require('../db');
const { enviarError500 } = require('../util/errores');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { validateTraduccion, TIPOS_VALIDOS, IDIOMAS_VALIDOS } = require('../validators/traduccion');

const router = express.Router();

// ── TRADUCCIONES (Fase C2) ──────────────────────────────────
// El nombre de la tabla sale de este mapa (nunca del request) para que el
// tipo que manda el cliente no pueda inyectar SQL.
const TABLA_POR_TIPO = { noticia: 'noticias', contenido: 'contenidos', producto: 'productos' };

async function cargarPieza(tipo, id) {
  const { rows } = await pool.query(`SELECT * FROM ${TABLA_POR_TIPO[tipo]} WHERE id = $1`, [id]);
  return rows[0] || null;
}

function idiomaOriginalDe(pieza) {
  return pieza.idioma_original === 'en' ? 'en' : 'es';
}

function tipoValido(res, tipo) {
  if (TIPOS_VALIDOS.includes(tipo)) return true;
  res.status(400).json({ ok: false, error: 'Tipo de contenido no valido.' });
  return false;
}

// GET <montaje>/:tipo/:id -- traducciones guardadas de una pieza
router.get('/:tipo/:id', requireAuth, requireAdmin, async (req, res) => {
  const { tipo, id } = req.params;
  if (!tipoValido(res, tipo)) return;
  try {
    const pieza = await cargarPieza(tipo, id);
    if (!pieza) return res.status(404).json({ ok: false, error: 'Contenido no encontrado.' });
    const { rows } = await pool.query(
      'SELECT idioma, campos, actualizado_en FROM traducciones WHERE tipo = $1 AND item_id = $2',
      [tipo, id]
    );
    res.json({
      ok: true,
      idiomaOriginal: idiomaOriginalDe(pieza),
      traducciones: Object.fromEntries(rows.map((r) => [r.idioma, { campos: r.campos, actualizadoEn: r.actualizado_en }])),
    });
  } catch (err) { enviarError500(res, err); }
});

// La columna actualizado_por es uuid: el servicio F.O.B. no tiene uno, se guarda vacío (el registro de F.O.B. anota quién aprobó).
const esUuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// PUT <montaje>/:tipo/:id/:idioma -- guardar (crear o reemplazar)
router.put('/:tipo/:id/:idioma', requireAuth, requireAdmin, async (req, res) => {
  const { tipo, id, idioma } = req.params;
  const { errors, campos } = validateTraduccion(tipo, idioma, req.body && req.body.campos);
  if (errors.length) return res.status(400).json({ ok: false, error: errors.join(' ') });
  try {
    const pieza = await cargarPieza(tipo, id);
    if (!pieza) return res.status(404).json({ ok: false, error: 'Contenido no encontrado.' });
    if (idiomaOriginalDe(pieza) === idioma) {
      return res.status(400).json({ ok: false, error: 'Ese ya es el idioma original de la pieza; edita la pieza directamente.' });
    }
    await pool.query(
      `INSERT INTO traducciones (tipo, item_id, idioma, campos, actualizado_por)
       VALUES ($1,$2,$3,$4::jsonb,$5)
       ON CONFLICT (tipo, item_id, idioma)
       DO UPDATE SET campos = EXCLUDED.campos, actualizado_en = now(), actualizado_por = EXCLUDED.actualizado_por`,
      [tipo, id, idioma, JSON.stringify(campos), esUuid(req.user.id) ? req.user.id : null]
    );
    res.json({ ok: true, campos });
  } catch (err) { enviarError500(res, err); }
});

// DELETE <montaje>/:tipo/:id/:idioma
router.delete('/:tipo/:id/:idioma', requireAuth, requireAdmin, async (req, res) => {
  const { tipo, id, idioma } = req.params;
  if (!tipoValido(res, tipo)) return;
  if (!IDIOMAS_VALIDOS.includes(idioma)) return res.status(400).json({ ok: false, error: 'Idioma no valido.' });
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM traducciones WHERE tipo = $1 AND item_id = $2 AND idioma = $3',
      [tipo, id, idioma]
    );
    if (rowCount === 0) return res.status(404).json({ ok: false, error: 'No hay traduccion guardada en ese idioma.' });
    res.json({ ok: true });
  } catch (err) { enviarError500(res, err); }
});

module.exports = router;
