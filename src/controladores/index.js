// Controladores de la API: reciben la solicitud, comprueban permisos y delegan en los servicios.
import { ruta } from '@/lib/api';
import { PERMISOS } from '@/lib/permisos';
import { prisma } from '@/lib/db';
import { ErrorNegocio } from '@/lib/errores';
import { usuarioActual } from '@/lib/sesion';
import * as U from '@/servicios/usuarios';
import * as C from '@/servicios/clientes';
import * as K from '@/servicios/catalogo';
import * as I from '@/servicios/inventario';
import * as P from '@/servicios/pedidos';
import * as Q from '@/servicios/cotizaciones';
import * as F from '@/servicios/facturacion';
import * as R from '@/servicios/reportes';
import * as D from '@/servicios/documentos';
import { tasaVigente } from '@/servicios/comun';

const pdf = (buf, nombre) => new Response(buf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nombre}"` } });

// ---------- Sesión y usuario (RF1, RF2) ----------
ruta('POST', '/auth/login', null, ({ body, req }) => U.iniciarSesion(body, (req.headers.get('x-forwarded-for') || 'local').split(',')[0].trim()));
ruta('POST', '/auth/logout', null, async () => U.cerrar(await usuarioActual()));
ruta('GET', '/auth/yo', '*', ({ usuario }) => usuario);
ruta('POST', '/auth/cambiar-clave', '*', ({ usuario, body }) => U.cambiarClavePropia(usuario, body));
ruta('GET', '/gestores', '*', () => prisma.usuario.findMany({ where: { activo: true, rol: { NOT: { permisos: { has: 'portal.cliente' } } } }, select: { id: true, nombre: true }, orderBy: { nombre: 'asc' } }));

// ---------- Usuarios, roles y permisos (RF3-RF11) ----------
ruta('GET', '/usuarios', 'usuarios.ver', ({ query }) => U.listarUsuarios(query));
ruta('GET', '/usuarios/:id', 'usuarios.ver', ({ params }) => U.obtenerUsuario(params.id));
ruta('POST', '/usuarios', 'usuarios.gestionar', ({ body }) => U.crearUsuario(body));
ruta('PUT', '/usuarios/:id', 'usuarios.gestionar', ({ params, body, usuario }) => U.modificarUsuario(params.id, body, usuario));
ruta('DELETE', '/usuarios/:id', 'usuarios.gestionar', ({ params, usuario }) => U.desactivarUsuario(params.id, usuario));

ruta('GET', '/permisos', 'roles.ver', () => Object.entries(PERMISOS).map(([clave, descripcion]) => ({ clave, descripcion })));
ruta('GET', '/roles', 'roles.ver', () => U.listarRoles());
ruta('GET', '/roles/:id', 'roles.ver', ({ params }) => U.obtenerRol(params.id));
ruta('POST', '/roles', 'roles.gestionar', ({ body }) => U.crearRol(body));
ruta('PUT', '/roles/:id', 'roles.gestionar', ({ params, body }) => U.modificarRol(params.id, body));
ruta('PUT', '/roles/:id/permisos', 'roles.gestionar', ({ params, body }) => U.asignarPermisos(params.id, body));
ruta('DELETE', '/roles/:id', 'roles.gestionar', ({ params }) => U.eliminarRol(params.id));

// ---------- Clientes (RF12-RF17) ----------
ruta('GET', '/clientes', 'clientes.ver', ({ query }) => C.listarClientes(query));
ruta('GET', '/clientes/:id', 'clientes.ver', ({ params }) => C.obtenerCliente(params.id));
ruta('GET', '/clientes/:id/historial', 'clientes.ver', ({ params }) => C.historialCliente(params.id));
ruta('POST', '/clientes', 'clientes.gestionar', ({ body }) => C.crearCliente(body));
ruta('PUT', '/clientes/:id', 'clientes.gestionar', ({ params, body }) => C.modificarCliente(params.id, body));
ruta('PUT', '/clientes/:id/gestor', 'clientes.gestionar', ({ params, body }) => C.asignarGestor(params.id, body));
ruta('DELETE', '/clientes/:id', 'clientes.gestionar', ({ params }) => C.darBajaCliente(params.id));

// ---------- Catálogo (RF18-RF28) ----------
ruta('GET', '/categorias', 'catalogo.ver', ({ query }) => K.listarCategorias(query));
ruta('GET', '/categorias/:id', 'catalogo.ver', ({ params }) => K.obtenerCategoria(params.id));
ruta('POST', '/categorias', 'catalogo.gestionar', ({ body }) => K.crearCategoria(body));
ruta('PUT', '/categorias/:id', 'catalogo.gestionar', ({ params, body }) => K.modificarCategoria(params.id, body));
ruta('DELETE', '/categorias/:id', 'catalogo.gestionar', ({ params }) => K.eliminarCategoria(params.id));

