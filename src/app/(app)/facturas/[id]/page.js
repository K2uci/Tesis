'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { api, avisar, dinero, fecha, fechaHora, useDatos, ESTADO_COBRO } from '@/lib/cliente';
import { Cabecera, Campo, DialogoMotivo, Errores, Insignia, Modal, Tabla, Totales, usePuede } from '@/componentes/ui';
import PagoModal from '@/componentes/PagoModal';

function CorregirFactura({ f, onCerrar, onHecho }) {
  const [v, setV] = useState({ clienteNombre: f.clienteNombre, clienteIdent: f.clienteIdent, clienteDireccion: f.clienteDireccion || '', observaciones: f.observaciones || '', motivo: '' });
  const [error, setError] = useState(null);
  const set = (k) => (x) => setV((a) => ({ ...a, [k]: x }));
  async function enviar(e) {
    e.preventDefault();
    try { await api(`/facturas/${f.id}`, { method: 'PUT', body: v }); avisar('Datos de facturación corregidos'); onHecho(); } catch (err) { setError(err.message); }
  }
  return (
    <Modal titulo="Corregir datos de facturación" onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-fac" className="boton">Guardar</button>
    </>}>
      <form id="form-fac" onSubmit={enviar}>
        <Errores error={error} />
        <div className="alerta alerta--ambar">Los importes no se modifican. El documento original queda registrado en la auditoría.</div>
        <Campo etiqueta="Nombre del cliente" valor={v.clienteNombre} onChange={set('clienteNombre')} requerido />
        <Campo etiqueta="Identificación" valor={v.clienteIdent} onChange={set('clienteIdent')} requerido />
        <Campo etiqueta="Dirección" tipo="textarea" valor={v.clienteDireccion} onChange={set('clienteDireccion')} />
        <Campo etiqueta="Observaciones" tipo="textarea" valor={v.observaciones} onChange={set('observaciones')} />
        <Campo etiqueta="Motivo de la corrección" tipo="textarea" valor={v.motivo} onChange={set('motivo')} requerido />
      </form>
    </Modal>
  );
}

