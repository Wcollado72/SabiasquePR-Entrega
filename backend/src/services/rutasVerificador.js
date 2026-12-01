// Rutas del Verificador: según de qué trate lo que envía la persona, se le da a la IA una guía de qué revisar y se le
// ofrece una calculadora (el cálculo de dinero lo hace el código, no la IA, para que no se equivoque).
const CATEGORIAS = ['empleo', 'compra_vivienda', 'financiamiento', 'vehiculo', 'alquiler', 'mensaje_sospechoso', 'otro'];

const GUIA_RUTAS = {
  empleo: 'RUTA «OFERTA DE EMPLEO»: revisa si el enlace lleva al portal oficial de la empresa o es un reenvío; si piden pagos, depósitos o datos personales antes de contratar; el canal de contacto (solo redes o mensajería es señal de alerta); y contesta, SOLO si constan en el texto leído, plazo para aplicar, si exigen ser bilingüe, paga por hora, horas extra, beneficios y si exigen vehículo. Lo que no conste: «no consta en la oferta».',
  compra_vivienda: 'RUTA «COMPRA DE VIVIENDA»: de las fotos, enlaces y documentos extrae precio de venta, pronto, monto a financiar, tasa, plazo, cargos de cierre, seguros y cláusulas de penalidad o tasa variable. Si tienes monto, tasa anual y plazo, USA la herramienta calcular_financiamiento (pago mensual, total pagado al final, intereses) y muestra el resultado con sus supuestos. Compara con el mercado SOLO con fuentes que aparezcan en tu búsqueda (cítalas). No des consejo financiero ni legal: sugiere consultar a una persona asesora de vivienda y a un abogado.',
  financiamiento: 'RUTA «FINANCIAMIENTO/PRÉSTAMO»: extrae monto, tasa (nominal y, si aparece, APR), plazo, cargos, penalidades y si la tasa es fija o variable. USA calcular_financiamiento cuando haya monto, tasa y plazo y muestra cuánto se pagaría en total y cuánto son intereses. Señala cláusulas raras o cargos escondidos. No des consejo financiero ni legal.',
  vehiculo: 'RUTA «VEHÍCULO»: revisa precio frente al mercado (con fuentes citadas), fotos reutilizadas, título y gravámenes, pedido de depósito antes de verlo, y dónde ocurre la entrega.',
  alquiler: 'RUTA «ALQUILER»: revisa si piden depósito o llaves antes de ver el lugar, si las fotos aparecen en otros anuncios, si el precio está muy por debajo del mercado y si la persona se niega a mostrar el lugar.',
  mensaje_sospechoso: 'RUTA «MENSAJE SOSPECHOSO»: revisa urgencia, enlaces acortados o disfrazados, remitente que no coincide, pedido de claves, códigos o pagos, y errores típicos de phishing. Indica qué hacer si ya respondió o hizo clic.',
  otro: '',
};

const textoRuta = (categoria) => (GUIA_RUTAS[categoria] ? `\n${GUIA_RUTAS[categoria]}` : '');

// Préstamo de cuota fija: pago mensual, total pagado e intereses.
function calcularFinanciamiento({ monto, tasa_anual_pct: tasa, plazo_anios: anios, pronto = 0 }) {
  const M = Number(monto) - (Number(pronto) || 0), n = Math.round(Number(anios) * 12), r = Number(tasa) / 1200;
  if (!(M > 0) || !(n > 0) || !(Number(tasa) >= 0)) return { error: 'Faltan datos válidos (monto, tasa y plazo).' };
  const pago = r === 0 ? M / n : (M * r) / (1 - Math.pow(1 + r, -n));
  const total = pago * n;
  const redondo = (v) => Math.round(v * 100) / 100;
  return { monto_financiado: redondo(M), pago_mensual: redondo(pago), numero_de_pagos: n, total_pagado: redondo(total), intereses_totales: redondo(total - M), nota: 'Cálculo de cuota fija sin seguros, impuestos ni cargos de cierre.' };
}

const HERRAMIENTA_CALCULO = {
  name: 'calcular_financiamiento',
  description: 'Calcula pago mensual, total pagado e intereses de un préstamo de cuota fija. Úsala siempre que tengas monto, tasa anual y plazo.',
  input_schema: {
    type: 'object',
    properties: { monto: { type: 'number', description: 'Precio o monto total en dólares.' }, tasa_anual_pct: { type: 'number', description: 'Tasa anual en porcentaje, por ejemplo 6.5.' }, plazo_anios: { type: 'number' }, pronto: { type: 'number', description: 'Pago inicial en dólares (opcional).' } },
    required: ['monto', 'tasa_anual_pct', 'plazo_anios'],
  },
};

module.exports = { CATEGORIAS, GUIA_RUTAS, textoRuta, calcularFinanciamiento, HERRAMIENTA_CALCULO };
