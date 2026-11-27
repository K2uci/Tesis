import { prisma } from '@/lib/db';
import { ErrorNegocio } from '@/lib/errores';
import { redondear } from '@/lib/calculos';
import { rangoFechas, num } from '@/servicios/comun';
import { productosBajoInventario } from '@/servicios/inventario';
import { listarFacturas } from '@/servicios/facturacion';

const fmtFecha = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const sumarPorMoneda = (filas, campo) => {
  const t = { CUP: 0, USD: 0 };
  for (const f of filas) t[f.moneda] = redondear(t[f.moneda] + num(f[campo]));
  return Object.entries(t).filter(([, v]) => v !== 0).map(([m, v]) => ({ etiqueta: `Total ${m}`, valor: v }));
};

const ESTADO_PEDIDO = { PENDIENTE: 'Pendiente', CONFIRMADO: 'Confirmado', EN_PREPARACION: 'En preparación', DESPACHADO: 'Despachado', ENTREGADO: 'Entregado', CANCELADO: 'Cancelado' };

function subtitulo(q) {
  const p = [];
  if (q.desde || q.hasta) p.push(`Período: ${q.desde || '…'} a ${q.hasta || '…'}`);
  if (q.moneda) p.push(`Moneda: ${q.moneda}`);
  return p.join(' · ');
}

// RF102
async function ventas(q) {
  const where = {
    estado: 'EMITIDA',
    ...(q.clienteId ? { clienteId: Number(q.clienteId) } : {}),
    ...(q.gestorId ? { gestorId: Number(q.gestorId) } : {}),
    ...(q.moneda ? { moneda: q.moneda } : {}),
    ...(rangoFechas(q.desde, q.hasta) ? { fecha: rangoFechas(q.desde, q.hasta) } : {}),
  };
  if (q.productoId) {
    const p = await prisma.producto.findUnique({ where: { id: Number(q.productoId) } });
    where.detalles = { some: { codigo: p?.codigo ?? '' } };
  }
  const fs = await prisma.factura.findMany({ where, orderBy: { fecha: 'desc' } });
  return {
    titulo: 'Reporte de ventas', subtitulo: subtitulo(q),
    columnas: [
      { clave: 'fecha', titulo: 'Fecha' }, { clave: 'numero', titulo: 'Factura' }, { clave: 'cliente', titulo: 'Cliente' },
      { clave: 'gestor', titulo: 'Gestor' }, { clave: 'moneda', titulo: 'Moneda' }, { clave: 'descuento', titulo: 'Descuento', tipo: 'dinero' }, { clave: 'total', titulo: 'Total', tipo: 'dinero' },
    ],
    filas: fs.map((f) => ({ fecha: fmtFecha(f.fecha), numero: f.numero, cliente: f.clienteNombre, gestor: f.gestorNombre || '', moneda: f.moneda, descuento: num(f.descuento), total: num(f.total) })),
    totales: sumarPorMoneda(fs, 'total'),
  };
}

// RF103
async function pedidos(q) {
  const ps = await prisma.pedido.findMany({
    where: {
      ...(q.estado ? { estado: q.estado } : {}),
      ...(q.clienteId ? { clienteId: Number(q.clienteId) } : {}),
      ...(q.gestorId ? { gestorId: Number(q.gestorId) } : {}),
      ...(q.moneda ? { moneda: q.moneda } : {}),
      ...(rangoFechas(q.desde, q.hasta) ? { fecha: rangoFechas(q.desde, q.hasta) } : {}),
    },
    include: { cliente: { select: { nombre: true } }, gestor: { select: { nombre: true } } },
    orderBy: { fecha: 'desc' },
  });
  return {
    titulo: 'Reporte de pedidos', subtitulo: subtitulo(q),
    columnas: [
      { clave: 'fecha', titulo: 'Fecha' }, { clave: 'numero', titulo: 'Pedido' }, { clave: 'cliente', titulo: 'Cliente' },
      { clave: 'gestor', titulo: 'Gestor' }, { clave: 'estado', titulo: 'Estado' }, { clave: 'moneda', titulo: 'Moneda' }, { clave: 'total', titulo: 'Total', tipo: 'dinero' },
    ],
    filas: ps.map((p) => ({ fecha: fmtFecha(p.fecha), numero: p.numero, cliente: p.cliente.nombre, gestor: p.gestor?.nombre || '', estado: ESTADO_PEDIDO[p.estado], moneda: p.moneda, total: num(p.total) })),
    totales: sumarPorMoneda(ps.filter((p) => p.estado !== 'CANCELADO'), 'total'),
  };
}