ruta('GET', '/productos', 'catalogo.ver', ({ query }) => K.listarProductos(query));
ruta('GET', '/productos/precios', 'catalogo.ver', ({ query }) => K.consultarPrecios(query));
ruta('GET', '/productos/:id', 'catalogo.ver', ({ params }) => K.obtenerProducto(params.id));
ruta('POST', '/productos', 'catalogo.gestionar', ({ body }) => K.crearProducto(body));
ruta('PUT', '/productos/:id', 'catalogo.gestionar', ({ params, body }) => K.modificarProducto(params.id, body));
ruta('PUT', '/productos/:id/precios', 'catalogo.gestionar', (ctx) => K.establecerPrecios(ctx.params.id, ctx.body, ctx));
ruta('PATCH', '/productos/:id/disponibilidad', 'catalogo.gestionar', ({ params, body }) => K.establecerDisponibilidad(params.id, body));
ruta('DELETE', '/productos/:id', 'catalogo.gestionar', ({ params }) => K.darBajaProducto(params.id));

// ---------- Proveedores (RF29-RF33) ----------
ruta('GET', '/proveedores', 'proveedores.ver', ({ query }) => K.listarProveedores(query));
ruta('GET', '/proveedores/:id', 'proveedores.ver', ({ params }) => K.obtenerProveedor(params.id));
ruta('POST', '/proveedores', 'proveedores.gestionar', ({ body }) => K.crearProveedor(body));
ruta('PUT', '/proveedores/:id', 'proveedores.gestionar', ({ params, body }) => K.modificarProveedor(params.id, body));
ruta('PUT', '/proveedores/:id/productos', 'proveedores.gestionar', ({ params, body }) => K.asociarProductos(params.id, body));
ruta('DELETE', '/proveedores/:id', 'proveedores.gestionar', ({ params }) => K.darBajaProveedor(params.id));

// ---------- Almacenes, existencias, movimientos, lotes (RF34-RF48) ----------
ruta('GET', '/almacenes', 'inventario.ver', ({ query }) => I.listarAlmacenes(query));
ruta('GET', '/almacenes/:id', 'inventario.ver', ({ params }) => I.obtenerAlmacen(params.id));
ruta('POST', '/almacenes', 'inventario.gestionar', ({ body }) => I.crearAlmacen(body));
ruta('PUT', '/almacenes/:id', 'inventario.gestionar', ({ params, body }) => I.modificarAlmacen(params.id, body));
ruta('DELETE', '/almacenes/:id', 'inventario.gestionar', ({ params }) => I.darBajaAlmacen(params.id));

ruta('GET', '/inventario/existencias', 'inventario.ver', ({ query }) => I.listarExistencias(query));
ruta('POST', '/inventario/existencias', 'inventario.gestionar', ({ body, usuario }) => I.añadirExistencia(body, usuario));
ruta('DELETE', '/inventario/existencias/:id', 'inventario.gestionar', ({ params }) => I.eliminarExistencia(params.id));
ruta('POST', '/inventario/ajustes', 'inventario.gestionar', ({ body, usuario }) => I.ajustarExistencia(body, usuario));
ruta('POST', '/inventario/entradas', 'inventario.gestionar', ({ body, usuario }) => I.registrarEntrada(body, usuario));
ruta('POST', '/inventario/salidas', 'inventario.gestionar', ({ body, usuario }) => I.registrarSalida(body, usuario));
ruta('GET', '/inventario/movimientos', 'inventario.ver', ({ query }) => I.listarMovimientos(query));
ruta('PUT', '/inventario/minimos/:id', 'inventario.gestionar', ({ params, body }) => I.establecerMinimo(params.id, body));
ruta('GET', '/inventario/bajo', 'inventario.ver', () => I.productosBajoInventario());
ruta('GET', '/inventario/lotes', 'inventario.ver', ({ query }) => I.listarLotes(query));
ruta('GET', '/inventario/recepciones', 'inventario.ver', ({ query }) => I.listarRecepciones(query));
ruta('GET', '/inventario/recepciones/:id', 'inventario.ver', ({ params }) => I.obtenerRecepcion(params.id));
ruta('POST', '/inventario/recepciones', 'inventario.gestionar', ({ body, usuario }) => I.registrarRecepcion(body, usuario));

