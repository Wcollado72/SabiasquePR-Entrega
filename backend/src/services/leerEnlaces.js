// Lee (gratis, desde el servidor) el texto de los enlaces que envía la persona, para que la IA analice lo que dice la página
// y no solo la dirección. Usa la descarga segura que ya existe (sin direcciones internas, con tiempo y tamaño máximos).
// Si una página no se puede leer (bloquea lectura automática o se arma con JavaScript), se avisa para pedir que peguen el texto.
const { descargarHtml } = require('./articleExtractor');
const { textoVisible } = require('./textoPagina');

const MAX_ENLACES = 3;
const MAX_TEXTO = 7000;
const MIN_TEXTO = 250;

async function leerEnlaces(urls, { descargar = descargarHtml } = {}) {
  const lista = (Array.isArray(urls) ? urls : []).slice(0, MAX_ENLACES);
  return Promise.all(lista.map(async (url) => {
    try {
      const { html } = await descargar(url);
      const texto = textoVisible(html, MAX_TEXTO);
      return texto.length >= MIN_TEXTO ? { url, texto } : { url, error: 'La página casi no muestra texto (puede cargarse con JavaScript o pedir iniciar sesión).' };
    } catch (e) {
      return { url, error: 'No se pudo abrir la página automáticamente.' };
    }
  }));
}

module.exports = { leerEnlaces, MAX_ENLACES, MAX_TEXTO, MIN_TEXTO };
