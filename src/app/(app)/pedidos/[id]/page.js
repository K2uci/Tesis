'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { api, avisar, aInputFecha, dinero, fecha, fechaHora, useDatos, ESTADO_PEDIDO, ESTADO_FACTURACION, TIPOS_INCIDENCIA } from '@/lib/cliente';
import { Cabecera, Campo, DialogoMotivo, Errores, Insignia, Modal, Tabla, Totales, usePuede } from '@/componentes/ui';

function Accion({ pedido, tipo, onCerrar, onHecho }) {
  const [v, setV] = useState({ resultadoEntrega: 'COMPLETA', fechaEntrega: aInputFecha(new Date()), observacion: '', tipo: 'ENTREGA_INCOMPLETA', descripcion: '', moneda: pedido.moneda, texto: '' });
  const [error, setError] = useState(null);
  const set = (k) => (x) => setV((a) => ({ ...a, [k]: x }));

  async function enviar(e) {
    e.preventDefault(); setError(null);
    try {
      if (tipo === 'entregar') await api(`/pedidos/${pedido.id}/estado`, { method: 'POST', body: { estado: 'ENTREGADO', resultadoEntrega: v.resultadoEntrega, fechaEntrega: v.fechaEntrega, observacion: v.observacion } });
      if (tipo === 'incidencia') await api(`/pedidos/${pedido.id}/incidencias`, { method: 'POST', body: { tipo: v.tipo, descripcion: v.descripcion } });
      if (tipo === 'observacion') await api(`/pedidos/${pedido.id}/observaciones`, { method: 'POST', body: { texto: v.texto } });
      if (tipo === 'factura') await api('/facturas', { method: 'POST', body: { pedidoId: pedido.id, moneda: v.moneda } });
      avisar('Operación registrada'); onHecho();
    } catch (err) { setError(err.message); }
  }
  const titulos = { entregar: 'Confirmar entrega', incidencia: 'Registrar incidencia de entrega', observacion: 'Agregar observación', factura: 'Generar factura' };
  return (
    <Modal titulo={titulos[tipo]} onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-acc" className="boton">Aceptar</button>
    </>}>
      <form id="form-acc" onSubmit={enviar}>
        <Errores error={error} />
        {tipo === 'entregar' && <>
          <Campo etiqueta="Resultado de la entrega" tipo="select" valor={v.resultadoEntrega} onChange={set('resultadoEntrega')} requerido opciones={[{ valor: 'COMPLETA', etiqueta: 'Completa' }, { valor: 'INCOMPLETA', etiqueta: 'Incompleta' }, { valor: 'CON_INCIDENCIAS', etiqueta: 'Con incidencias' }]} />
          <Campo etiqueta="Fecha de entrega" tipo="fecha" valor={v.fechaEntrega} onChange={set('fechaEntrega')} />
          <Campo etiqueta="Observación" tipo="textarea" valor={v.observacion} onChange={set('observacion')} />
        </>}
        {tipo === 'incidencia' && <>
          <Campo etiqueta="Tipo" tipo="select" valor={v.tipo} onChange={set('tipo')} requerido opciones={Object.entries(TIPOS_INCIDENCIA).map(([valor, etiqueta]) => ({ valor, etiqueta }))} />
          <Campo etiqueta="Descripción" tipo="textarea" valor={v.descripcion} onChange={set('descripcion')} requerido />
        </>}
        {tipo === 'observacion' && <Campo etiqueta="Observación" tipo="textarea" valor={v.texto} onChange={set('texto')} requerido />}
        {tipo === 'factura' && <>
          <Campo etiqueta="Moneda de facturación" tipo="select" valor={v.moneda} onChange={set('moneda')} requerido opciones={[{ valor: 'CUP', etiqueta: 'CUP' }, { valor: 'USD', etiqueta: 'USD' }]} ayuda={v.moneda !== pedido.moneda ? `El pedido está en ${pedido.moneda}; se convertirá con el tipo de cambio vigente.` : undefined} />
        </>}
      </form>
    </Modal>
  );
}