export default function DetalleFactura({ params }) {
  const { id } = use(params);
  const { datos: f, error, recargar } = useDatos(`/facturas/${id}`);
  const gest = usePuede('facturas.gestionar');
  const pagGest = usePuede('pagos.gestionar');
  const [dlg, setDlg] = useState(null); // corregir | anular | pago | {pagoEditar} | {pagoAnular}
  if (error) return <Errores error={error} />;
  if (!f) return <p>Cargando…</p>;
  const hecho = () => { setDlg(null); recargar(); };
  const emitida = f.estado === 'EMITIDA';

  return (
    <>
      <Cabecera titulo={`Factura ${f.numero}`} subtitulo={`${f.clienteNombre} · emitida el ${fecha(f.fecha)}`}>
        {emitida ? <Insignia valor={f.estadoCobro} mapa={ESTADO_COBRO} /> : <span className="insignia insignia--rojo">Anulada</span>}
        <a className="boton boton--secundario" href={`/api/facturas/${f.id}/pdf`} target="_blank" rel="noopener noreferrer">Ver / imprimir PDF</a>
        {emitida && pagGest && f.estadoCobro !== 'PAGADA' && <button type="button" className="boton" onClick={() => setDlg('pago')}>Registrar pago</button>}
        {emitida && gest && <button type="button" className="boton boton--secundario" onClick={() => setDlg('corregir')}>Corregir datos</button>}
        {emitida && gest && <button type="button" className="boton boton--peligro" onClick={() => setDlg('anular')}>Anular</button>}
      </Cabecera>
      {!emitida && <div className="alerta">Factura anulada. Motivo: {f.motivoAnulacion}</div>}
      <div className="columnas">
        <div className="tarjeta">
          <h2 className="tarjeta__titulo">Cliente y operación</h2>
          <dl className="datos">
            <dt>Cliente</dt><dd>{f.clienteNombre}</dd><dt>Identificación</dt><dd>{f.clienteIdent}</dd><dt>Dirección</dt><dd>{f.clienteDireccion || '—'}</dd>
            <dt>Gestor de ventas</dt><dd>{f.gestorNombre || '—'}</dd><dt>Pedido</dt><dd><Link href={`/pedidos/${f.pedido.id}`}>{f.pedido.numero}</Link></dd>
            <dt>Moneda</dt><dd>{f.moneda} (tipo de cambio {dinero(f.tipoCambio)} CUP/USD)</dd>
            {f.observaciones && <><dt>Observaciones</dt><dd>{f.observaciones}</dd></>}
          </dl>
        </div>
        <div className="tarjeta">
          <h2 className="tarjeta__titulo">Estado de cobro</h2>
          <dl className="datos">
            <dt>Total</dt><dd>{dinero(f.total, f.moneda)}</dd><dt>Pagado</dt><dd>{dinero(f.pagado, f.moneda)}</dd><dt>Pendiente</dt><dd><strong>{dinero(f.pendiente, f.moneda)}</strong></dd>
          </dl>
        </div>
      </div>
      <div className="tarjeta">
        <h2 className="tarjeta__titulo">Detalle</h2>
        <Tabla compacta filas={f.detalles} columnas={[
          { titulo: 'Código', clave: 'codigo' }, { titulo: 'Descripción', clave: 'descripcion' }, { titulo: 'Cant.', num: true, clave: 'cantidad' },
          { titulo: 'Precio', num: true, render: (d) => dinero(d.precioUnitario) }, { titulo: 'Desc. %', num: true, render: (d) => Number(d.descuentoPct) || '—' }, { titulo: 'Subtotal', num: true, render: (d) => dinero(d.subtotal) },
        ]} />
        <div className="mt"><Totales subtotal={f.subtotal} descuento={f.descuento} total={f.total} moneda={f.moneda} /></div>
      </div>
      <div className="tarjeta">
        <h2 className="tarjeta__titulo">Pagos asociados</h2>
        <Tabla compacta filas={f.pagos} vacio="Aún no hay pagos registrados" columnas={[
          { titulo: 'Fecha', render: (p) => fechaHora(p.fecha) }, { titulo: 'Método', render: (p) => p.metodoPago.nombre }, { titulo: 'Importe', num: true, render: (p) => dinero(p.importe, p.moneda) },
          { titulo: 'Equivale a', num: true, render: (p) => dinero(p.importeFactura, f.moneda) }, { titulo: 'Referencia', render: (p) => p.referencia || '—' },
          { titulo: 'Estado', render: (p) => (p.estado === 'ANULADO' ? <span className="insignia insignia--rojo" title={p.motivoAnulacion}>Anulado</span> : <span className="insignia insignia--verde">Registrado</span>) },
          { titulo: '', acciones: true, render: (p) => pagGest && p.estado === 'REGISTRADO' && (
            <><button type="button" className="boton boton--secundario boton--chico" onClick={() => setDlg({ editar: p })}>Corregir</button>{' '}
              <button type="button" className="boton boton--secundario boton--chico" onClick={() => setDlg({ anular: p })}>Anular</button></>
          ) },
        ]} />
      </div>

      {dlg === 'corregir' && <CorregirFactura f={f} onCerrar={() => setDlg(null)} onHecho={hecho} />}
      {dlg === 'anular' && <DialogoMotivo titulo="Anular factura" etiqueta="Motivo de la anulación" confirmar="Anular factura" peligro onCerrar={() => setDlg(null)}
        onConfirmar={async (motivo) => { await api(`/facturas/${f.id}/anular`, { method: 'POST', body: { motivo } }); avisar('Factura anulada'); hecho(); }} />}
      {dlg === 'pago' && <PagoModal factura={f} onCerrar={() => setDlg(null)} onHecho={hecho} />}
      {dlg?.editar && <PagoModal factura={f} pago={dlg.editar} onCerrar={() => setDlg(null)} onHecho={hecho} />}
      {dlg?.anular && <DialogoMotivo titulo="Anular pago" etiqueta="Motivo de la anulación" confirmar="Anular pago" peligro onCerrar={() => setDlg(null)}
        onConfirmar={async (motivo) => { await api(`/pagos/${dlg.anular.id}/anular`, { method: 'POST', body: { motivo } }); avisar('Pago anulado'); hecho(); }} />}
    </>
  );
}
