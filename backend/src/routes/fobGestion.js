// ============================================================
// fobGestion.js — puerta de gestión de F.O.B. PR para PRODUCTOS y CONTENIDOS (2026-11-21)
// ============================================================
// Decisión de William (2026-11-21): Contenidos y Productos se manejan desde F.O.B. PR, con SU ✓ en cada acción.
// Esta puerta deja a F.O.B. ver, crear, editar, ocultar, borrar y publicar productos y contenidos reutilizando
// EXACTAMENTE las mismas rutas y validaciones del panel del sitio (no hay segunda copia de la lógica).
//
// Seguridad:
//  - LLAVE PROPIA: solo con la variable FOB_GESTION_KEY_SHA256 (el hash SHA-256 de otra llave distinta de la de borradores);
//    sin ella responde 404 como si no existiera. La llave de borradores NO sirve aquí.
//  - Toda acción que CAMBIA algo (POST, PUT, PATCH, DELETE) exige además el encabezado x-fob-aprobacion: un código
//    que F.O.B. genera cuando William pulsa ✓ en esa acción. Sin él: 403. Cada acción queda en el registro del servidor.
//  - Solo alcanza tres grupos: /productos, /contenidos y /traducciones (de productos y contenidos). No toca usuarios, pagos, reportes ni nada más.
//  - Marca la petición como "servicio externo de confianza" (req.servicioExterno) para saltar el JWT y el MFA del
//    panel; ese marcador solo lo pone este archivo, nunca lo puede enviar un cliente.
const express = require('express');
const { crearGuardia } = require('./fobBorradores');
const productosRoutes = require('./productos');
const contenidosRoutes = require('./contenidos');
const traduccionesRoutes = require('./traducciones');

const router = express.Router();

router.use(crearGuardia('FOB_GESTION_KEY_SHA256'));

router.use((req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    const aprobacion = String(req.headers['x-fob-aprobacion'] || '');
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(aprobacion)) {
      return res.status(403).json({ ok: false, error: 'Falta la aprobación (✓) de William para esta acción.' });
    }
    console.log(JSON.stringify({ fob: 'accion-aprobada', metodo: req.method, ruta: req.originalUrl.split('?')[0], aprobacion }));
  }
  req.servicioExterno = true;
  req.user = { id: 'servicio-fob', email: null, rol: 'admin', nombre: 'F.O.B. PR' };
  next();
});

router.get('/estado', (_req, res) => {
  res.json({ ok: true, modo: 'gestion-con-aprobacion', alcance: ['productos', 'contenidos', 'traducciones'] });
});
router.use('/productos', productosRoutes);
router.use('/contenidos', contenidosRoutes);
// Traducciones al otro idioma: solo de productos y contenidos (no de noticias antiguas), con la misma aprobacion (✓).
router.use('/traducciones/:tipo', (req, res, next) => {
  if (!['producto', 'contenido'].includes(req.params.tipo)) return res.status(404).json({ ok: false, error: 'Solo se traducen productos y contenidos desde F.O.B.' });
  return next();
});
router.use('/traducciones', traduccionesRoutes);

module.exports = router;
