import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado } from '@/lib/errores';
import { textoReq, textoOpc, vacioANull, aBool } from '@/servicios/comun';

const clienteEsq = z.object({
  nombre: textoReq('El nombre o razón social es obligatorio'),
  identificacion: z.string().trim().min(3, 'La identificación es obligatoria (mín. 3 caracteres)'),
  telefono: textoOpc,
  direccion: textoOpc,
  correo: z.string().trim().email('Correo inválido').optional().nullable().or(z.literal('')),
  gestorId: z.coerce.number().int().positive().optional().nullable().or(z.literal('')),
});

const incluir = { gestor: { select: { id: true, nombre: true } } };

async function validarGestor(gestorId) {
  if (!gestorId) return null;
  const g = await prisma.usuario.findUnique({ where: { id: Number(gestorId) }, include: { rol: true } });
  if (!g || !g.activo || g.rol.permisos.includes('portal.cliente')) throw new ErrorNegocio('El gestor de ventas indicado no es válido');
  return g.id;
}

export function listarClientes({ q, activo, gestorId } = {}) {
  return prisma.cliente.findMany({
    where: {
      ...(q ? { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { identificacion: { contains: q, mode: 'insensitive' } }, { telefono: { contains: q } }] } : {}),
      ...(aBool(activo) !== undefined ? { activo: aBool(activo) } : {}),
      ...(gestorId ? { gestorId: Number(gestorId) } : {}),
    },
    include: incluir,
    orderBy: { nombre: 'asc' },
  });
}

export async function obtenerCliente(id) {
  const c = await prisma.cliente.findUnique({ where: { id: Number(id) }, include: { ...incluir, usuarioPortal: { select: { id: true, usuario: true, activo: true } } } });
  if (!c) throw noEncontrado('Cliente');
  return c;
}

export async function crearCliente(body) {
  const d = vacioANull(clienteEsq.parse(body));
  d.gestorId = await validarGestor(d.gestorId);
  return prisma.cliente.create({ data: d, include: incluir });
}

export async function modificarCliente(id, body) {
  const d = vacioANull(clienteEsq.parse(body));
  d.gestorId = await validarGestor(d.gestorId);
  await obtenerCliente(id);
  return prisma.cliente.update({ where: { id: Number(id) }, data: { ...d, ...(typeof body.activo === 'boolean' ? { activo: body.activo } : {}) }, include: incluir });
}

/** RF17 */
export async function asignarGestor(id, { gestorId }) {
  const g = await validarGestor(gestorId);
  await obtenerCliente(id);
  return prisma.cliente.update({ where: { id: Number(id) }, data: { gestorId: g }, include: incluir });
}

/** RF15: baja lógica, conservando pedidos, facturas y pagos. */
export async function darBajaCliente(id) {
  const c = await obtenerCliente(id);
  const abiertos = await prisma.pedido.count({ where: { clienteId: c.id, estado: { notIn: ['ENTREGADO', 'CANCELADO'] } } });
  if (abiertos) throw new ErrorNegocio(`El cliente tiene ${abiertos} pedido(s) en curso; finalícelos o cancélelos antes de la baja`);
  await prisma.$transaction([
    prisma.cliente.update({ where: { id: c.id }, data: { activo: false } }),
    prisma.usuario.updateMany({ where: { clienteId: c.id }, data: { activo: false } }),
  ]);
  return { ok: true };
}

/** RF16 */
export async function historialCliente(id) {
  const c = await obtenerCliente(id);
  const [pedidos, facturas, pagos, cotizaciones] = await Promise.all([
    prisma.pedido.findMany({ where: { clienteId: c.id }, orderBy: { fecha: 'desc' }, select: { id: true, numero: true, fecha: true, estado: true, moneda: true, total: true } }),
    prisma.factura.findMany({ where: { clienteId: c.id }, orderBy: { fecha: 'desc' }, select: { id: true, numero: true, fecha: true, estado: true, estadoCobro: true, moneda: true, total: true } }),
    prisma.pago.findMany({ where: { factura: { clienteId: c.id } }, orderBy: { fecha: 'desc' }, select: { id: true, fecha: true, importe: true, moneda: true, estado: true, factura: { select: { numero: true } }, metodoPago: { select: { nombre: true } } } }),
    prisma.cotizacion.findMany({ where: { clienteId: c.id }, orderBy: { fecha: 'desc' }, select: { id: true, numero: true, fecha: true, estado: true, moneda: true, total: true } }),
  ]);
  return { cliente: c, pedidos, facturas, pagos, cotizaciones };
}
