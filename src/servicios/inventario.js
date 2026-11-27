import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado } from '@/lib/errores';
import { consumirFEFO } from '@/lib/calculos';
import { textoReq, textoOpc, vacioANull, aBool, idEsq, enteroPos, siguienteNumero, rangoFechas } from '@/servicios/comun';

// ---------- Almacenes (RF35-RF38) ----------
const almacenEsq = z.object({ nombre: textoReq('El nombre es obligatorio'), direccion: textoOpc });

export const listarAlmacenes = ({ q, activo } = {}) =>
  prisma.almacen.findMany({
    where: {
      ...(q ? { nombre: { contains: q, mode: 'insensitive' } } : {}),
      ...(aBool(activo) !== undefined ? { activo: aBool(activo) } : {}),
    },
    orderBy: { nombre: 'asc' },
  });

export async function obtenerAlmacen(id) {
  const a = await prisma.almacen.findUnique({ where: { id: Number(id) } });
  if (!a) throw noEncontrado('Almacén');
  return a;
}

export const crearAlmacen = (body) => prisma.almacen.create({ data: vacioANull(almacenEsq.parse(body)) });

export async function modificarAlmacen(id, body) {
  await obtenerAlmacen(id);
  return prisma.almacen.update({ where: { id: Number(id) }, data: { ...vacioANull(almacenEsq.parse(body)), ...(typeof body.activo === 'boolean' ? { activo: body.activo } : {}) } });
}

/** RF38: sin existencias ni operaciones pendientes. */
export async function darBajaAlmacen(id) {
  const a = await obtenerAlmacen(id);
  const conStock = await prisma.existencia.count({ where: { almacenId: a.id, OR: [{ cantidad: { gt: 0 } }, { reservada: { gt: 0 } }] } });
  if (conStock) throw new ErrorNegocio('El almacén aún tiene existencias; trasládelas o ajústelas antes de la baja');
  await prisma.almacen.update({ where: { id: a.id }, data: { activo: false } });
  return { ok: true };
}

async function validarAlmacenProducto(tx, productoId, almacenId) {
  const [p, a] = await Promise.all([tx.producto.findUnique({ where: { id: productoId } }), tx.almacen.findUnique({ where: { id: almacenId } })]);
  if (!p || !p.activo) throw new ErrorNegocio('El producto no existe o está dado de baja');
  if (!a || !a.activo) throw new ErrorNegocio('El almacén no existe o está inactivo');
  return { p, a };
}

// ---------- Existencias (RF39-RF42) ----------
export async function listarExistencias({ productoId, almacenId, q } = {}) {
  return prisma.existencia.findMany({
    where: {
      ...(productoId ? { productoId: Number(productoId) } : {}),
      ...(almacenId ? { almacenId: Number(almacenId) } : {}),
      ...(q ? { producto: { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { codigo: { contains: q, mode: 'insensitive' } }] } } : {}),
    },
    include: { producto: { select: { id: true, codigo: true, nombre: true, existenciaMinima: true, unidad: true } }, almacen: { select: { id: true, nombre: true } } },
    orderBy: [{ producto: { nombre: 'asc' } }, { almacen: { nombre: 'asc' } }],
  });
}