// RF104
async function inventario(q) {
  const rango = rangoFechas(q.desde, q.hasta);
  const [exs, movs] = await Promise.all([
    prisma.existencia.findMany({
      where: q.almacenId ? { almacenId: Number(q.almacenId) } : {},
      include: { producto: { select: { codigo: true, nombre: true, existenciaMinima: true } }, almacen: { select: { nombre: true } } },
      orderBy: [{ producto: { nombre: 'asc' } }],
    }),
    prisma.movimientoInventario.findMany({ where: { ...(rango ? { fecha: rango } : {}), ...(q.almacenId ? { almacenId: Number(q.almacenId) } : {}) } }),
  ]);
  const mov = {};
  for (const m of movs) {
    const k = `${m.productoId}-${m.almacenId}`;
    mov[k] ||= { entradas: 0, salidas: 0 };
    if (m.tipo === 'ENTRADA' || (m.tipo === 'AJUSTE' && m.cantidad > 0)) mov[k].entradas += Math.abs(m.cantidad);
    else mov[k].salidas += Math.abs(m.cantidad);
  }
  return {
    titulo: 'Reporte de inventario', subtitulo: subtitulo(q),
    columnas: [
      { clave: 'codigo', titulo: 'Código' }, { clave: 'producto', titulo: 'Producto' }, { clave: 'almacen', titulo: 'Almacén' },
      { clave: 'existencia', titulo: 'Existencia', tipo: 'entero' }, { clave: 'reservada', titulo: 'Reservada', tipo: 'entero' }, { clave: 'minimo', titulo: 'Mínimo', tipo: 'entero' },
      { clave: 'entradas', titulo: 'Entradas', tipo: 'entero' }, { clave: 'salidas', titulo: 'Salidas', tipo: 'entero' }, { clave: 'alerta', titulo: 'Alerta' },
    ],
    filas: exs.map((e) => {
      const m = mov[`${e.productoId}-${e.almacenId}`] || { entradas: 0, salidas: 0 };
      return { codigo: e.producto.codigo, producto: e.producto.nombre, almacen: e.almacen.nombre, existencia: e.cantidad, reservada: e.reservada, minimo: e.producto.existenciaMinima, entradas: m.entradas, salidas: m.salidas, alerta: e.producto.existenciaMinima > 0 && e.cantidad < e.producto.existenciaMinima ? 'Bajo inventario' : '' };
    }),
    totales: [],
  };
}

// RF105
async function facturacion(q) {
  const fs = await listarFacturas({ estado: q.estado, estadoCobro: q.estadoCobro, clienteId: q.clienteId, moneda: q.moneda, desde: q.desde, hasta: q.hasta });
  return {
    titulo: 'Reporte de facturación', subtitulo: subtitulo(q),
    columnas: [
      { clave: 'fecha', titulo: 'Fecha' }, { clave: 'numero', titulo: 'Factura' }, { clave: 'cliente', titulo: 'Cliente' }, { clave: 'estado', titulo: 'Estado' }, { clave: 'cobro', titulo: 'Cobro' },
      { clave: 'moneda', titulo: 'Moneda' }, { clave: 'total', titulo: 'Total', tipo: 'dinero' }, { clave: 'pagado', titulo: 'Pagado', tipo: 'dinero' }, { clave: 'pendiente', titulo: 'Pendiente', tipo: 'dinero' },
    ],
    filas: fs.map((f) => ({ fecha: fmtFecha(f.fecha), numero: f.numero, cliente: f.clienteNombre, estado: f.estado === 'EMITIDA' ? 'Emitida' : 'Anulada', cobro: { PENDIENTE: 'Pendiente', PARCIAL: 'Parcial', PAGADA: 'Pagada' }[f.estadoCobro], moneda: f.moneda, total: num(f.total), pagado: f.pagado, pendiente: f.pendiente })),
    totales: [...sumarPorMoneda(fs.filter((f) => f.estado === 'EMITIDA'), 'total').map((t) => ({ ...t, etiqueta: `Facturado ${t.etiqueta.slice(6)}` })), ...sumarPorMoneda(fs, 'pendiente').map((t) => ({ ...t, etiqueta: `Pendiente de cobro ${t.etiqueta.slice(6)}` }))],
  };
}

