// Reglas de negocio puras (sin acceso a base de datos): fáciles de probar.

/** Redondea a 2 decimales evitando errores de coma flotante. */
export function redondear(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Subtotal de una línea: cantidad × precio, con descuento porcentual (RF61, RF62). */
export function calcularLinea({ cantidad, precioUnitario, descuentoPct = 0 }) {
  const bruto = Number(cantidad) * Number(precioUnitario);
  return redondear(bruto * (1 - Number(descuentoPct || 0) / 100));
}

/** Subtotal, descuento global y total de un documento comercial (RF61). */
export function calcularTotales(lineas, descuentoGlobalPct = 0) {
  const subtotal = redondear(lineas.reduce((s, l) => s + calcularLinea(l), 0));
  const descuento = redondear((subtotal * Number(descuentoGlobalPct || 0)) / 100);
  return { subtotal, descuento, total: redondear(subtotal - descuento) };
}

/** Convierte un importe entre CUP y USD con el tipo de cambio (CUP por 1 USD) (RF84). */
export function convertir(importe, de, a, tasa) {
  if (de === a) return redondear(importe);
  const t = Number(tasa);
  if (!(t > 0)) throw new Error('Tipo de cambio inválido');
  return redondear(de === 'USD' ? Number(importe) * t : Number(importe) / t);
}

/** Estado de cobro de una factura según lo pagado (RF97, RF98). */
export function estadoCobro(total, pagado) {
  const t = redondear(total);
  const p = redondear(pagado);
  if (p <= 0) return 'PENDIENTE';
  return p + 0.004 >= t ? 'PAGADA' : 'PARCIAL';
}

export function importePendiente(total, pagado) {
  return Math.max(0, redondear(Number(total) - Number(pagado)));
}

// Máquina de estados del pedido (RF65).
export const TRANSICIONES = {
  PENDIENTE: ['CONFIRMADO', 'CANCELADO'],
  CONFIRMADO: ['EN_PREPARACION', 'CANCELADO'],
  EN_PREPARACION: ['DESPACHADO', 'CANCELADO'],
  DESPACHADO: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADO: [],
};

export function transicionValida(desde, hasta) {
  return (TRANSICIONES[desde] || []).includes(hasta);
}

/** Reparte una cantidad entre almacenes con disponibilidad, priorizando el de más stock (RF64). */
export function repartirReserva(disponibles, cantidad) {
  const orden = [...disponibles].sort((a, b) => b.disponible - a.disponible);
  let falta = cantidad;
  const reparto = [];
  for (const d of orden) {
    if (falta <= 0) break;
    const toma = Math.min(d.disponible, falta);
    if (toma > 0) {
      reparto.push({ almacenId: d.almacenId, cantidad: toma });
      falta -= toma;
    }
  }
  return { reparto, faltante: Math.max(0, falta) };
}

/** Consume lotes por orden de vencimiento (FEFO) (RF48). */
export function consumirFEFO(lotes, cantidad) {
  const orden = [...lotes].sort((a, b) => {
    if (!a.vencimiento && !b.vencimiento) return a.id - b.id;
    if (!a.vencimiento) return 1;
    if (!b.vencimiento) return -1;
    return new Date(a.vencimiento) - new Date(b.vencimiento);
  });
  let falta = cantidad;
  const consumos = [];
  for (const l of orden) {
    if (falta <= 0) break;
    const toma = Math.min(l.cantidad, falta);
    if (toma > 0) {
      consumos.push({ id: l.id, cantidad: toma });
      falta -= toma;
    }
  }
  return consumos;
}