// ---------- Cotizaciones (RF49-RF53) ----------
ruta('GET', '/cotizaciones', 'cotizaciones.ver', ({ query }) => Q.listarCotizaciones(query));
ruta('GET', '/cotizaciones/:id', 'cotizaciones.ver', ({ params }) => Q.obtenerCotizacion(params.id));
ruta('POST', '/cotizaciones', 'cotizaciones.gestionar', ({ body, usuario }) => Q.crearCotizacion(body, usuario));
ruta('PUT', '/cotizaciones/:id', 'cotizaciones.gestionar', ({ params, body, usuario }) => Q.modificarCotizacion(params.id, body, usuario));
ruta('POST', '/cotizaciones/:id/estado', 'cotizaciones.gestionar', ({ params, body }) => Q.cambiarEstadoCotizacion(params.id, body));
ruta('POST', '/cotizaciones/:id/convertir', 'pedidos.gestionar', ({ params, usuario }) => Q.convertirEnPedido(params.id, usuario));
ruta('DELETE', '/cotizaciones/:id', 'cotizaciones.gestionar', ({ params }) => Q.eliminarCotizacion(params.id));

// ---------- Pedidos (RF54-RF74) ----------
ruta('GET', '/pedidos', 'pedidos.ver', ({ query }) => P.listarPedidos(query));
ruta('GET', '/pedidos/:id', 'pedidos.ver', ({ params }) => P.obtenerPedido(params.id));
ruta('POST', '/pedidos', 'pedidos.gestionar', ({ body, usuario }) => P.crearPedido(body, usuario));
ruta('PUT', '/pedidos/:id', 'pedidos.gestionar', ({ params, body, usuario }) => P.modificarPedido(params.id, body, usuario));
ruta('POST', '/pedidos/:id/detalles', 'pedidos.gestionar', ({ params, body, usuario }) => P.agregarProducto(params.id, body, usuario));
ruta('PUT', '/pedidos/:id/detalles/:detalleId', 'pedidos.gestionar', ({ params, body, usuario }) => P.modificarDetalle(params.id, params.detalleId, body, usuario));
ruta('DELETE', '/pedidos/:id/detalles/:detalleId', 'pedidos.gestionar', ({ params }) => P.eliminarDetalle(params.id, params.detalleId));
ruta('POST', '/pedidos/:id/estado', '*', ({ params, body, usuario }) => {
  if (!usuario.permisos.some((p) => p === 'pedidos.gestionar' || p === 'pedidos.almacen')) throw new ErrorNegocio('No tiene permiso para cambiar el estado de pedidos', 403);
  return P.cambiarEstado(params.id, body, usuario);
});
ruta('POST', '/pedidos/:id/preparacion/finalizar', 'pedidos.almacen', ({ params, body, usuario }) => P.finalizarPreparacion(params.id, body, usuario));
ruta('POST', '/pedidos/:id/observaciones', 'pedidos.ver', ({ params, body, usuario }) => P.agregarObservacion(params.id, body, usuario));
ruta('PUT', '/pedidos/:id/entrega', 'pedidos.almacen', ({ params, body }) => P.actualizarEntrega(params.id, body));
ruta('POST', '/pedidos/:id/incidencias', 'pedidos.almacen', ({ params, body, usuario }) => P.registrarIncidencia(params.id, body, usuario));

// ---------- Facturas (RF75-RF87) ----------
ruta('GET', '/facturas', 'facturas.ver', ({ query }) => F.listarFacturas(query));
ruta('GET', '/facturas/:id', 'facturas.ver', ({ params }) => F.obtenerFactura(params.id));
ruta('GET', '/facturas/:id/pdf', 'facturas.ver', async ({ params }) => { const f = await F.obtenerFactura(params.id); return pdf(await D.facturaPDF(f), `${f.numero}.pdf`); });
ruta('POST', '/facturas', 'facturas.gestionar', ({ body, usuario }) => F.generarFactura(body, usuario));
ruta('PUT', '/facturas/:id', 'facturas.gestionar', (ctx) => F.modificarFactura(ctx.params.id, ctx.body, ctx));
ruta('POST', '/facturas/:id/anular', 'facturas.gestionar', ({ params, body }) => F.anularFactura(params.id, body));