/** Registra un movimiento y actualiza la existencia dentro de una transacción. */
export async function aplicarMovimiento(tx, { productoId, almacenId, tipo, cantidad, delta, motivo, referencia, usuarioId, lote, vencimiento }) {
  const ex = await tx.existencia.upsert({
    where: { productoId_almacenId: { productoId, almacenId } },
    create: { productoId, almacenId, cantidad: 0, reservada: 0 },
    update: {},
  });
  const nueva = ex.cantidad + delta;
  if (nueva < 0) throw new ErrorNegocio('La operación dejaría la existencia en negativo');
  if (nueva < ex.reservada) throw new ErrorNegocio(`No se puede dejar la existencia (${nueva}) por debajo de lo reservado (${ex.reservada})`);
  await tx.existencia.update({ where: { id: ex.id }, data: { cantidad: nueva } });

  if (tipo === 'ENTRADA' && lote) {
    await tx.lote.upsert({
      where: { productoId_almacenId_codigo: { productoId, almacenId, codigo: lote } },
      create: { productoId, almacenId, codigo: lote, vencimiento: vencimiento ? new Date(vencimiento) : null, cantidad },
      update: { cantidad: { increment: cantidad }, ...(vencimiento ? { vencimiento: new Date(vencimiento) } : {}) },
    });
  } else if (delta < 0) {
    const lotes = await tx.lote.findMany({ where: { productoId, almacenId, cantidad: { gt: 0 } } });
    for (const c of consumirFEFO(lotes, -delta)) await tx.lote.update({ where: { id: c.id }, data: { cantidad: { decrement: c.cantidad } } });
  }

  return tx.movimientoInventario.create({
    data: { productoId, almacenId, tipo, cantidad: tipo === 'AJUSTE' ? delta : cantidad, saldo: nueva, motivo, referencia, usuarioId },
  });
}

/** RF39: registra la existencia inicial de un producto en un almacén. */
export async function añadirExistencia(body, usuario) {
  const d = z.object({ productoId: idEsq, almacenId: idEsq, cantidad: z.coerce.number().int().min(0), lote: textoOpc, vencimiento: textoOpc }).parse(body);
  return prisma.$transaction(async (tx) => {
    await validarAlmacenProducto(tx, d.productoId, d.almacenId);
    const ya = await tx.existencia.findUnique({ where: { productoId_almacenId: { productoId: d.productoId, almacenId: d.almacenId } } });
    if (ya) throw new ErrorNegocio('Ya existe un registro de existencia para ese producto y almacén; utilice una entrada o un ajuste');
    if (d.cantidad === 0) return tx.existencia.create({ data: { productoId: d.productoId, almacenId: d.almacenId, cantidad: 0 } });
    await exigirLote(tx, d);
    await aplicarMovimiento(tx, { ...d, tipo: 'ENTRADA', delta: d.cantidad, motivo: 'Existencia inicial', usuarioId: usuario.id });
    return tx.existencia.findUnique({ where: { productoId_almacenId: { productoId: d.productoId, almacenId: d.almacenId } } });
  });
}

async function exigirLote(tx, { productoId, lote, vencimiento }) {
  const p = await tx.producto.findUnique({ where: { id: productoId } });
  if (p?.requiereLote && (!lote || !vencimiento)) throw new ErrorNegocio(`"${p.nombre}" requiere lote y fecha de vencimiento`);
}

/** RF41: ajuste autorizado con justificación obligatoria. */
export async function ajustarExistencia(body, usuario) {
  const d = z.object({ productoId: idEsq, almacenId: idEsq, nuevaCantidad: z.coerce.number().int().min(0), motivo: textoReq('Debe justificar el ajuste') }).parse(body);
  return prisma.$transaction(async (tx) => {
    await validarAlmacenProducto(tx, d.productoId, d.almacenId);
    const ex = await tx.existencia.findUnique({ where: { productoId_almacenId: { productoId: d.productoId, almacenId: d.almacenId } } });
    const actual = ex?.cantidad ?? 0;
    const delta = d.nuevaCantidad - actual;
    if (delta === 0) throw new ErrorNegocio('La nueva cantidad coincide con la existente');
    return aplicarMovimiento(tx, { productoId: d.productoId, almacenId: d.almacenId, tipo: 'AJUSTE', cantidad: Math.abs(delta), delta, motivo: d.motivo, usuarioId: usuario.id });
  });
}

