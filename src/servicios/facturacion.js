import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado } from '@/lib/errores';
import { calcularLinea, calcularTotales, convertir, estadoCobro, importePendiente, redondear } from '@/lib/calculos';
import { siguienteNumero, tasaVigente, textoOpc, textoReq, idEsq, monedaEsq, rangoFechas, num } from '@/servicios/comun';

const nulo = (v) => (v === '' || v === undefined ? null : v);

// ---------- Facturas (RF75-RF87) ----------
/** RF75, RF79-RF85 */
export async function generarFactura(body, usuario) {
  const d = z.object({ pedidoId: idEsq, moneda: monedaEsq.optional(), observaciones: textoOpc }).parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await tx.pedido.findUnique({ where: { id: d.pedidoId }, include: { detalles: { include: { producto: true } }, cliente: true, gestor: true, facturas: true } });
    if (!p) throw noEncontrado('Pedido');
    if (['PENDIENTE', 'CANCELADO'].includes(p.estado)) throw new ErrorNegocio('Solo pueden facturarse pedidos confirmados');
    if (p.facturas.some((f) => f.estado === 'EMITIDA')) throw new ErrorNegocio('El pedido ya tiene una factura emitida');
    const moneda = d.moneda || p.moneda;
    const tasa = await tasaVigente(tx);
    if (moneda !== p.moneda && !tasa) throw new ErrorNegocio('Registre un tipo de cambio vigente para facturar en otra moneda');

    const lineas = p.detalles.map((x) => {
      const precioUnitario = moneda === p.moneda ? num(x.precioUnitario) : convertir(num(x.precioUnitario), p.moneda, moneda, tasa);
      const base = { cantidad: x.cantidad, precioUnitario, descuentoPct: num(x.descuentoPct) };
      return { codigo: x.producto.codigo, descripcion: x.producto.nombre, ...base, subtotal: calcularLinea(base) };
    });
    const totales = calcularTotales(lineas, num(p.descuentoPct));
    const numero = await siguienteNumero(tx, 'FAC');
    return tx.factura.create({
      data: {
        numero, pedidoId: p.id, clienteId: p.clienteId, gestorId: p.gestorId ?? usuario.id, moneda, tipoCambio: tasa ?? 1, ...totales,
        observaciones: nulo(d.observaciones),
        clienteNombre: p.cliente.nombre, clienteIdent: p.cliente.identificacion, clienteDireccion: p.cliente.direccion,
        gestorNombre: p.gestor?.nombre ?? usuario.nombre,
        detalles: { create: lineas },
      },
      include: { detalles: true },
    });
  });
}

