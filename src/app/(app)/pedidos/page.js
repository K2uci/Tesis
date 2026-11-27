'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Cabecera, Campo, Errores, Insignia, Tabla, usePuede } from '@/componentes/ui';
import { consulta, dinero, fecha, useDatos, ESTADO_PEDIDO, ESTADO_FACTURACION } from '@/lib/cliente';

export default function PaginaPedidos() {
  const puede = usePuede('pedidos.gestionar');
  const [f, setF] = useState({ q: '', estado: '', gestorId: '', facturacion: '', desde: '', hasta: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const { datos, cargando, error } = useDatos('/pedidos' + consulta(f), []);
  const { datos: gestores } = useDatos('/gestores', []);

  return (
    <>
      <Cabecera titulo="Pedidos" subtitulo="Solicitudes de compra de los clientes y su seguimiento">
        {puede && <Link href="/pedidos/nuevo" className="boton">+ Nuevo pedido</Link>}
      </Cabecera>
      <div className="filtros">
        <Campo etiqueta="Buscar" valor={f.q} onChange={set('q')} placeholder="Número o cliente…" />
        <Campo etiqueta="Estado" tipo="select" valor={f.estado} onChange={set('estado')} opciones={Object.entries(ESTADO_PEDIDO).map(([valor, e]) => ({ valor, etiqueta: e.texto }))} />
        <Campo etiqueta="Gestor de ventas" tipo="select" valor={f.gestorId} onChange={set('gestorId')} opciones={gestores.map((g) => ({ valor: g.id, etiqueta: g.nombre }))} />
        <Campo etiqueta="Facturación" tipo="select" valor={f.facturacion} onChange={set('facturacion')} opciones={['PENDIENTE', 'FACTURADO', 'ANULADO'].map((v) => ({ valor: v, etiqueta: ESTADO_FACTURACION[v].texto }))} />
        <Campo etiqueta="Desde" tipo="fecha" valor={f.desde} onChange={set('desde')} />
        <Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta} onChange={set('hasta')} />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Número', render: (p) => <Link href={`/pedidos/${p.id}`}><strong>{p.numero}</strong></Link> },
        { titulo: 'Fecha', render: (p) => fecha(p.fecha) },
        { titulo: 'Cliente', render: (p) => p.cliente.nombre },
        { titulo: 'Gestor', render: (p) => p.gestor?.nombre || '—' },
        { titulo: 'Estado', render: (p) => <Insignia valor={p.estado} mapa={ESTADO_PEDIDO} /> },
        { titulo: 'Facturación', render: (p) => <Insignia valor={p.facturacion} mapa={ESTADO_FACTURACION} /> },
        { titulo: 'Total', num: true, render: (p) => dinero(p.total, p.moneda) },
      ]} />
    </>
  );
}
