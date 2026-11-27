import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado } from '@/lib/errores';
import { textoReq, textoOpc, vacioANull, aBool, dinero, idEsq } from '@/servicios/comun';

// ---------- Categorías (RF18-RF21) ----------
const categoriaEsq = z.object({ nombre: textoReq('El nombre es obligatorio'), descripcion: textoOpc });

export const listarCategorias = ({ activo } = {}) =>
  prisma.categoria.findMany({
    where: aBool(activo) !== undefined ? { activo: aBool(activo) } : {},
    orderBy: { nombre: 'asc' },
    include: { _count: { select: { productos: { where: { activo: true } } } } },
  });

export async function obtenerCategoria(id) {
  const c = await prisma.categoria.findUnique({
    where: { id: Number(id) },
    include: { productos: { where: { activo: true }, select: { id: true, codigo: true, nombre: true, precioCUP: true, precioUSD: true } } },
  });
  if (!c) throw noEncontrado('Categoría');
  return c;
}

export const crearCategoria = (body) => prisma.categoria.create({ data: vacioANull(categoriaEsq.parse(body)) });

export async function modificarCategoria(id, body) {
  await obtenerCategoria(id);
  return prisma.categoria.update({ where: { id: Number(id) }, data: { ...vacioANull(categoriaEsq.parse(body)), ...(typeof body.activo === 'boolean' ? { activo: body.activo } : {}) } });
}

export async function eliminarCategoria(id) {
  const c = await obtenerCategoria(id);
  if (c.productos.length) throw new ErrorNegocio('La categoría tiene productos activos asociados');
  await prisma.categoria.update({ where: { id: c.id }, data: { activo: false } });
  return { ok: true };
}

// ---------- Productos (RF22-RF28) ----------
const productoEsq = z.object({
  codigo: textoReq('El código es obligatorio'),
  nombre: textoReq('El nombre es obligatorio'),
  descripcion: textoOpc,
  categoriaId: idEsq,
  unidad: z.string().trim().min(1).default('unidad'),
  precioCUP: dinero,
  precioUSD: dinero,
  imagen: z.string().trim().url('La imagen debe ser una URL válida').optional().nullable().or(z.literal('')),
  existenciaMinima: z.coerce.number().int().min(0).default(0),
  requiereLote: z.boolean().optional().default(false),
  disponible: z.boolean().optional().default(true),
});

function conStock(p) {
  const total = p.existencias?.reduce((s, e) => s + e.cantidad, 0) ?? 0;
  const reservada = p.existencias?.reduce((s, e) => s + e.reservada, 0) ?? 0;
  const { existencias, ...resto } = p;
  return { ...resto, stockTotal: total, stockReservado: reservada, stockDisponible: total - reservada };
}

export async function listarProductos({ q, categoriaId, disponible, activo = 'true' } = {}) {
  const lista = await prisma.producto.findMany({
    where: {
      ...(q ? { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { codigo: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(categoriaId ? { categoriaId: Number(categoriaId) } : {}),
      ...(aBool(disponible) !== undefined ? { disponible: aBool(disponible) } : {}),
      ...(aBool(activo) !== undefined ? { activo: aBool(activo) } : {}),
    },
    include: { categoria: { select: { id: true, nombre: true } }, existencias: { select: { cantidad: true, reservada: true } } },
    orderBy: [{ categoria: { nombre: 'asc' } }, { nombre: 'asc' }],
  });
  return lista.map(conStock);
}

export async function obtenerProducto(id) {
  const p = await prisma.producto.findUnique({
    where: { id: Number(id) },
    include: { categoria: { select: { id: true, nombre: true } }, existencias: { include: { almacen: { select: { id: true, nombre: true } } } }, proveedores: { include: { proveedor: { select: { id: true, nombre: true } } } } },
  });
  if (!p) throw noEncontrado('Producto');
  const base = conStock(p);
  return { ...base, existencias: p.existencias };
}

async function validarCategoria(categoriaId) {
  const c = await prisma.categoria.findUnique({ where: { id: categoriaId } });
  if (!c || !c.activo) throw new ErrorNegocio('La categoría indicada no existe o está inactiva');
}

export async function crearProducto(body) {
  const d = vacioANull(productoEsq.parse(body));
  await validarCategoria(d.categoriaId);
  return prisma.producto.create({ data: d });
}

export async function modificarProducto(id, body) {
  const d = vacioANull(productoEsq.parse(body));
  const previo = await obtenerProducto(id);
  await validarCategoria(d.categoriaId);
  return prisma.producto.update({ where: { id: previo.id }, data: d });
}

/** RF25: baja lógica; los pedidos y facturas anteriores conservan sus datos. */
export async function darBajaProducto(id) {
  const p = await obtenerProducto(id);
  const reservas = await prisma.reservaPedido.count({ where: { productoId: p.id, pedido: { estado: { in: ['CONFIRMADO', 'EN_PREPARACION'] } } } });
  if (reservas) throw new ErrorNegocio('El producto tiene mercancía reservada en pedidos en curso');
  await prisma.producto.update({ where: { id: p.id }, data: { activo: false, disponible: false } });
  return { ok: true };
}

/** RF26 */
export async function establecerDisponibilidad(id, { disponible }) {
  if (typeof disponible !== 'boolean') throw new ErrorNegocio('Indique si el producto está disponible');
  await obtenerProducto(id);
  return prisma.producto.update({ where: { id: Number(id) }, data: { disponible } });
}

/** RF28: precios por moneda. */
export async function establecerPrecios(id, body, ctx) {
  const { precioCUP, precioUSD } = z.object({ precioCUP: dinero, precioUSD: dinero }).parse(body);
  const p = await obtenerProducto(id);
  ctx.detalle = { antes: { precioCUP: p.precioCUP, precioUSD: p.precioUSD }, despues: { precioCUP, precioUSD } };
  return prisma.producto.update({ where: { id: p.id }, data: { precioCUP, precioUSD } });
}

/** RF27: precios vigentes para cotizar o pedir. */
export async function consultarPrecios(filtros) {
  const lista = await listarProductos({ ...filtros, activo: 'true', disponible: 'true' });
  return lista.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria.nombre, unidad: p.unidad, precioCUP: p.precioCUP, precioUSD: p.precioUSD, stockDisponible: p.stockDisponible }));
}

