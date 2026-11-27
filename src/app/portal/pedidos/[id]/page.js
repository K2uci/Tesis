'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { api, avisar, dinero, fecha, fechaHora, useDatos, ESTADO_PEDIDO } from '@/lib/cliente';
import { DialogoMotivo, Errores, Insignia, Tabla, Totales } from '@/componentes/ui';

export default function MiPedido({ params }) {
  const { id } = use(params);
  const { datos: p, error, recargar } = useDatos(`/portal/pedidos/${id}`);
  const [cancelar, setCancelar] = useState(false);
  if (error) return <Errores error={error} />;
  if (!p) return <p>Cargando…</p>;
  return (
    <>
      <div className="pagina__cabecera">
        <div><h1>Pedido {p.numero}</h1><p className="pagina__subtitulo">Registrado el {fecha(p.fecha)}</p></div>
        <div className="pagina__acciones">
          <Insignia valor={p.estado} mapa={ESTADO_PEDIDO} />
          {p.estado === 'PENDIENTE' && <button type="button" className="boton boton--peligro" onClick={() => setCancelar(true)}>Cancelar pedido</button>}
        </div>
      </div>
      {p.estado === 'CANCELADO' && <div className="alerta">Pedido cancelado: {p.motivoCancelacion}</div>}
      <div className="columnas columnas--2-1">
        <div className="tarjeta">
          <h2 className="tarjeta__titulo">Productos</h2>
          <Tabla compacta filas={p.detalles} columnas={[
            { titulo: 'Producto', render: (d) => d.producto.nombre }, { titulo: 'Cant.', num: true, render: (d) => `${d.cantidad} ${d.producto.unidad}` },
            { titulo: 'Precio', num: true, render: (d) => dinero(d.precioUnitario) }, { titulo: 'Subtotal', num: true, render: (d) => dinero(d.subtotal) },
          ]} />
          <div className="mt"><Totales subtotal={p.subtotal} descuento={p.descuento} total={p.total} moneda={p.moneda} /></div>
        </div>
        <div>
          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Seguimiento</h2>
            <ul className="tiempo">
              {p.historial.map((h) => (
                <li key={h.id} className="tiempo__item"><strong>{ESTADO_PEDIDO[h.estadoNuevo].texto}</strong>{h.observacion && <> — {h.observacion}</>}<div className="tiempo__fecha">{fechaHora(h.fecha)}</div></li>
              ))}
            </ul>
          </div>
          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Entrega</h2>
            <dl className="datos"><dt>Dirección</dt><dd>{p.direccionEntrega || '—'}</dd><dt>Fecha prevista</dt><dd>{fecha(p.fechaPrevistaEntrega)}</dd><dt>Entregado</dt><dd>{p.fechaEntrega ? fechaHora(p.fechaEntrega) : '—'}</dd></dl>
          </div>
          {p.facturas.filter((f) => f.estado === 'EMITIDA').map((f) => (
            <div key={f.id} className="tarjeta"><h2 className="tarjeta__titulo">Factura</h2><Link href={`/portal/facturas`}>{f.numero}</Link> · {dinero(f.total, f.moneda)}</div>
          ))}
        </div>
      </div>
      {cancelar && <DialogoMotivo titulo="Cancelar pedido" etiqueta="Motivo de la cancelación" confirmar="Cancelar pedido" peligro onCerrar={() => setCancelar(false)}
        onConfirmar={async (motivo) => { await api(`/portal/pedidos/${id}/cancelar`, { method: 'POST', body: { motivo } }); avisar('Pedido cancelado'); setCancelar(false); recargar(); }} />}
    </>
  );
}