/** RF76 */
export async function listarFacturas({ q, estado, estadoCobro: ec, clienteId, gestorId, desde, hasta, moneda } = {}) {
  const lista = await prisma.factura.findMany({
    where: {
      ...(q ? { OR: [{ numero: { contains: q, mode: 'insensitive' } }, { clienteNombre: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(estado ? { estado } : {}),
      ...(ec ? { estadoCobro: ec } : {}),
      ...(clienteId ? { clienteId: Number(clienteId) } : {}),
      ...(gestorId ? { gestorId: Number(gestorId) } : {}),
      ...(moneda ? { moneda } : {}),
      ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}),
    },
    include: { pedido: { select: { numero: true } }, pagos: { where: { estado: 'REGISTRADO' }, select: { importeFactura: true } } },
    orderBy: { fecha: 'desc' },
    take: 300,
  });
  return lista.map(({ pagos, ...f }) => {
    const pagado = redondear(pagos.reduce((s, x) => s + num(x.importeFactura), 0));
    return { ...f, pagado, pendiente: f.estado === 'ANULADA' ? 0 : importePendiente(num(f.total), pagado) };
  });
}

export async function obtenerFactura(id, { clienteId } = {}) {
  const f = await prisma.factura.findUnique({
    where: { id: Number(id) },
    include: { detalles: { orderBy: { id: 'asc' } }, pedido: { select: { id: true, numero: true } }, pagos: { include: { metodoPago: { select: { nombre: true } } }, orderBy: { fecha: 'asc' } } },
  });
  if (!f || (clienteId && f.clienteId !== clienteId)) throw noEncontrado('Factura');
  const pagado = redondear(f.pagos.filter((x) => x.estado === 'REGISTRADO').reduce((s, x) => s + num(x.importeFactura), 0));
  return { ...f, pagado, pendiente: f.estado === 'ANULADA' ? 0 : importePendiente(num(f.total), pagado) };
}

/** RF77: corrección autorizada, conservando el documento original en la auditoría. */
export async function modificarFactura(id, body, ctx) {
  const d = z.object({
    clienteNombre: textoReq('El nombre del cliente es obligatorio'), clienteIdent: textoReq('La identificación es obligatoria'),
    clienteDireccion: textoOpc, observaciones: textoOpc, motivo: textoReq('Debe indicar el motivo de la corrección'),
  }).parse(body);
  const f = await prisma.factura.findUnique({ where: { id: Number(id) } });
  if (!f) throw noEncontrado('Factura');
  if (f.estado !== 'EMITIDA') throw new ErrorNegocio('No pueden corregirse facturas anuladas');
  const { motivo, ...datos } = d;
  ctx.detalle = {
    motivo,
    antes: { clienteNombre: f.clienteNombre, clienteIdent: f.clienteIdent, clienteDireccion: f.clienteDireccion, observaciones: f.observaciones },
    despues: datos,
  };
  return prisma.factura.update({ where: { id: f.id }, data: { ...datos, clienteDireccion: nulo(datos.clienteDireccion), observaciones: nulo(datos.observaciones) } });
}

/** RF78, RF113 */
export async function anularFactura(id, body) {
  const { motivo } = z.object({ motivo: textoReq('Debe indicar el motivo de la anulación') }).parse(body);
  const f = await prisma.factura.findUnique({ where: { id: Number(id) }, include: { pagos: true } });
  if (!f) throw noEncontrado('Factura');
  if (f.estado === 'ANULADA') throw new ErrorNegocio('La factura ya está anulada');
  if (f.pagos.some((p) => p.estado === 'REGISTRADO')) throw new ErrorNegocio('La factura tiene pagos registrados; anúlelos primero');
  return prisma.factura.update({ where: { id: f.id }, data: { estado: 'ANULADA', motivoAnulacion: motivo, estadoCobro: 'PENDIENTE' } });
}

// ---------- Pagos (RF88-RF100) ----------
const pagoEsq = z.object({
  facturaId: idEsq, metodoPagoId: idEsq, importe: z.coerce.number().positive('El importe debe ser mayor que cero'),
  moneda: monedaEsq, tasaCambio: z.coerce.number().positive().optional().nullable().or(z.literal('')),
  referencia: textoOpc, fecha: textoOpc,
});

async function pagadoDe(tx, facturaId, exceptoPagoId) {
  const pagos = await tx.pago.findMany({ where: { facturaId, estado: 'REGISTRADO', ...(exceptoPagoId ? { id: { not: exceptoPagoId } } : {}) } });
  return redondear(pagos.reduce((s, p) => s + num(p.importeFactura), 0));
}

async function sincronizarCobro(tx, factura) {
  const pagado = await pagadoDe(tx, factura.id);
  await tx.factura.update({ where: { id: factura.id }, data: { estadoCobro: estadoCobro(num(factura.total), pagado) } });
}

/** Calcula el equivalente en la moneda de la factura y valida que no exceda lo pendiente. */
async function prepararPago(tx, d, exceptoPagoId) {
  const f = await tx.factura.findUnique({ where: { id: d.facturaId } });
  if (!f) throw noEncontrado('Factura');
  if (f.estado !== 'EMITIDA') throw new ErrorNegocio('Solo pueden registrarse pagos sobre facturas emitidas');
  const m = await tx.metodoPago.findUnique({ where: { id: d.metodoPagoId } });
  if (!m || !m.activo) throw new ErrorNegocio('El método de pago no existe o está deshabilitado');
  let tasa = 1;
  let equivalente = d.importe;
  if (d.moneda !== f.moneda) {
    tasa = Number(d.tasaCambio) || (await tasaVigente(tx));
    if (!tasa) throw new ErrorNegocio('Indique o registre un tipo de cambio para pagar en otra moneda');
    equivalente = convertir(d.importe, d.moneda, f.moneda, tasa);
  }
  const pendiente = importePendiente(num(f.total), await pagadoDe(tx, f.id, exceptoPagoId));
  if (equivalente > pendiente + 0.01) throw new ErrorNegocio(`El pago (${equivalente} ${f.moneda}) excede el importe pendiente (${pendiente} ${f.moneda})`);
  return { f, tasa, equivalente };
}

/** RF92, RF96, RF97, RF99 */
export async function registrarPago(body, usuario) {
  const d = pagoEsq.parse(body);
  return prisma.$transaction(async (tx) => {
    const { f, tasa, equivalente } = await prepararPago(tx, d);
    const pago = await tx.pago.create({
      data: { facturaId: f.id, metodoPagoId: d.metodoPagoId, importe: d.importe, moneda: d.moneda, tasaCambio: tasa, importeFactura: equivalente, referencia: nulo(d.referencia), fecha: d.fecha ? new Date(d.fecha) : new Date(), usuarioId: usuario.id },
    });
    await sincronizarCobro(tx, f);
    return pago;
  });
}

/** RF94: conserva el historial de modificaciones en la auditoría. */
export async function modificarPago(id, body, ctx) {
  const d = pagoEsq.omit({ facturaId: true }).extend({ motivo: textoReq('Indique el motivo de la corrección') }).parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await tx.pago.findUnique({ where: { id: Number(id) } });
    if (!p) throw noEncontrado('Pago');
    if (p.estado !== 'REGISTRADO') throw new ErrorNegocio('No puede modificarse un pago anulado');
    const { f, tasa, equivalente } = await prepararPago(tx, { ...d, facturaId: p.facturaId }, p.id);
    ctx.detalle = { motivo: d.motivo, antes: { importe: p.importe, moneda: p.moneda, metodoPagoId: p.metodoPagoId, referencia: p.referencia, fecha: p.fecha }, despues: { importe: d.importe, moneda: d.moneda, metodoPagoId: d.metodoPagoId, referencia: d.referencia, fecha: d.fecha } };
    const r = await tx.pago.update({ where: { id: p.id }, data: { metodoPagoId: d.metodoPagoId, importe: d.importe, moneda: d.moneda, tasaCambio: tasa, importeFactura: equivalente, referencia: nulo(d.referencia), ...(d.fecha ? { fecha: new Date(d.fecha) } : {}) } });
    await sincronizarCobro(tx, f);
    return r;
  });
}