// ---------- Proveedores (RF29-RF33) ----------
const proveedorEsq = z.object({
  nombre: textoReq('El nombre es obligatorio'),
  identificacion: textoOpc,
  telefono: textoOpc,
  correo: z.string().trim().email('Correo inválido').optional().nullable().or(z.literal('')),
  direccion: textoOpc,
});

export const listarProveedores = ({ q, activo } = {}) =>
  prisma.proveedor.findMany({
    where: {
      ...(q ? { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { identificacion: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(aBool(activo) !== undefined ? { activo: aBool(activo) } : {}),
    },
    orderBy: { nombre: 'asc' },
    include: { _count: { select: { productos: true } } },
  });

export async function obtenerProveedor(id) {
  const p = await prisma.proveedor.findUnique({ where: { id: Number(id) }, include: { productos: { include: { producto: { select: { id: true, codigo: true, nombre: true } } } } } });
  if (!p) throw noEncontrado('Proveedor');
  return p;
}

export const crearProveedor = (body) => prisma.proveedor.create({ data: vacioANull(proveedorEsq.parse(body)) });

export async function modificarProveedor(id, body) {
  await obtenerProveedor(id);
  return prisma.proveedor.update({ where: { id: Number(id) }, data: { ...vacioANull(proveedorEsq.parse(body)), ...(typeof body.activo === 'boolean' ? { activo: body.activo } : {}) } });
}

export async function darBajaProveedor(id) {
  await obtenerProveedor(id);
  await prisma.proveedor.update({ where: { id: Number(id) }, data: { activo: false } });
  return { ok: true };
}

/** RF33 */
export async function asociarProductos(id, body) {
  const { productoIds } = z.object({ productoIds: z.array(idEsq) }).parse(body);
  await obtenerProveedor(id);
  const existentes = await prisma.producto.count({ where: { id: { in: productoIds } } });
  if (existentes !== new Set(productoIds).size) throw new ErrorNegocio('Alguno de los productos indicados no existe');
  await prisma.$transaction([
    prisma.proveedorProducto.deleteMany({ where: { proveedorId: Number(id) } }),
    prisma.proveedorProducto.createMany({ data: [...new Set(productoIds)].map((productoId) => ({ proveedorId: Number(id), productoId })) }),
  ]);
  return obtenerProveedor(id);
}

// ---------- Métodos de pago (RF88-RF91) ----------
const metodoEsq = z.object({ nombre: textoReq('El nombre es obligatorio') });

export const listarMetodosPago = ({ activo } = {}) =>
  prisma.metodoPago.findMany({ where: aBool(activo) !== undefined ? { activo: aBool(activo) } : {}, orderBy: { nombre: 'asc' } });

export const crearMetodoPago = (body) => prisma.metodoPago.create({ data: metodoEsq.parse(body) });

export async function modificarMetodoPago(id, body) {
  const d = metodoEsq.parse(body);
  return prisma.metodoPago.update({ where: { id: Number(id) }, data: { ...d, ...(typeof body.activo === 'boolean' ? { activo: body.activo } : {}) } });
}

export async function deshabilitarMetodoPago(id) {
  await prisma.metodoPago.update({ where: { id: Number(id) }, data: { activo: false } });
  return { ok: true };
}

// ---------- Tipo de cambio (RF83) ----------
export async function listarTiposCambio() {
  const historial = await prisma.tipoCambio.findMany({ orderBy: { vigenteDesde: 'desc' }, take: 100 });
  const vigente = historial.find((t) => t.vigenteDesde <= new Date()) || null;
  return { vigente, historial };
}

export async function registrarTipoCambio(body, usuario) {
  const d = z.object({ valor: z.coerce.number().positive('El tipo de cambio debe ser mayor que cero'), vigenteDesde: z.string().optional().nullable() }).parse(body);
  return prisma.tipoCambio.create({ data: { valor: d.valor, vigenteDesde: d.vigenteDesde ? new Date(d.vigenteDesde) : new Date(), usuarioId: usuario.id } });
}
