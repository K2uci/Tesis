import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado, prohibido } from '@/lib/errores';
import { tienePermiso } from '@/lib/permisos';
import { calcularTotales } from '@/lib/calculos';
import { armarLineas, crearPedidoTx } from '@/servicios/pedidos';
import { siguienteNumero, textoOpc, idEsq, enteroPos, pct, monedaEsq, rangoFechas, num } from '@/servicios/comun';

const ESTADOS = ['BORRADOR', 'ENVIADA', 'ACEPTADA', 'RECHAZADA', 'CONVERTIDA'];

const cotEsq = z.object({
  clienteId: idEsq,
  moneda: monedaEsq.default('CUP'),
  detalles: z.array(z.object({ productoId: idEsq, cantidad: enteroPos, descuentoPct: pct.optional().default(0) })).min(1, 'Agregue al menos un producto'),
  descuentoPct: pct.optional().default(0),
  vigenteHasta: textoOpc,
  observaciones: textoOpc,
});

const quitar = ({ nombre, ...r }) => r;
const nulo = (v) => (v === '' || v === undefined ? null : v);

function verDescuentos(d, usuario) {
  const hay = d.descuentoPct > 0 || d.detalles.some((x) => x.descuentoPct > 0);
  if (hay && !tienePermiso(usuario, 'descuentos.aplicar')) throw prohibido('No está autorizado para aplicar descuentos');
}

/** RF49 */
export async function crearCotizacion(body, usuario) {
  const d = cotEsq.parse(body);
  verDescuentos(d, usuario);
  return prisma.$transaction(async (tx) => {
    const cliente = await tx.cliente.findUnique({ where: { id: d.clienteId } });
    if (!cliente || !cliente.activo) throw new ErrorNegocio('El cliente no existe o está dado de baja');
    const lineas = await armarLineas(tx, d.detalles, d.moneda, { puedeDescontar: true });
    const totales = calcularTotales(lineas, d.descuentoPct);
    const numero = await siguienteNumero(tx, 'COT');
    return tx.cotizacion.create({
      data: { numero, clienteId: cliente.id, gestorId: usuario.id, moneda: d.moneda, descuentoPct: d.descuentoPct, ...totales, vigenteHasta: d.vigenteHasta ? new Date(d.vigenteHasta) : null, observaciones: nulo(d.observaciones), detalles: { create: lineas.map(quitar) } },
    });
  });
}

/** RF50 */
export const listarCotizaciones = ({ q, estado, clienteId, desde, hasta } = {}) =>
  prisma.cotizacion.findMany({
    where: {
      ...(q ? { OR: [{ numero: { contains: q, mode: 'insensitive' } }, { cliente: { nombre: { contains: q, mode: 'insensitive' } } }] } : {}),
      ...(estado ? { estado } : {}),
      ...(clienteId ? { clienteId: Number(clienteId) } : {}),
      ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}),
    },
    include: { cliente: { select: { id: true, nombre: true } }, gestor: { select: { nombre: true } } },
    orderBy: { fecha: 'desc' },
    take: 300,
  });

export async function obtenerCotizacion(id) {
  const c = await prisma.cotizacion.findUnique({
    where: { id: Number(id) },
    include: { cliente: true, gestor: { select: { nombre: true } }, detalles: { include: { producto: { select: { codigo: true, nombre: true, unidad: true } } }, orderBy: { id: 'asc' } } },
  });
  if (!c) throw noEncontrado('Cotización');
  return c;
}

/** RF51: mientras no haya sido aceptada ni convertida. */
export async function modificarCotizacion(id, body, usuario) {
  const d = cotEsq.parse(body);
  verDescuentos(d, usuario);
  return prisma.$transaction(async (tx) => {
    const c = await tx.cotizacion.findUnique({ where: { id: Number(id) } });
    if (!c) throw noEncontrado('Cotización');
    if (!['BORRADOR', 'ENVIADA'].includes(c.estado)) throw new ErrorNegocio('Solo pueden modificarse cotizaciones en borrador o enviadas');
    const lineas = await armarLineas(tx, d.detalles, d.moneda, { puedeDescontar: true });
    const totales = calcularTotales(lineas, d.descuentoPct);
    await tx.cotizacionDetalle.deleteMany({ where: { cotizacionId: c.id } });
    return tx.cotizacion.update({
      where: { id: c.id },
      data: { clienteId: d.clienteId, moneda: d.moneda, descuentoPct: d.descuentoPct, ...totales, vigenteHasta: d.vigenteHasta ? new Date(d.vigenteHasta) : null, observaciones: nulo(d.observaciones), detalles: { create: lineas.map(quitar) } },
    });
  });
}

/** RF52 */
export async function eliminarCotizacion(id) {
  const c = await prisma.cotizacion.findUnique({ where: { id: Number(id) } });
  if (!c) throw noEncontrado('Cotización');
  if (['ACEPTADA', 'CONVERTIDA'].includes(c.estado) || c.pedidoId) throw new ErrorNegocio('No puede eliminarse una cotización aceptada o vinculada a un pedido');
  await prisma.cotizacion.delete({ where: { id: c.id } });
  return { ok: true };
}

const FLUJO = { ENVIADA: ['BORRADOR'], ACEPTADA: ['ENVIADA'], RECHAZADA: ['ENVIADA'], BORRADOR: ['ENVIADA'] };

export async function cambiarEstadoCotizacion(id, { estado }) {
  if (!ESTADOS.includes(estado) || estado === 'CONVERTIDA') throw new ErrorNegocio('Estado no válido');
  const c = await prisma.cotizacion.findUnique({ where: { id: Number(id) } });
  if (!c) throw noEncontrado('Cotización');
  if (!FLUJO[estado]?.includes(c.estado)) throw new ErrorNegocio(`No se puede pasar de ${c.estado} a ${estado}`);
  if (estado === 'ACEPTADA' && c.vigenteHasta && c.vigenteHasta < new Date()) throw new ErrorNegocio('La cotización está vencida');
  return prisma.cotizacion.update({ where: { id: c.id }, data: { estado } });
}

/** RF53: genera el pedido conservando productos, cantidades y precios acordados. */
export async function convertirEnPedido(id, usuario) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.cotizacion.findUnique({ where: { id: Number(id) }, include: { detalles: true } });
    if (!c) throw noEncontrado('Cotización');
    if (c.estado !== 'ACEPTADA') throw new ErrorNegocio('Solo pueden convertirse cotizaciones aceptadas por el cliente');
    const pedido = await crearPedidoTx(tx, {
      clienteId: c.clienteId, gestorId: c.gestorId, moneda: c.moneda, descuentoPct: num(c.descuentoPct),
      observaciones: `Generado desde la cotización ${c.numero}`, condiciones: c.observaciones,
      detalles: c.detalles.map((d) => ({ productoId: d.productoId, cantidad: d.cantidad, descuentoPct: num(d.descuentoPct), precioUnitario: num(d.precioUnitario) })),
    }, { ...usuario, permisos: [...usuario.permisos, 'descuentos.aplicar'] }, { preciosFijos: true });
    await tx.cotizacion.update({ where: { id: c.id }, data: { estado: 'CONVERTIDA', pedidoId: pedido.id } });
    return pedido;
  });
}