export default function DetallePedido({ params }) {
  const { id } = use(params);
  const { datos: p, error, recargar } = useDatos(`/pedidos/${id}`);
  const gest = usePuede('pedidos.gestionar');
  const alm = usePuede('pedidos.almacen');
  const factGest = usePuede('facturas.gestionar');
  const [dialogo, setDialogo] = useState(null);
  const [entregaEdit, setEntregaEdit] = useState(false);

  if (error) return <Errores error={error} />;
  if (!p) return <p>Cargando…</p>;

  async function cambiar(estado) {
    try { await api(`/pedidos/${id}/estado`, { method: 'POST', body: { estado } }); avisar('Estado actualizado'); recargar(); } catch (e) { avisar(e.message, 'error'); }
  }
  async function finalizarPrep() {
    try { await api(`/pedidos/${id}/preparacion/finalizar`, { method: 'POST', body: {} }); avisar('Preparación finalizada'); recargar(); } catch (e) { avisar(e.message, 'error'); }
  }
  const hecho = () => { setDialogo(null); recargar(); };
  const cerrado = ['ENTREGADO', 'CANCELADO'].includes(p.estado);
  const facturable = ['CONFIRMADO', 'EN_PREPARACION', 'DESPACHADO', 'ENTREGADO'].includes(p.estado) && p.facturacion !== 'FACTURADO';

  return (
    <>
      <Cabecera titulo={`Pedido ${p.numero}`} subtitulo={`${p.cliente.nombre} · ${fecha(p.fecha)}`}>
        <Insignia valor={p.estado} mapa={ESTADO_PEDIDO} />
        <Insignia valor={p.facturacion} mapa={ESTADO_FACTURACION} />
        {p.estado === 'PENDIENTE' && gest && <Link href={`/pedidos/${p.id}/editar`} className="boton boton--secundario">Modificar</Link>}
        {p.estado === 'PENDIENTE' && gest && <button type="button" className="boton" onClick={() => cambiar('CONFIRMADO')}>Confirmar y reservar</button>}
        {p.estado === 'CONFIRMADO' && alm && <button type="button" className="boton" onClick={() => cambiar('EN_PREPARACION')}>Iniciar preparación</button>}
        {p.estado === 'EN_PREPARACION' && alm && !p.finPreparacion && <button type="button" className="boton" onClick={finalizarPrep}>Finalizar preparación</button>}
        {p.estado === 'EN_PREPARACION' && alm && p.finPreparacion && <button type="button" className="boton" onClick={() => cambiar('DESPACHADO')}>Registrar despacho</button>}
        {p.estado === 'DESPACHADO' && alm && <button type="button" className="boton" onClick={() => setDialogo('entregar')}>Confirmar entrega</button>}
        {facturable && factGest && <button type="button" className="boton boton--ambar" onClick={() => setDialogo('factura')}>Generar factura</button>}
        {['PENDIENTE', 'CONFIRMADO', 'EN_PREPARACION'].includes(p.estado) && gest && <button type="button" className="boton boton--peligro" onClick={() => setDialogo('cancelar')}>Cancelar pedido</button>}
      </Cabecera>

      {p.estado === 'CANCELADO' && <div className="alerta">Pedido cancelado. Motivo: {p.motivoCancelacion}</div>}
      {p.estado === 'EN_PREPARACION' && <div className="alerta alerta--info">Preparación iniciada: {fechaHora(p.inicioPreparacion)}{p.finPreparacion ? ` · finalizada: ${fechaHora(p.finPreparacion)}` : ' · pendiente de finalizar'}</div>}

      <div className="columnas columnas--2-1">
        <div>
          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Productos</h2>
            <Tabla compacta filas={p.detalles} columnas={[
              { titulo: 'Código', render: (d) => d.producto.codigo }, { titulo: 'Producto', render: (d) => d.producto.nombre },
              { titulo: 'Cant.', num: true, render: (d) => `${d.cantidad} ${d.producto.unidad}` }, { titulo: 'Precio', num: true, render: (d) => dinero(d.precioUnitario) },
              { titulo: 'Desc. %', num: true, render: (d) => Number(d.descuentoPct) || '—' }, { titulo: 'Subtotal', num: true, render: (d) => dinero(d.subtotal) },
            ]} />
            <div className="mt"><Totales subtotal={p.subtotal} descuento={p.descuento} total={p.total} moneda={p.moneda} /></div>
          </div>

          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Seguimiento del pedido</h2>
            <ul className="tiempo">
              {p.historial.map((h) => (
                <li key={h.id} className="tiempo__item">
                  <strong>{h.estadoAnterior === h.estadoNuevo ? ESTADO_PEDIDO[h.estadoNuevo].texto : ESTADO_PEDIDO[h.estadoNuevo].texto}</strong>
                  {h.observacion && <> — {h.observacion}</>}
                  <div className="tiempo__fecha">{fechaHora(h.fecha)}{h.usuario && ` · ${h.usuario}`}</div>
                </li>
              ))}
            </ul>
            <button type="button" className="boton boton--secundario boton--chico" onClick={() => setDialogo('observacion')}>+ Agregar observación</button>
          </div>

          {(p.incidencias.length > 0 || (alm && ['DESPACHADO', 'ENTREGADO'].includes(p.estado))) && (
            <div className="tarjeta">
              <h2 className="tarjeta__titulo">Incidencias de entrega</h2>
              <Tabla compacta filas={p.incidencias} vacio="Sin incidencias registradas" columnas={[
                { titulo: 'Fecha', render: (i) => fechaHora(i.fecha) }, { titulo: 'Tipo', render: (i) => TIPOS_INCIDENCIA[i.tipo] }, { titulo: 'Descripción', clave: 'descripcion' }, { titulo: 'Registró', render: (i) => i.usuario },
              ]} />
              {alm && ['DESPACHADO', 'ENTREGADO'].includes(p.estado) && <button type="button" className="boton boton--secundario boton--chico mt" onClick={() => setDialogo('incidencia')}>+ Registrar incidencia</button>}
            </div>
          )}
        </div>

        <div>
          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Información</h2>
            <dl className="datos">
              <dt>Cliente</dt><dd>{p.cliente.nombre}</dd>
              <dt>Identificación</dt><dd>{p.cliente.identificacion}</dd>
              <dt>Teléfono</dt><dd>{p.cliente.telefono || '—'}</dd>
              <dt>Gestor</dt><dd>{p.gestor?.nombre || '—'}</dd>
              <dt>Moneda</dt><dd>{p.moneda}</dd>
              <dt>Origen</dt><dd>{p.origenPortal ? 'Portal de clientes' : 'Registrado por el personal'}</dd>
              {p.condiciones && <><dt>Condiciones</dt><dd>{p.condiciones}</dd></>}
              {p.observaciones && <><dt>Observaciones</dt><dd>{p.observaciones}</dd></>}
            </dl>
          </div>
          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Entrega</h2>
            <dl className="datos">
              <dt>Dirección</dt><dd>{p.direccionEntrega || '—'}</dd>
              <dt>Fecha prevista</dt><dd>{fecha(p.fechaPrevistaEntrega)}</dd>
              <dt>Responsable</dt><dd>{p.responsableEntrega || '—'}</dd>
              <dt>Despacho</dt><dd>{p.fechaDespacho ? fechaHora(p.fechaDespacho) : '—'}</dd>
              <dt>Entregado</dt><dd>{p.fechaEntrega ? `${fechaHora(p.fechaEntrega)} (${p.resultadoEntrega})` : '—'}</dd>
              {p.observacionesEntrega && <><dt>Notas</dt><dd>{p.observacionesEntrega}</dd></>}
            </dl>
            {alm && !cerrado && <button type="button" className="boton boton--secundario boton--chico mt" onClick={() => setEntregaEdit(true)}>Modificar datos de entrega</button>}
          </div>
          {p.reservas.length > 0 && (
            <div className="tarjeta">
              <h2 className="tarjeta__titulo">Mercancía reservada</h2>
              {p.reservas.map((r) => <div key={r.id} className="texto-suave">{r.cantidad} u. en {r.almacen.nombre}</div>)}
            </div>
          )}
          {p.facturas.length > 0 && (
            <div className="tarjeta">
              <h2 className="tarjeta__titulo">Facturas</h2>
              {p.facturas.map((f) => <div key={f.id}><Link href={`/facturas/${f.id}`}>{f.numero}</Link> — {f.estado === 'ANULADA' ? 'Anulada' : dinero(f.total, f.moneda)}</div>)}
            </div>
          )}
        </div>
      </div>

      {dialogo === 'cancelar' && <DialogoMotivo titulo="Cancelar pedido" etiqueta="Motivo de la cancelación" confirmar="Cancelar pedido" peligro onCerrar={() => setDialogo(null)}
        onConfirmar={async (motivo) => { await api(`/pedidos/${id}/estado`, { method: 'POST', body: { estado: 'CANCELADO', motivo } }); avisar('Pedido cancelado'); hecho(); }} />}
      {['entregar', 'incidencia', 'observacion', 'factura'].includes(dialogo) && <Accion pedido={p} tipo={dialogo} onCerrar={() => setDialogo(null)} onHecho={hecho} />}
      {entregaEdit && <EntregaEditor pedido={p} onCerrar={() => setEntregaEdit(false)} onHecho={() => { setEntregaEdit(false); recargar(); }} />}
    </>
  );
}

