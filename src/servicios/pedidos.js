import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado, prohibido } from '@/lib/errores';
import { tienePermiso } from '@/lib/permisos';
import { calcularLinea, calcularTotales, transicionValida, repartirReserva } from '@/lib/calculos';
import { aplicarMovimiento } from '@/servicios/inventario';
import { siguienteNumero, textoOpc, idEsq, enteroPos, pct, monedaEsq, rangoFechas, num } from '@/servicios/comun';

export const ESTADOS = ['PENDIENTE', 'CONFIRMADO', 'EN_PREPARACION', 'DESPACHADO', 'ENTREGADO', 'CANCELADO'];
export const TIPOS_INCIDENCIA = ['ENTREGA_INCOMPLETA', 'PRODUCTO_DANADO', 'DEVOLUCION', 'RETRASO', 'OTRO'];
const RESULTADOS = ['COMPLETA', 'INCOMPLETA', 'CON_INCIDENCIAS'];

const detalleEsq = z.object({ productoId: idEsq, cantidad: enteroPos, descuentoPct: pct.optional().default(0), precioUnitario: z.coerce.number().min(0).optional() });

export const pedidoEsq = z.object({
  clienteId: idEsq,
  gestorId: z.coerce.number().int().positive().optional().nullable().or(z.literal('')),
  moneda: monedaEsq.default('CUP'),
  detalles: z.array(detalleEsq).min(1, 'El pedido debe incluir al menos un producto'),
  descuentoPct: pct.optional().default(0),
  condiciones: textoOpc,
  observaciones: textoOpc,
  direccionEntrega: textoOpc,
  fechaPrevistaEntrega: textoOpc,
  responsableEntrega: textoOpc,
});

const nulo = (v) => (v === '' || v === undefined ? null : v);

// ---------- Utilidades internas ----------
/** Une líneas repetidas del mismo producto y obtiene precios vigentes (RF58, RF61). */
export async function armarLineas(tx, detalles, moneda, { puedeDescontar, preciosPrevios = {}, usarPreciosEnviados = false }) {
  const mapa = new Map();
  for (const d of detalles) {
    const previo = mapa.get(d.productoId);
    if (previo) previo.cantidad += d.cantidad;
    else mapa.set(d.productoId, { ...d });
  }
  const ids = [...mapa.keys()];
  const productos = await tx.producto.findMany({ where: { id: { in: ids } } });
  const porId = new Map(productos.map((p) => [p.id, p]));
  const lineas = [];
  for (const d of mapa.values()) {
    const p = porId.get(d.productoId);
    if (!p || !p.activo) throw new ErrorNegocio('Alguno de los productos no existe o fue dado de baja');
    const yaEnDoc = preciosPrevios[d.productoId] !== undefined;
    if (!p.disponible && !yaEnDoc) throw new ErrorNegocio(`El producto "${p.nombre}" no está disponible para la venta`);
    const precioActual = num(moneda === 'USD' ? p.precioUSD : p.precioCUP);
    const precioUnitario = yaEnDoc ? preciosPrevios[d.productoId] : usarPreciosEnviados && d.precioUnitario !== undefined ? d.precioUnitario : precioActual;
    if (!(precioUnitario > 0)) throw new ErrorNegocio(`El producto "${p.nombre}" no tiene precio en ${moneda}`);
    if (d.descuentoPct > 0 && !puedeDescontar) throw prohibido('No está autorizado para aplicar descuentos');
    const linea = { productoId: d.productoId, cantidad: d.cantidad, precioUnitario, descuentoPct: d.descuentoPct || 0 };
    lineas.push({ ...linea, subtotal: calcularLinea(linea), nombre: p.nombre });
  }
  return lineas;
}

async function disponibilidadPorProducto(tx, productoIds) {
  const ex = await tx.existencia.findMany({ where: { productoId: { in: productoIds }, almacen: { activo: true } } });
  const mapa = {};
  for (const e of ex) mapa[e.productoId] = (mapa[e.productoId] || 0) + (e.cantidad - e.reservada);
  return mapa;
}

