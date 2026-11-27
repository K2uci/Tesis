'use client';
import { use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, avisar, dinero, fecha, useDatos, ESTADO_COTIZACION } from '@/lib/cliente';
import { Cabecera, Errores, Insignia, Tabla, Totales, usePuede } from '@/componentes/ui';

export default function DetalleCotizacion({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const { datos: c, error, recargar } = useDatos(`/cotizaciones/${id}`);
  const gest = usePuede('cotizaciones.gestionar');
  const pedidos = usePuede('pedidos.gestionar');
  if (error) return <Errores error={error} />;
  if (!c) return <p>Cargando…</p>;

  async function estado(e) {
    try { await api(`/cotizaciones/${id}/estado`, { method: 'POST', body: { estado: e } }); avisar('Estado actualizado'); recargar(); } catch (x) { avisar(x.message, 'error'); }
  }
  async function convertir() {
    try { const p = await api(`/cotizaciones/${id}/convertir`, { method: 'POST', body: {} }); avisar('Pedido generado'); router.push(`/pedidos/${p.id}`); } catch (x) { avisar(x.message, 'error'); }
  }
  async function eliminar() {
    if (!window.confirm('¿Eliminar esta cotización?')) return;
    try { await api(`/cotizaciones/${id}`, { method: 'DELETE' }); avisar('Cotización eliminada'); router.push('/cotizaciones'); } catch (x) { avisar(x.message, 'error'); }
  }

  return (
    <>
      <Cabecera titulo={`Cotización ${c.numero}`} subtitulo={`${c.cliente.nombre} · ${fecha(c.fecha)}`}>
        <Insignia valor={c.estado} mapa={ESTADO_COTIZACION} />
        {gest && ['BORRADOR', 'ENVIADA'].includes(c.estado) && <Link href={`/cotizaciones/${c.id}/editar`} className="boton boton--secundario">Modificar</Link>}
        {gest && c.estado === 'BORRADOR' && <button type="button" className="boton" onClick={() => estado('ENVIADA')}>Marcar como enviada</button>}
        {gest && c.estado === 'ENVIADA' && <><button type="button" className="boton" onClick={() => estado('ACEPTADA')}>Cliente aceptó</button><button type="button" className="boton boton--secundario" onClick={() => estado('RECHAZADA')}>Cliente rechazó</button></>}
        {pedidos && c.estado === 'ACEPTADA' && <button type="button" className="boton boton--ambar" onClick={convertir}>Convertir en pedido</button>}
        {gest && !['ACEPTADA', 'CONVERTIDA'].includes(c.estado) && <button type="button" className="boton boton--peligro" onClick={eliminar}>Eliminar</button>}
      </Cabecera>
      {c.pedidoId && <div className="alerta alerta--info">Convertida en el pedido <Link href={`/pedidos/${c.pedidoId}`}>ver pedido</Link></div>}
      <div className="tarjeta">
        <dl className="datos">
          <dt>Cliente</dt><dd>{c.cliente.nombre} ({c.cliente.identificacion})</dd>
          <dt>Gestor</dt><dd>{c.gestor?.nombre || '—'}</dd>
          <dt>Moneda</dt><dd>{c.moneda}</dd>
          <dt>Vigente hasta</dt><dd>{fecha(c.vigenteHasta)}</dd>
          {c.observaciones && <><dt>Observaciones</dt><dd>{c.observaciones}</dd></>}
        </dl>
      </div>
      <div className="tarjeta">
        <Tabla compacta filas={c.detalles} columnas={[
          { titulo: 'Código', render: (d) => d.producto.codigo }, { titulo: 'Producto', render: (d) => d.producto.nombre },
          { titulo: 'Cant.', num: true, render: (d) => `${d.cantidad} ${d.producto.unidad}` }, { titulo: 'Precio', num: true, render: (d) => dinero(d.precioUnitario) },
          { titulo: 'Desc. %', num: true, render: (d) => Number(d.descuentoPct) || '—' }, { titulo: 'Subtotal', num: true, render: (d) => dinero(d.subtotal) },
        ]} />
        <div className="mt"><Totales subtotal={c.subtotal} descuento={c.descuento} total={c.total} moneda={c.moneda} /></div>
      </div>
    </>
  );
}