function EntregaEditor({ pedido, onCerrar, onHecho }) {
  const [v, setV] = useState({ direccionEntrega: pedido.direccionEntrega || '', fechaPrevistaEntrega: aInputFecha(pedido.fechaPrevistaEntrega), responsableEntrega: pedido.responsableEntrega || '', observacionesEntrega: pedido.observacionesEntrega || '' });
  const [error, setError] = useState(null);
  const set = (k) => (x) => setV((a) => ({ ...a, [k]: x }));
  async function guardar(e) {
    e.preventDefault();
    try { await api(`/pedidos/${pedido.id}/entrega`, { method: 'PUT', body: v }); avisar('Datos de entrega actualizados'); onHecho(); } catch (err) { setError(err.message); }
  }
  return (
    <Modal titulo="Datos de entrega" onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-ent" className="boton">Guardar</button>
    </>}>
      <form id="form-ent" onSubmit={guardar}>
        <Errores error={error} />
        <Campo etiqueta="Dirección de entrega" tipo="textarea" valor={v.direccionEntrega} onChange={set('direccionEntrega')} />
        <Campo etiqueta="Fecha prevista" tipo="fecha" valor={v.fechaPrevistaEntrega} onChange={set('fechaPrevistaEntrega')} />
        <Campo etiqueta="Responsable de la entrega" valor={v.responsableEntrega} onChange={set('responsableEntrega')} />
        <Campo etiqueta="Observaciones" tipo="textarea" valor={v.observacionesEntrega} onChange={set('observacionesEntrega')} />
      </form>
    </Modal>
  );
}