/** RF63: valida disponibilidad. `ya` descuenta lo ya reservado por el mismo pedido. */
async function verificarDisponibilidad(tx, lineas) {
  const disp = await disponibilidadPorProducto(tx, lineas.map((l) => l.productoId));
  for (const l of lineas) {
    const d = disp[l.productoId] || 0;
    if (l.cantidad > d) throw new ErrorNegocio(`Existencias insuficientes de "${l.nombre}": solicitado ${l.cantidad}, disponible ${Math.max(d, 0)}`);
  }
}

const quitarNombre = ({ nombre, ...r }) => r;

async function guardarHistorial(tx, pedidoId, anterior, nuevo, usuarioId, observacion) {
  await tx.pedidoHistorial.create({ data: { pedidoId, estadoAnterior: anterior, estadoNuevo: nuevo, usuarioId, observacion: observacion || null } });
}

function facturacionDe(p) {
  if (['PENDIENTE', 'CANCELADO'].includes(p.estado)) return 'NO_APLICA';
  if (p.facturas?.some((f) => f.estado === 'EMITIDA')) return 'FACTURADO';
  if (p.facturas?.some((f) => f.estado === 'ANULADA')) return 'ANULADO';
  return 'PENDIENTE';
}

// ---------- Registro (RF54, RF58, RF61, RF62, RF63) ----------
export async function crearPedidoTx(tx, datos, usuario, { origenPortal = false, preciosFijos = false } = {}) {
  const cliente = await tx.cliente.findUnique({ where: { id: datos.clienteId } });
  if (!cliente || !cliente.activo) throw new ErrorNegocio('El cliente no existe o está dado de baja');
  const puedeDescontar = !origenPortal && tienePermiso(usuario, 'descuentos.aplicar');
  if (datos.descuentoPct > 0 && !puedeDescontar) throw prohibido('No está autorizado para aplicar descuentos');
  const lineas = await armarLineas(tx, datos.detalles, datos.moneda, { puedeDescontar, usarPreciosEnviados: preciosFijos });
  await verificarDisponibilidad(tx, lineas);
  const totales = calcularTotales(lineas, datos.descuentoPct);
  const numero = await siguienteNumero(tx, 'PED');
  const gestorId = origenPortal ? cliente.gestorId : Number(nulo(datos.gestorId)) || usuario.id;
  const pedido = await tx.pedido.create({
    data: {
      numero, clienteId: cliente.id, gestorId, moneda: datos.moneda, descuentoPct: datos.descuentoPct || 0, ...totales,
      condiciones: nulo(datos.condiciones), observaciones: nulo(datos.observaciones), origenPortal,
      direccionEntrega: nulo(datos.direccionEntrega) ?? cliente.direccion,
      fechaPrevistaEntrega: datos.fechaPrevistaEntrega ? new Date(datos.fechaPrevistaEntrega) : null,
      responsableEntrega: nulo(datos.responsableEntrega),
      detalles: { create: lineas.map(quitarNombre) },
    },
  });
  await guardarHistorial(tx, pedido.id, null, 'PENDIENTE', usuario.id, origenPortal ? 'Pedido registrado desde el portal' : 'Pedido registrado');
  return pedido;
}

export async function crearPedido(body, usuario) {
  const datos = pedidoEsq.parse(body);
  return prisma.$transaction((tx) => crearPedidoTx(tx, datos, usuario));
}

/** Pedido creado por el propio cliente desde el portal. */
export async function crearPedidoPortal(body, usuario) {
  if (!usuario.clienteId) throw new ErrorNegocio('Su usuario no está asociado a un cliente');
  const datos = pedidoEsq.parse({ ...body, clienteId: usuario.clienteId, descuentoPct: 0, detalles: (body.detalles || []).map((d) => ({ productoId: d.productoId, cantidad: d.cantidad })) });
  return prisma.$transaction((tx) => crearPedidoTx(tx, datos, usuario, { origenPortal: true }));
}

