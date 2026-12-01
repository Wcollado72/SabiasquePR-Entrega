-- 2026-11-22 · Accesibilidad: transcripcion escrita y subtitulos (WebVTT) de videos y audios de `contenidos`.
-- Se aplica sola al arrancar el servidor (src/migraciones-auto.js); este archivo es el mismo SQL por si se prefiere pegarlo a mano.
-- IDEMPOTENTE y solo AGREGA columnas vacias: no cambia ni borra ningun dato.

ALTER TABLE contenidos ADD COLUMN IF NOT EXISTS transcripcion  text;
ALTER TABLE contenidos ADD COLUMN IF NOT EXISTS subtitulos_url text;
