// Prueba de integración de extremo a extremo contra el servidor en ejecución.
// Uso: node tests/flujo.mjs [http://localhost:3000]
const BASE = process.argv[2] || 'http://localhost:3000';
let pasadas = 0, falladas = 0;

class Sesion {
  constructor(nombre) { this.nombre = nombre; this.cookie = ''; }
  async llamar(metodo, ruta, cuerpo, crudo) {
    const r = await fetch(BASE + '/api' + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', Cookie: this.cookie }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    if (crudo) return r;
    const d = await r.json().catch(() => null);
    return { estado: r.status, d };
  }
}
const ok = (c, m, extra) => { if (c) { pasadas++; console.log('  ✔', m); } else { falladas++; console.log('  ✘', m, extra ?? ''); } };
const hoy = new Date().toISOString().slice(0, 10);

async function main() {
  const admin = new Sesion('admin'), gestor = new Sesion('gestor'), almacen = new Sesion('almacen'), cli = new Sesion('cliente');

  console.log('Autenticación');
  ok((await admin.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'mala' })).estado === 401, 'rechaza credenciales incorrectas');
  ok((await admin.llamar('POST', '/auth/login', { usuario: 'admin', clave: 'Admin2026*' })).estado === 200, 'admin inicia sesión');
  await gestor.llamar('POST', '/auth/login', { usuario: 'gestor', clave: 'Gestor2026*' });
  await almacen.llamar('POST', '/auth/login', { usuario: 'almacen', clave: 'Almacen2026*' });
  await cli.llamar('POST', '/auth/login', { usuario: 'cliente', clave: 'Cliente2026*' });
  ok((await new Sesion('x').llamar('GET', '/pedidos')).estado === 401, 'API protegida sin sesión (401)');
  ok((await almacen.llamar('GET', '/usuarios')).estado === 403, 'el rol Almacén no puede ver usuarios (403)');
  ok((await cli.llamar('GET', '/pedidos')).estado === 403, 'un cliente no accede a la API de personal (403)');

  console.log('Catálogo y precios');
  const prods = (await gestor.llamar('GET', '/productos/precios')).d;
  ok(prods.length >= 10, `catálogo con ${prods.length} productos`);
  const jabon = prods.find((p) => p.codigo === 'ASE-001'), det = prods.find((p) => p.codigo === 'ASE-002'), ventilador = prods.find((p) => p.codigo === 'ELE-001');
  const clientes = (await gestor.llamar('GET', '/clientes')).d;
  const cliente1 = clientes.find((c) => c.nombre.includes('Rápido'));

  console.log('Pedido: registro, validaciones y cálculos');
  let r = await gestor.llamar('POST', '/pedidos', { clienteId: cliente1.id, moneda: 'CUP', detalles: [{ productoId: jabon.id, cantidad: 2 }, { productoId: det.id, cantidad: 10, descuentoPct: 10 }], descuentoPct: 5 });
  ok(r.estado === 200 || r.estado === 403, 'respuesta al registrar con descuento', r.d);
  if (r.estado === 403) r = await admin.llamar('POST', '/pedidos', { clienteId: cliente1.id, moneda: 'CUP', detalles: [{ productoId: jabon.id, cantidad: 2 }, { productoId: det.id, cantidad: 10, descuentoPct: 10 }], descuentoPct: 5 });
  const pedido = r.d;
  // 2×7200 + 10×1500×0.9 = 14400 + 13500 = 27900 ; -5% = 1395 ; total 26505
  ok(Number(pedido.subtotal) === 27900 && Number(pedido.descuento) === 1395 && Number(pedido.total) === 26505, 'subtotal 27 900, descuento 1 395, total 26 505', pedido);
  r = await gestor.llamar('POST', '/pedidos', { clienteId: cliente1.id, moneda: 'CUP', detalles: [{ productoId: ventilador.id, cantidad: 99999 }] });
  ok(r.estado === 400 && /insuficientes/i.test(r.d.error), 'rechaza cantidades superiores a la existencia', r.d);
  r = await gestor.llamar('POST', '/pedidos', { clienteId: cliente1.id, moneda: 'CUP', detalles: [] });
  ok(r.estado === 400, 'rechaza pedidos sin productos');

  console.log('Pedido: flujo de estados, reserva e inventario');
  const stock = async () => (await almacen.llamar('GET', '/inventario/existencias?q=ASE-001')).d[0];
  const antes = await stock();
  r = await almacen.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'CONFIRMADO' });
  ok(r.estado === 403, 'Almacén no puede confirmar pedidos');
  r = await admin.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'ENTREGADO' });
  ok(r.estado === 400, 'no se puede saltar de Pendiente a Entregado');
  r = await gestor.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'CONFIRMADO' });
  ok(r.estado === 200, 'gestor confirma el pedido', r.d);
  const trasConfirmar = await stock();
  ok(trasConfirmar.reservada === antes.reservada + 2 && trasConfirmar.cantidad === antes.cantidad, 'la confirmación reserva 2 unidades sin descontar la existencia');
  r = await gestor.llamar('PUT', `/pedidos/${pedido.id}`, { detalles: [{ productoId: jabon.id, cantidad: 1 }] });
  ok(r.estado === 400, 'un pedido confirmado no admite cambiar productos');
  r = await almacen.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'EN_PREPARACION' });
  ok(r.estado === 200, 'almacén inicia la preparación');
  r = await almacen.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'DESPACHADO' });
  ok(r.estado === 400 && /finalizar la preparaci/i.test(r.d.error), 'no se despacha sin finalizar la preparación');
  await almacen.llamar('POST', `/pedidos/${pedido.id}/preparacion/finalizar`, {});
  r = await almacen.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'DESPACHADO' });
  ok(r.estado === 200, 'almacén despacha');
  const trasDespacho = await stock();
  ok(trasDespacho.cantidad === antes.cantidad - 2 && trasDespacho.reservada === antes.reservada, 'el despacho descuenta la existencia y libera la reserva');
  r = await gestor.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'CANCELADO', motivo: 'x' });
  ok(r.estado === 400, 'no se cancela un pedido despachado');
  r = await almacen.llamar('POST', `/pedidos/${pedido.id}/incidencias`, { tipo: 'RETRASO', descripcion: 'Retraso por tráfico' });
  ok(r.estado === 200, 'registra incidencia de entrega');
  r = await almacen.llamar('POST', `/pedidos/${pedido.id}/estado`, { estado: 'ENTREGADO', resultadoEntrega: 'COMPLETA' });
  ok(r.estado === 200, 'confirma la entrega');
  const ped = (await gestor.llamar('GET', `/pedidos/${pedido.id}`)).d;
  ok(ped.historial.length >= 6 && ped.facturacion === 'PENDIENTE', `historial con ${ped.historial.length} eventos y facturación pendiente`);

  console.log('Facturación y pagos en CUP/USD');
  r = await gestor.llamar('POST', '/tipo-cambio', { valor: 320 });
  ok(r.estado === 200 || r.estado === 403, 'tipo de cambio');
  await admin.llamar('POST', '/tipo-cambio', { valor: 320 });
  r = await gestor.llamar('POST', '/facturas', { pedidoId: pedido.id, moneda: 'USD' });
  ok(r.estado === 200, 'genera factura en USD desde un pedido en CUP', r.d);
  const fac = r.d;
  ok(/^FAC-\d{4}-\d{6}$/.test(fac.numero), `numeración única ${fac.numero}`);
  ok(Math.abs(Number(fac.total) - 82.83) < 0.5, `total convertido ≈ 82,83 USD (${fac.total})`);
  r = await gestor.llamar('POST', '/facturas', { pedidoId: pedido.id });
  ok(r.estado === 400, 'no se duplica la factura de un pedido');
  const metodos = (await gestor.llamar('GET', '/metodos-pago')).d;
  r = await gestor.llamar('POST', '/pagos', { facturaId: fac.id, metodoPagoId: metodos[0].id, importe: 10000, moneda: 'CUP' });
  ok(r.estado === 200 && Math.abs(Number(r.d.importeFactura) - 31.25) < 0.01, 'pago parcial de 10 000 CUP equivale a 31,25 USD', r.d);
  let f = (await gestor.llamar('GET', `/facturas/${fac.id}`)).d;
  ok(f.estadoCobro === 'PARCIAL', 'estado de cobro parcial');
  r = await gestor.llamar('POST', '/pagos', { facturaId: fac.id, metodoPagoId: metodos[0].id, importe: 500, moneda: 'USD' });
  ok(r.estado === 400 && /excede/i.test(r.d.error), 'rechaza pagos que exceden lo pendiente');
  const pendiente = (await gestor.llamar('GET', `/facturas/${fac.id}`)).d.pendiente;
  r = await gestor.llamar('POST', '/pagos', { facturaId: fac.id, metodoPagoId: metodos[0].id, importe: pendiente, moneda: 'USD' });
  ok(r.estado === 200, 'liquida el saldo en USD');
  f = (await gestor.llamar('GET', `/facturas/${fac.id}`)).d;
  ok(f.estadoCobro === 'PAGADA' && f.pendiente === 0, 'factura pagada por completo');
  r = await gestor.llamar('POST', `/facturas/${fac.id}/anular`, { motivo: 'prueba' });
  ok(r.estado === 400, 'no se anula una factura con pagos registrados');
  const pdf = await gestor.llamar('GET', `/facturas/${fac.id}/pdf`, null, true);
  const buf = Buffer.from(await pdf.arrayBuffer());
  ok(pdf.status === 200 && buf.subarray(0, 4).toString() === '%PDF', `PDF de factura generado (${buf.length} bytes)`);

  console.log('Cotización → pedido');
  r = await admin.llamar('POST', '/cotizaciones', { clienteId: cliente1.id, moneda: 'CUP', detalles: [{ productoId: det.id, cantidad: 4, descuentoPct: 0 }], descuentoPct: 0 });
  ok(r.estado === 200, 'crea cotización', r.d);
  const cot = r.d;
  ok((await admin.llamar('POST', `/cotizaciones/${cot.id}/convertir`, {})).estado === 400, 'no convierte una cotización sin aceptar');
  await admin.llamar('POST', `/cotizaciones/${cot.id}/estado`, { estado: 'ENVIADA' });
  await admin.llamar('POST', `/cotizaciones/${cot.id}/estado`, { estado: 'ACEPTADA' });
  r = await admin.llamar('POST', `/cotizaciones/${cot.id}/convertir`, {});
  ok(r.estado === 200 && Number(r.d.total) === 6000, 'convierte la cotización aceptada en pedido conservando precios', r.d);

  console.log('Cancelación con motivo y liberación de reservas');
  r = await gestor.llamar('POST', '/pedidos', { clienteId: cliente1.id, moneda: 'USD', detalles: [{ productoId: jabon.id, cantidad: 3 }] });
  const p2 = r.d;
  const s0 = await stock();
  await gestor.llamar('POST', `/pedidos/${p2.id}/estado`, { estado: 'CONFIRMADO' });
  ok((await stock()).reservada === s0.reservada + 3, 'reserva 3 unidades');
  ok((await gestor.llamar('POST', `/pedidos/${p2.id}/estado`, { estado: 'CANCELADO' })).estado === 400, 'exige motivo para cancelar');
  ok((await gestor.llamar('POST', `/pedidos/${p2.id}/estado`, { estado: 'CANCELADO', motivo: 'Cliente desistió' })).estado === 200, 'cancela con motivo');
  ok((await stock()).reservada === s0.reservada, 'las existencias reservadas se liberan');

  console.log('Inventario');
  r = await almacen.llamar('POST', '/inventario/ajustes', { productoId: jabon.id, almacenId: (await stock()).almacenId, nuevaCantidad: 100 });
  ok(r.estado === 400, 'el ajuste exige justificación');
  r = await almacen.llamar('POST', '/inventario/salidas', { productoId: jabon.id, almacenId: (await stock()).almacenId, cantidad: 1000000, motivo: 'PERDIDA' });
  ok(r.estado === 400, 'no permite salidas superiores a la existencia libre');
  const bajo = (await almacen.llamar('GET', '/inventario/bajo')).d;
  ok(Array.isArray(bajo) && bajo.some((p) => p.codigo === 'ELE-003'), 'detecta productos bajo el mínimo');
  const lotes = (await almacen.llamar('GET', '/inventario/lotes?porVencerDias=30')).d;
  ok(lotes.length > 0, `lotes por vencer en 30 días: ${lotes.length}`);

  console.log('Reportes y auditoría');
  for (const t of ['ventas', 'pedidos', 'inventario', 'facturacion', 'pagos', 'ventas-por-gestor', 'productos-mas-vendidos']) {
    const x = await admin.llamar('GET', `/reportes/${t}`);
    ok(x.estado === 200 && Array.isArray(x.d.filas), `reporte ${t} (${x.d?.filas?.length} filas)`);
  }
  const xl = await admin.llamar('GET', '/reportes/ventas/exportar?formato=xlsx', null, true);
  const xb = Buffer.from(await xl.arrayBuffer());
  ok(xl.status === 200 && xb.subarray(0, 2).toString() === 'PK', `exportación a Excel (${xb.length} bytes)`);
  const rp = await admin.llamar('GET', '/reportes/pedidos/exportar?formato=pdf', null, true);
  ok(rp.status === 200 && Buffer.from(await rp.arrayBuffer()).subarray(0, 4).toString() === '%PDF', 'exportación a PDF');
  const aud = (await admin.llamar('GET', '/auditoria?limite=20')).d;
  ok(aud.length > 0 && aud[0].usuario, 'auditoría registra quién y cuándo');
  const res = await admin.llamar('GET', '/resumen');
  ok(res.estado === 200 && res.d.clientesActivos >= 3, 'resumen comercial del panel');

  console.log('Portal de clientes');
  const cat = (await cli.llamar('GET', '/portal/catalogo')).d;
  ok(cat.length > 5, 'el cliente ve el catálogo');
  r = await cli.llamar('POST', '/portal/pedidos', { moneda: 'CUP', detalles: [{ productoId: det.id, cantidad: 3, descuentoPct: 50, precioUnitario: 1 }] });
  ok(r.estado === 200 && Number(r.d.total) === 4500, 'el cliente crea su pedido; descuentos y precios enviados se ignoran', r.d);
  const mios = (await cli.llamar('GET', '/portal/pedidos')).d;
  ok(mios.every((p) => p.clienteId === cliente1.id), 'el cliente solo ve sus pedidos');
  const otro = clientes.find((c) => c.id !== cliente1.id);
  const ajeno = (await gestor.llamar('POST', '/pedidos', { clienteId: otro.id, moneda: 'CUP', detalles: [{ productoId: det.id, cantidad: 1 }] })).d;
  ok((await cli.llamar('GET', `/portal/pedidos/${ajeno.id}`)).estado === 404, 'no accede a pedidos de otro cliente (404)');
  ok((await cli.llamar('POST', `/portal/pedidos/${r.d.id}/cancelar`, { motivo: 'Prueba' })).estado === 200, 'cancela su pedido pendiente');

  console.log(`\nResultado: ${pasadas} correctas, ${falladas} con fallos`);
  process.exit(falladas ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