// ---------- Consulta (RF55, RF66, RF67, RF87) ----------
export async function listarPedidos({ q, estado, clienteId, gestorId, desde, hasta, facturacion, limite = 200 } = {}) {
  const lista = await prisma.pedido.findMany({
    where: {
      ...(q ? { OR: [{ numero: { contains: q, mode: 'insensitive' } }, { cliente: { nombre: { contains: q, mode: 'insensitive' } } }] } : {}),
      ...(estado ? { estado } : {}),
      ...(clienteId ? { clienteId: Number(clienteId) } : {}),
      ...(gestorId ? { gestorId: Number(gestorId) } : {}),
      ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}),
    },
    include: { cliente: { select: { id: true, nombre: true } }, gestor: { select: { id: true, nombre: true } }, facturas: { select: { estado: true } }, _count: { select: { detalles: true } } },
    orderBy: { fecha: 'desc' },
    take: Math.min(Number(limite) || 200, 1000),
  });
  const conFact = lista.map((p) => ({ ...p, facturacion: facturacionDe(p) }));
  return facturacion ? conFact.filter((p) => p.facturacion === facturacion) : conFact;
}

export async function obtenerPedido(id, { clienteId } = {}) {
  const p = await prisma.pedido.findUnique({
    where: { id: Number(id) },
    include: {
      cliente: true, gestor: { select: { id: true, nombre: true } },
      detalles: { include: { producto: { select: { codigo: true, nombre: true, unidad: true } } }, orderBy: { id: 'asc' } },
      historial: { orderBy: { fecha: 'asc' } },
      incidencias: { orderBy: { fecha: 'desc' } },
      reservas: { include: { almacen: { select: { nombre: true } } } },
      facturas: { select: { id: true, numero: true, estado: true, estadoCobro: true, total: true, moneda: true } },
    },
  });
  if (!p || (clienteId && p.clienteId !== clienteId)) throw noEncontrado('Pedido');
  const ids = [...new Set([...p.historial.map((h) => h.usuarioId), ...p.incidencias.map((i) => i.usuarioId)].filter(Boolean))];
  const usuarios = ids.length ? await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } }) : [];
  const nombres = Object.fromEntries(usuarios.map((u) => [u.id, u.nombre]));
  return {
    ...p,
    facturacion: facturacionDe(p),
    historial: p.historial.map((h) => ({ ...h, usuario: nombres[h.usuarioId] || null })),
    incidencias: p.incidencias.map((i) => ({ ...i, usuario: nombres[i.usuarioId] || null })),
  };
}

// ---------- Modificación (RF56, RF59, RF60) ----------
async function pedidoEditable(tx, id) {
  const p = await tx.pedido.findUnique({ where: { id: Number(id) }, include: { detalles: true } });
  if (!p) throw noEncontrado('Pedido');
  if (p.estado !== 'PENDIENTE') throw new ErrorNegocio('Solo pueden modificarse los productos de pedidos pendientes; este pedido ya está en procesamiento');
  return p;
}

async function recalcular(tx, pedido) {
  const dets = await tx.pedidoDetalle.findMany({ where: { pedidoId: pedido.id } });
  if (dets.length === 0) throw new ErrorNegocio('El pedido debe conservar al menos un producto');
  const totales = calcularTotales(dets.map((d) => ({ cantidad: d.cantidad, precioUnitario: num(d.precioUnitario), descuentoPct: num(d.descuentoPct) })), num(pedido.descuentoPct));
  return tx.pedido.update({ where: { id: pedido.id }, data: totales });
}