// ---------- Métodos de pago, tipo de cambio (RF83, RF88-RF91) ----------
ruta('GET', '/metodos-pago', 'config.ver', ({ query }) => K.listarMetodosPago(query));
ruta('POST', '/metodos-pago', 'config.gestionar', ({ body }) => K.crearMetodoPago(body));
ruta('PUT', '/metodos-pago/:id', 'config.gestionar', ({ params, body }) => K.modificarMetodoPago(params.id, body));
ruta('DELETE', '/metodos-pago/:id', 'config.gestionar', ({ params }) => K.deshabilitarMetodoPago(params.id));
ruta('GET', '/tipo-cambio', 'config.ver', () => K.listarTiposCambio());
ruta('POST', '/tipo-cambio', 'config.gestionar', ({ body, usuario }) => K.registrarTipoCambio(body, usuario));

// ---------- Pagos (RF92-RF100) ----------
ruta('GET', '/pagos', 'pagos.ver', ({ query }) => F.listarPagos(query));
ruta('GET', '/pagos/pendientes', 'pagos.ver', ({ query }) => F.cuentasPorCobrar(query));
ruta('POST', '/pagos', 'pagos.gestionar', ({ body, usuario }) => F.registrarPago(body, usuario));
ruta('PUT', '/pagos/:id', 'pagos.gestionar', (ctx) => F.modificarPago(ctx.params.id, ctx.body, ctx));
ruta('POST', '/pagos/:id/anular', 'pagos.gestionar', ({ params, body }) => F.anularPago(params.id, body));

// ---------- Reportes y panel (RF101-RF109) ----------
ruta('GET', '/resumen', 'panel.ver', () => R.resumenComercial());
ruta('GET', '/reportes/:tipo', 'reportes.ver', ({ params, query }) => R.generarReporte(params.tipo, query));
ruta('GET', '/reportes/:tipo/exportar', 'reportes.ver', async ({ params, query }) => {
  const rep = await R.generarReporte(params.tipo, query);
  const nombre = `${params.tipo}-${new Date().toISOString().slice(0, 10)}`;
  if (query.formato === 'pdf') return pdf(await D.reportePDF(rep), `${nombre}.pdf`);
  const buf = await D.reporteExcel(rep);
  return new Response(buf, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${nombre}.xlsx"` } });
});

// ---------- Auditoría (RF110-RF112) ----------
ruta('GET', '/auditoria', 'auditoria.ver', ({ query }) => R.listarAuditoria(query));

// ---------- Portal de clientes ----------
const idCliente = (u) => { if (!u.clienteId) throw new ErrorNegocio('Su usuario no está asociado a un cliente', 403); return u.clienteId; };

ruta('GET', '/portal/categorias', 'portal.cliente', () => K.listarCategorias({ activo: 'true' }));
ruta('GET', '/portal/catalogo', 'portal.cliente', async ({ query }) => {
  const lista = await K.listarProductos({ ...query, activo: 'true', disponible: 'true' });
  return lista.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, descripcion: p.descripcion, imagen: p.imagen, unidad: p.unidad, categoria: p.categoria, precioCUP: p.precioCUP, precioUSD: p.precioUSD, stockDisponible: Math.max(p.stockDisponible, 0) }));
});
ruta('GET', '/portal/pedidos', 'portal.cliente', ({ usuario, query }) => P.listarPedidos({ ...query, clienteId: idCliente(usuario) }));
ruta('GET', '/portal/pedidos/:id', 'portal.cliente', ({ usuario, params }) => P.obtenerPedido(params.id, { clienteId: idCliente(usuario) }));
ruta('POST', '/portal/pedidos', 'portal.cliente', ({ usuario, body }) => P.crearPedidoPortal(body, usuario));
ruta('POST', '/portal/pedidos/:id/cancelar', 'portal.cliente', ({ usuario, params, body }) => P.cambiarEstado(params.id, { estado: 'CANCELADO', motivo: body.motivo || 'Cancelado por el cliente' }, usuario, { clienteId: idCliente(usuario) }));
ruta('GET', '/portal/facturas', 'portal.cliente', ({ usuario }) => F.listarFacturas({ clienteId: idCliente(usuario), estado: 'EMITIDA' }));
ruta('GET', '/portal/facturas/:id', 'portal.cliente', ({ usuario, params }) => F.obtenerFactura(params.id, { clienteId: idCliente(usuario) }));
ruta('GET', '/portal/facturas/:id/pdf', 'portal.cliente', async ({ usuario, params }) => { const f = await F.obtenerFactura(params.id, { clienteId: idCliente(usuario) }); return pdf(await D.facturaPDF(f), `${f.numero}.pdf`); });
ruta('GET', '/portal/tipo-cambio', 'portal.cliente', async () => ({ valor: await tasaVigente() }));