// RF106
async function pagos(q) {
  const ps = await prisma.pago.findMany({
    where: {
      ...(q.clienteId ? { factura: { clienteId: Number(q.clienteId) } } : {}),
      ...(q.metodoPagoId ? { metodoPagoId: Number(q.metodoPagoId) } : {}),
      ...(q.moneda ? { moneda: q.moneda } : {}),
      ...(rangoFechas(q.desde, q.hasta) ? { fecha: rangoFechas(q.desde, q.hasta) } : {}),
    },
    include: { factura: { select: { numero: true, clienteNombre: true, moneda: true } }, metodoPago: { select: { nombre: true } } },
    orderBy: { fecha: 'desc' },
  });
  return {
    titulo: 'Reporte de pagos', subtitulo: subtitulo(q),
    columnas: [
      { clave: 'fecha', titulo: 'Fecha' }, { clave: 'factura', titulo: 'Factura' }, { clave: 'cliente', titulo: 'Cliente' }, { clave: 'metodo', titulo: 'Método' },
      { clave: 'moneda', titulo: 'Moneda' }, { clave: 'importe', titulo: 'Importe', tipo: 'dinero' }, { clave: 'estado', titulo: 'Estado' },
    ],
    filas: ps.map((p) => ({ fecha: fmtFecha(p.fecha), factura: p.factura.numero, cliente: p.factura.clienteNombre, metodo: p.metodoPago.nombre, moneda: p.moneda, importe: num(p.importe), estado: p.estado === 'REGISTRADO' ? 'Registrado' : 'Anulado' })),
    totales: sumarPorMoneda(ps.filter((p) => p.estado === 'REGISTRADO'), 'importe'),
  };
}

// RF107
async function ventasPorGestor(q) {
  const rango = rangoFechas(q.desde, q.hasta);
  const [fs, ps] = await Promise.all([
    prisma.factura.findMany({ where: { estado: 'EMITIDA', ...(rango ? { fecha: rango } : {}) } }),
    prisma.pedido.findMany({ where: { estado: { not: 'CANCELADO' }, ...(rango ? { fecha: rango } : {}) } }),
  ]);
  const nombres = Object.fromEntries((await prisma.usuario.findMany({ select: { id: true, nombre: true } })).map((u) => [u.id, u.nombre]));
  const g = {};
  const fila = (id) => (g[id ?? 0] ||= { gestor: nombres[id] || 'Sin asignar', pedidos: 0, entregados: 0, facturas: 0, CUP: 0, USD: 0 });
  for (const p of ps) { const r = fila(p.gestorId); r.pedidos += 1; if (p.estado === 'ENTREGADO') r.entregados += 1; }
  for (const f of fs) { const r = fila(f.gestorId); r.facturas += 1; r[f.moneda] = redondear(r[f.moneda] + num(f.total)); }
  return {
    titulo: 'Ventas por gestor', subtitulo: subtitulo(q),
    columnas: [
      { clave: 'gestor', titulo: 'Gestor de ventas' }, { clave: 'pedidos', titulo: 'Pedidos', tipo: 'entero' }, { clave: 'entregados', titulo: 'Entregados', tipo: 'entero' },
      { clave: 'facturas', titulo: 'Facturas', tipo: 'entero' }, { clave: 'CUP', titulo: 'Facturado CUP', tipo: 'dinero' }, { clave: 'USD', titulo: 'Facturado USD', tipo: 'dinero' },
    ],
    filas: Object.values(g).sort((a, b) => b.CUP + b.USD - (a.CUP + a.USD)),
    totales: [],
  };
}