export async function modificarPedido(id, body, usuario) {
  const d = z.object({
    gestorId: z.coerce.number().int().positive().optional().nullable().or(z.literal('')),
    detalles: z.array(detalleEsq).min(1).optional(),
    descuentoPct: pct.optional(),
    condiciones: textoOpc, observaciones: textoOpc, direccionEntrega: textoOpc, fechaPrevistaEntrega: textoOpc, responsableEntrega: textoOpc,
  }).parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await tx.pedido.findUnique({ where: { id: Number(id) }, include: { detalles: true } });
    if (!p) throw noEncontrado('Pedido');
    if (p.estado !== 'PENDIENTE') {
      // Tras la confirmación solo pueden cambiarse datos informativos.
      if (['CANCELADO', 'ENTREGADO'].includes(p.estado)) throw new ErrorNegocio('El pedido ya está cerrado y no puede modificarse');
      if (d.detalles || d.descuentoPct !== undefined) throw new ErrorNegocio('Los productos de un pedido confirmado no pueden modificarse; cancélelo y registre uno nuevo');
    }
    const puedeDescontar = tienePermiso(usuario, 'descuentos.aplicar');
    if (d.descuentoPct !== undefined && d.descuentoPct !== num(p.descuentoPct) && !puedeDescontar) throw prohibido('No está autorizado para aplicar descuentos');
    const data = {
      ...(d.condiciones !== undefined ? { condiciones: nulo(d.condiciones) } : {}),
      ...(d.observaciones !== undefined ? { observaciones: nulo(d.observaciones) } : {}),
      ...(d.direccionEntrega !== undefined ? { direccionEntrega: nulo(d.direccionEntrega) } : {}),
      ...(d.responsableEntrega !== undefined ? { responsableEntrega: nulo(d.responsableEntrega) } : {}),
      ...(d.fechaPrevistaEntrega !== undefined ? { fechaPrevistaEntrega: d.fechaPrevistaEntrega ? new Date(d.fechaPrevistaEntrega) : null } : {}),
      ...(d.gestorId !== undefined && d.gestorId !== '' ? { gestorId: Number(d.gestorId) } : {}),
      ...(d.descuentoPct !== undefined ? { descuentoPct: d.descuentoPct } : {}),
    };
    let actualizado = await tx.pedido.update({ where: { id: p.id }, data });
    if (d.detalles && p.estado === 'PENDIENTE') {
      const previos = Object.fromEntries(p.detalles.map((x) => [x.productoId, num(x.precioUnitario)]));
      const lineas = await armarLineas(tx, d.detalles, p.moneda, { puedeDescontar, preciosPrevios: previos });
      await verificarDisponibilidad(tx, lineas);
      await tx.pedidoDetalle.deleteMany({ where: { pedidoId: p.id } });
      await tx.pedidoDetalle.createMany({ data: lineas.map((l) => ({ ...quitarNombre(l), pedidoId: p.id })) });
    }
    if (p.estado === 'PENDIENTE') actualizado = await recalcular(tx, actualizado);
    return actualizado;
  });
}

/** RF58 */
export async function agregarProducto(id, body, usuario) {
  const d = detalleEsq.parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await pedidoEditable(tx, id);
    const actuales = p.detalles.map((x) => ({ productoId: x.productoId, cantidad: x.cantidad, descuentoPct: num(x.descuentoPct) }));
    const mismo = actuales.find((x) => x.productoId === d.productoId);
    const nuevos = mismo ? actuales.map((x) => (x === mismo ? { ...x, cantidad: x.cantidad + d.cantidad } : x)) : [...actuales, d];
    const previos = Object.fromEntries(p.detalles.map((x) => [x.productoId, num(x.precioUnitario)]));
    const lineas = await armarLineas(tx, nuevos, p.moneda, { puedeDescontar: tienePermiso(usuario, 'descuentos.aplicar') || nuevos.every((x) => !x.descuentoPct), preciosPrevios: previos });
    await verificarDisponibilidad(tx, lineas);
    await tx.pedidoDetalle.deleteMany({ where: { pedidoId: p.id } });
    await tx.pedidoDetalle.createMany({ data: lineas.map((l) => ({ ...quitarNombre(l), pedidoId: p.id })) });
    return recalcular(tx, p);
  });
}

/** RF59 */
export async function modificarDetalle(id, detalleId, body, usuario) {
  const d = z.object({ cantidad: enteroPos, descuentoPct: pct.optional() }).parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await pedidoEditable(tx, id);
    const det = p.detalles.find((x) => x.id === Number(detalleId));
    if (!det) throw noEncontrado('Detalle del pedido');
    if (d.descuentoPct !== undefined && d.descuentoPct !== num(det.descuentoPct) && !tienePermiso(usuario, 'descuentos.aplicar')) throw prohibido('No está autorizado para aplicar descuentos');
    const prod = await tx.producto.findUnique({ where: { id: det.productoId } });
    await verificarDisponibilidad(tx, [{ productoId: det.productoId, cantidad: d.cantidad, nombre: prod.nombre }]);
    const descuentoPct = d.descuentoPct ?? num(det.descuentoPct);
    const subtotal = calcularLinea({ cantidad: d.cantidad, precioUnitario: num(det.precioUnitario), descuentoPct });
    await tx.pedidoDetalle.update({ where: { id: det.id }, data: { cantidad: d.cantidad, descuentoPct, subtotal } });
    return recalcular(tx, p);
  });
}