/** RF42 */
export async function eliminarExistencia(id) {
  const ex = await prisma.existencia.findUnique({ where: { id: Number(id) } });
  if (!ex) throw noEncontrado('Existencia');
  if (ex.cantidad > 0 || ex.reservada > 0) throw new ErrorNegocio('Solo pueden eliminarse registros sin cantidad ni reservas; los movimientos históricos se conservan');
  await prisma.existencia.delete({ where: { id: ex.id } });
  return { ok: true };
}

// ---------- Entradas y salidas (RF43, RF44) ----------
export async function registrarEntrada(body, usuario) {
  const d = z.object({ productoId: idEsq, almacenId: idEsq, cantidad: enteroPos, motivo: textoOpc, lote: textoOpc, vencimiento: textoOpc }).parse(body);
  return prisma.$transaction(async (tx) => {
    await validarAlmacenProducto(tx, d.productoId, d.almacenId);
    await exigirLote(tx, d);
    return aplicarMovimiento(tx, { ...d, tipo: 'ENTRADA', delta: d.cantidad, motivo: d.motivo || 'Entrada de mercancía', usuarioId: usuario.id });
  });
}

export const MOTIVOS_SALIDA = ['VENTA', 'ENTREGA', 'PERDIDA', 'MERMA', 'OTRO'];

export async function registrarSalida(body, usuario) {
  const d = z.object({ productoId: idEsq, almacenId: idEsq, cantidad: enteroPos, motivo: z.enum(MOTIVOS_SALIDA, { error: 'Motivo de salida no válido' }), observacion: textoOpc }).parse(body);
  return prisma.$transaction(async (tx) => {
    await validarAlmacenProducto(tx, d.productoId, d.almacenId);
    const ex = await tx.existencia.findUnique({ where: { productoId_almacenId: { productoId: d.productoId, almacenId: d.almacenId } } });
    const libre = (ex?.cantidad ?? 0) - (ex?.reservada ?? 0);
    if (d.cantidad > libre) throw new ErrorNegocio(`Existencia libre insuficiente (disponible sin reservar: ${libre})`);
    return aplicarMovimiento(tx, { productoId: d.productoId, almacenId: d.almacenId, tipo: 'SALIDA', cantidad: d.cantidad, delta: -d.cantidad, motivo: d.observacion ? `${d.motivo}: ${d.observacion}` : d.motivo, usuarioId: usuario.id });
  });
}

/** RF45 */
export function listarMovimientos({ productoId, almacenId, tipo, desde, hasta, limite = 200 } = {}) {
  return prisma.movimientoInventario.findMany({
    where: {
      ...(productoId ? { productoId: Number(productoId) } : {}),
      ...(almacenId ? { almacenId: Number(almacenId) } : {}),
      ...(tipo ? { tipo } : {}),
      ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}),
    },
    include: { producto: { select: { codigo: true, nombre: true } }, almacen: { select: { nombre: true } } },
    orderBy: { fecha: 'desc' },
    take: Math.min(Number(limite) || 200, 1000),
  });
}

// ---------- Mínimos y bajo inventario (RF46, RF47) ----------
export async function establecerMinimo(productoId, { existenciaMinima }) {
  const m = z.coerce.number().int().min(0, 'El mínimo no puede ser negativo').parse(existenciaMinima);
  const p = await prisma.producto.findUnique({ where: { id: Number(productoId) } });
  if (!p) throw noEncontrado('Producto');
  return prisma.producto.update({ where: { id: p.id }, data: { existenciaMinima: m } });
}

export async function productosBajoInventario() {
  const productos = await prisma.producto.findMany({
    where: { activo: true },
    include: { existencias: { select: { cantidad: true, reservada: true } }, categoria: { select: { nombre: true } } },
  });
  return productos
    .map((p) => {
      const total = p.existencias.reduce((s, e) => s + e.cantidad, 0);
      const reservada = p.existencias.reduce((s, e) => s + e.reservada, 0);
      return { id: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria.nombre, existenciaMinima: p.existenciaMinima, stockTotal: total, stockReservado: reservada, faltante: p.existenciaMinima - total };
    })
    .filter((p) => p.existenciaMinima > 0 && p.stockTotal < p.existenciaMinima)
    .sort((a, b) => b.faltante - a.faltante);
}