// RF108
async function productosMasVendidos(q) {
  const rango = rangoFechas(q.desde, q.hasta);
  const dets = await prisma.facturaDetalle.findMany({ where: { factura: { estado: 'EMITIDA', ...(rango ? { fecha: rango } : {}) } }, include: { factura: { select: { moneda: true } } } });
  const g = {};
  for (const d of dets) {
    const r = (g[d.codigo] ||= { codigo: d.codigo, producto: d.descripcion, unidades: 0, CUP: 0, USD: 0 });
    r.unidades += d.cantidad;
    r[d.factura.moneda] = redondear(r[d.factura.moneda] + num(d.subtotal));
  }
  const filas = Object.values(g).sort((a, b) => b.unidades - a.unidades).slice(0, Number(q.limite) || 20);
  return {
    titulo: 'Productos más vendidos', subtitulo: subtitulo(q),
    columnas: [{ clave: 'codigo', titulo: 'Código' }, { clave: 'producto', titulo: 'Producto' }, { clave: 'unidades', titulo: 'Unidades vendidas', tipo: 'entero' }, { clave: 'CUP', titulo: 'Importe CUP', tipo: 'dinero' }, { clave: 'USD', titulo: 'Importe USD', tipo: 'dinero' }],
    filas, totales: [],
  };
}

export const REPORTES = { ventas, pedidos, inventario, facturacion, pagos, 'ventas-por-gestor': ventasPorGestor, 'productos-mas-vendidos': productosMasVendidos };

export async function generarReporte(tipo, query = {}) {
  const fn = REPORTES[tipo];
  if (!fn) throw new ErrorNegocio('Tipo de reporte no válido', 404);
  return fn(query);
}

// RF101: resumen comercial para el panel
export async function resumenComercial() {
  const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0);
  const [porEstado, facturasMes, porCobrar, clientes, productos, bajo, recientes, top] = await Promise.all([
    prisma.pedido.groupBy({ by: ['estado'], _count: { _all: true } }),
    prisma.factura.groupBy({ by: ['moneda'], where: { estado: 'EMITIDA', fecha: { gte: inicioMes } }, _sum: { total: true }, _count: { _all: true } }),
    listarFacturas({ estado: 'EMITIDA' }),
    prisma.cliente.count({ where: { activo: true } }),
    prisma.producto.count({ where: { activo: true } }),
    productosBajoInventario(),
    prisma.pedido.findMany({ orderBy: { fecha: 'desc' }, take: 6, include: { cliente: { select: { nombre: true } } } }),
    productosMasVendidos({ limite: 5 }),
  ]);
  const cobrar = { CUP: 0, USD: 0 };
  for (const f of porCobrar) if (f.estadoCobro !== 'PAGADA') cobrar[f.moneda] = redondear(cobrar[f.moneda] + f.pendiente);
  const ventasMes = { CUP: 0, USD: 0, facturas: 0 };
  for (const f of facturasMes) { ventasMes[f.moneda] = num(f._sum.total); ventasMes.facturas += f._count._all; }
  return {
    pedidosPorEstado: Object.fromEntries(porEstado.map((e) => [e.estado, e._count._all])),
    ventasMes, porCobrar: cobrar, clientesActivos: clientes, productosActivos: productos,
    bajoInventario: bajo.length, productosBajos: bajo.slice(0, 5),
    pedidosRecientes: recientes.map((p) => ({ id: p.id, numero: p.numero, cliente: p.cliente.nombre, estado: p.estado, total: p.total, moneda: p.moneda, fecha: p.fecha })),
    topProductos: top.filas,
  };
}

// ---------- Auditoría (RF110-RF112) ----------
export async function listarAuditoria({ usuarioId, entidad, entidades, entidadId, accion, desde, hasta, limite = 200 } = {}) {
  const lista = await prisma.auditoria.findMany({
    where: {
      ...(usuarioId ? { usuarioId: Number(usuarioId) } : {}),
      ...(entidad ? { entidad } : {}),
      ...(entidades ? { entidad: { in: String(entidades).split(',') } } : {}),
      ...(entidadId ? { entidadId: String(entidadId) } : {}),
      ...(accion ? { accion: { contains: accion, mode: 'insensitive' } } : {}),
      ...(rangoFechas(desde, hasta) ? { fecha: rangoFechas(desde, hasta) } : {}),
    },
    include: { usuario: { select: { nombre: true, usuario: true } } },
    orderBy: { fecha: 'desc' },
    take: Math.min(Number(limite) || 200, 1000),
  });
  return lista;
}