/** RF60 */
export async function eliminarDetalle(id, detalleId) {
  return prisma.$transaction(async (tx) => {
    const p = await pedidoEditable(tx, id);
    if (!p.detalles.some((x) => x.id === Number(detalleId))) throw noEncontrado('Detalle del pedido');
    if (p.detalles.length === 1) throw new ErrorNegocio('El pedido debe conservar al menos un producto; cancélelo si ya no procede');
    await tx.pedidoDetalle.delete({ where: { id: Number(detalleId) } });
    return recalcular(tx, p);
  });
}

// ---------- Estados (RF57, RF63-RF65, RF69, RF70, RF73) ----------
async function reservar(tx, p) {
  for (const det of p.detalles) {
    const exs = await tx.existencia.findMany({ where: { productoId: det.productoId, almacen: { activo: true } } });
    const { reparto, faltante } = repartirReserva(exs.map((e) => ({ almacenId: e.almacenId, disponible: e.cantidad - e.reservada })), det.cantidad);
    if (faltante > 0) throw new ErrorNegocio(`Existencias insuficientes de "${det.producto.nombre}": faltan ${faltante} unidad(es) para confirmar`);
    for (const r of reparto) {
      await tx.existencia.update({ where: { productoId_almacenId: { productoId: det.productoId, almacenId: r.almacenId } }, data: { reservada: { increment: r.cantidad } } });
      await tx.reservaPedido.create({ data: { pedidoId: p.id, productoId: det.productoId, almacenId: r.almacenId, cantidad: r.cantidad } });
    }
  }
}

async function liberarReservas(tx, pedidoId) {
  const reservas = await tx.reservaPedido.findMany({ where: { pedidoId } });
  for (const r of reservas) {
    await tx.existencia.update({ where: { productoId_almacenId: { productoId: r.productoId, almacenId: r.almacenId } }, data: { reservada: { decrement: r.cantidad } } });
  }
  await tx.reservaPedido.deleteMany({ where: { pedidoId } });
}

async function despachar(tx, p, usuario) {
  if (!p.finPreparacion) throw new ErrorNegocio('Debe finalizar la preparación del pedido antes de despacharlo');
  const reservas = await tx.reservaPedido.findMany({ where: { pedidoId: p.id } });
  for (const r of reservas) {
    await tx.existencia.update({ where: { productoId_almacenId: { productoId: r.productoId, almacenId: r.almacenId } }, data: { reservada: { decrement: r.cantidad } } });
    await aplicarMovimiento(tx, { productoId: r.productoId, almacenId: r.almacenId, tipo: 'SALIDA', cantidad: r.cantidad, delta: -r.cantidad, motivo: 'Venta - despacho de pedido', referencia: p.numero, usuarioId: usuario.id });
  }
  await tx.reservaPedido.deleteMany({ where: { pedidoId: p.id } });
}

const estadoEsq = z.object({
  estado: z.enum(ESTADOS),
  observacion: textoOpc,
  motivo: textoOpc,
  resultadoEntrega: z.enum(RESULTADOS).optional(),
  fechaEntrega: textoOpc,
});

const PERMISO_ESTADO = { CONFIRMADO: 'pedidos.gestionar', CANCELADO: 'pedidos.gestionar', EN_PREPARACION: 'pedidos.almacen', DESPACHADO: 'pedidos.almacen', ENTREGADO: 'pedidos.almacen' };