// ---------- Lotes (RF48) ----------
export async function listarLotes({ productoId, almacenId, porVencerDias } = {}) {
  const limite = porVencerDias ? new Date(Date.now() + Number(porVencerDias) * 86400000) : null;
  const lotes = await prisma.lote.findMany({
    where: {
      cantidad: { gt: 0 },
      ...(productoId ? { productoId: Number(productoId) } : {}),
      ...(almacenId ? { almacenId: Number(almacenId) } : {}),
      ...(limite ? { vencimiento: { lte: limite } } : {}),
    },
    include: { producto: { select: { codigo: true, nombre: true } }, almacen: { select: { nombre: true } } },
    orderBy: [{ vencimiento: 'asc' }, { id: 'asc' }],
  });
  const ahora = Date.now();
  return lotes.map((l) => ({ ...l, vencido: !!l.vencimiento && l.vencimiento.getTime() < ahora, diasParaVencer: l.vencimiento ? Math.ceil((l.vencimiento.getTime() - ahora) / 86400000) : null }));
}

// ---------- Recepción de mercancías (RF34) ----------
export async function registrarRecepcion(body, usuario) {
  const d = z.object({
    proveedorId: idEsq,
    almacenId: idEsq,
    fecha: textoOpc,
    observaciones: textoOpc,
    detalles: z.array(z.object({ productoId: idEsq, cantidad: enteroPos, lote: textoOpc, vencimiento: textoOpc })).min(1, 'Agregue al menos un producto'),
  }).parse(body);
  return prisma.$transaction(async (tx) => {
    const prov = await tx.proveedor.findUnique({ where: { id: d.proveedorId } });
    if (!prov || !prov.activo) throw new ErrorNegocio('El proveedor no existe o está dado de baja');
    const numero = await siguienteNumero(tx, 'REC');
    const rec = await tx.recepcion.create({
      data: {
        numero, proveedorId: d.proveedorId, almacenId: d.almacenId, observaciones: d.observaciones || null, usuarioId: usuario.id,
        ...(d.fecha ? { fecha: new Date(d.fecha) } : {}),
        detalles: { create: d.detalles.map((x) => ({ productoId: x.productoId, cantidad: x.cantidad, lote: x.lote || null, vencimiento: x.vencimiento ? new Date(x.vencimiento) : null })) },
      },
      include: { detalles: true },
    });
    for (const x of d.detalles) {
      await validarAlmacenProducto(tx, x.productoId, d.almacenId);
      await exigirLote(tx, x);
      await aplicarMovimiento(tx, { productoId: x.productoId, almacenId: d.almacenId, tipo: 'ENTRADA', cantidad: x.cantidad, delta: x.cantidad, motivo: `Recepción de ${prov.nombre}`, referencia: numero, usuarioId: usuario.id, lote: x.lote || null, vencimiento: x.vencimiento || null });
    }
    return rec;
  });
}

export const listarRecepciones = ({ proveedorId, desde, hasta } = {}) =>
  prisma.recepcion.findMany({
    where: { ...(proveedorId ? { proveedorId: Number(proveedorId) } : {}), ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}) },
    include: { proveedor: { select: { nombre: true } }, almacen: { select: { nombre: true } }, _count: { select: { detalles: true } } },
    orderBy: { fecha: 'desc' },
    take: 200,
  });

export async function obtenerRecepcion(id) {
  const r = await prisma.recepcion.findUnique({ where: { id: Number(id) }, include: { proveedor: true, almacen: true, detalles: { include: { producto: { select: { codigo: true, nombre: true } } } } } });
  if (!r) throw noEncontrado('Recepción');
  return r;
}