/** RF95, RF113 */
export async function anularPago(id, body) {
  const { motivo } = z.object({ motivo: textoReq('Debe indicar el motivo de la anulación') }).parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await tx.pago.findUnique({ where: { id: Number(id) }, include: { factura: true } });
    if (!p) throw noEncontrado('Pago');
    if (p.estado === 'ANULADO') throw new ErrorNegocio('El pago ya está anulado');
    await tx.pago.update({ where: { id: p.id }, data: { estado: 'ANULADO', motivoAnulacion: motivo } });
    await sincronizarCobro(tx, p.factura);
    return { ok: true };
  });
}

/** RF93 */
export function listarPagos({ clienteId, facturaId, metodoPagoId, moneda, estado, desde, hasta } = {}) {
  return prisma.pago.findMany({
    where: {
      ...(facturaId ? { facturaId: Number(facturaId) } : {}),
      ...(clienteId ? { factura: { clienteId: Number(clienteId) } } : {}),
      ...(metodoPagoId ? { metodoPagoId: Number(metodoPagoId) } : {}),
      ...(moneda ? { moneda } : {}),
      ...(estado ? { estado } : {}),
      ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}),
    },
    include: { factura: { select: { id: true, numero: true, clienteNombre: true, moneda: true } }, metodoPago: { select: { nombre: true } } },
    orderBy: { fecha: 'desc' },
    take: 300,
  });
}

/** RF98, RF100 */
export async function cuentasPorCobrar({ clienteId } = {}) {
  const facturas = await listarFacturas({ estado: 'EMITIDA', clienteId });
  return facturas.filter((f) => f.estadoCobro !== 'PAGADA');
}