export async function cambiarEstado(id, body, usuario, { clienteId } = {}) {
  const d = estadoEsq.parse(body);
  return prisma.$transaction(async (tx) => {
    const p = await tx.pedido.findUnique({ where: { id: Number(id) }, include: { detalles: { include: { producto: { select: { nombre: true } } } }, facturas: true } });
    if (!p || (clienteId && p.clienteId !== clienteId)) throw noEncontrado('Pedido');
    if (!clienteId && !tienePermiso(usuario, PERMISO_ESTADO[d.estado])) throw prohibido(`No tiene permiso para pasar el pedido a ${d.estado}`);
    if (clienteId && !(p.estado === 'PENDIENTE' && d.estado === 'CANCELADO')) throw prohibido('Solo puede cancelar pedidos que aún estén pendientes');
    if (!transicionValida(p.estado, d.estado)) throw new ErrorNegocio(`No se puede cambiar un pedido de ${p.estado} a ${d.estado}`);

    const data = { estado: d.estado };
    const ahora = new Date();
    switch (d.estado) {
      case 'CONFIRMADO':
        await reservar(tx, p);
        if (!p.gestorId) data.gestorId = usuario.id;
        break;
      case 'EN_PREPARACION':
        data.inicioPreparacion = ahora;
        break;
      case 'DESPACHADO':
        await despachar(tx, p, usuario);
        data.fechaDespacho = ahora;
        break;
      case 'ENTREGADO':
        data.fechaEntrega = d.fechaEntrega ? new Date(d.fechaEntrega) : ahora;
        data.resultadoEntrega = d.resultadoEntrega || 'COMPLETA';
        break;
      case 'CANCELADO': {
        if (!d.motivo) throw new ErrorNegocio('Debe indicar el motivo de la cancelación'); // RF113
        if (p.facturas.some((f) => f.estado === 'EMITIDA')) throw new ErrorNegocio('El pedido tiene una factura emitida; anúlela antes de cancelar el pedido');
        await liberarReservas(tx, p.id);
        data.motivoCancelacion = d.motivo;
        break;
      }
    }
    const actualizado = await tx.pedido.update({ where: { id: p.id }, data });
    await guardarHistorial(tx, p.id, p.estado, d.estado, usuario.id, d.estado === 'CANCELADO' ? `Cancelado: ${d.motivo}` : d.observacion);
    return actualizado;
  });
}

/** RF69 */
export async function finalizarPreparacion(id, body, usuario) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.pedido.findUnique({ where: { id: Number(id) } });
    if (!p) throw noEncontrado('Pedido');
    if (p.estado !== 'EN_PREPARACION') throw new ErrorNegocio('El pedido debe estar en preparación');
    if (p.finPreparacion) throw new ErrorNegocio('La preparación ya fue finalizada');
    const r = await tx.pedido.update({ where: { id: p.id }, data: { finPreparacion: new Date() } });
    await guardarHistorial(tx, p.id, p.estado, p.estado, usuario.id, body?.observacion || 'Preparación finalizada');
    return r;
  });
}

/** RF68 */
export async function agregarObservacion(id, body, usuario) {
  const { texto } = z.object({ texto: z.string().trim().min(1, 'Escriba la observación') }).parse(body);
  const p = await prisma.pedido.findUnique({ where: { id: Number(id) } });
  if (!p) throw noEncontrado('Pedido');
  await guardarHistorial(prisma, p.id, p.estado, p.estado, usuario.id, `Observación: ${texto}`);
  return { ok: true };
}

// ---------- Entrega (RF71-RF74) ----------
export async function actualizarEntrega(id, body) {
  const d = z.object({ direccionEntrega: textoOpc, fechaPrevistaEntrega: textoOpc, responsableEntrega: textoOpc, observacionesEntrega: textoOpc }).parse(body);
  const p = await prisma.pedido.findUnique({ where: { id: Number(id) } });
  if (!p) throw noEncontrado('Pedido');
  if (['ENTREGADO', 'CANCELADO'].includes(p.estado)) throw new ErrorNegocio('La entrega ya fue completada o el pedido fue cancelado');
  return prisma.pedido.update({
    where: { id: p.id },
    data: { direccionEntrega: nulo(d.direccionEntrega), responsableEntrega: nulo(d.responsableEntrega), observacionesEntrega: nulo(d.observacionesEntrega), fechaPrevistaEntrega: d.fechaPrevistaEntrega ? new Date(d.fechaPrevistaEntrega) : null },
  });
}

export async function registrarIncidencia(id, body, usuario) {
  const d = z.object({ tipo: z.enum(TIPOS_INCIDENCIA, { error: 'Tipo de incidencia no válido' }), descripcion: z.string().trim().min(3, 'Describa la incidencia') }).parse(body);
  const p = await prisma.pedido.findUnique({ where: { id: Number(id) } });
  if (!p) throw noEncontrado('Pedido');
  if (!['DESPACHADO', 'ENTREGADO'].includes(p.estado)) throw new ErrorNegocio('Las incidencias de entrega se registran con el pedido despachado o entregado');
  return prisma.incidenciaEntrega.create({ data: { pedidoId: p.id, tipo: d.tipo, descripcion: d.descripcion, usuarioId: usuario.id } });
}
