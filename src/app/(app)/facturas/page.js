'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Cabecera, Campo, Errores, Insignia, Pestanas, Tabla } from '@/componentes/ui';
import { consulta, dinero, fecha, useDatos, ESTADO_COBRO, ESTADO_FACTURACION } from '@/lib/cliente';

function Pendientes() {
  const { datos, cargando, error } = useDatos('/pedidos?facturacion=PENDIENTE', []);
  return (
    <>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} vacio="No hay pedidos pendientes de facturar" columnas={[
        { titulo: 'Pedido', render: (p) => <Link href={`/pedidos/${p.id}`}><strong>{p.numero}</strong></Link> }, { titulo: 'Fecha', render: (p) => fecha(p.fecha) },
        { titulo: 'Cliente', render: (p) => p.cliente.nombre }, { titulo: 'Estado de facturación', render: () => <Insignia valor="PENDIENTE" mapa={ESTADO_FACTURACION} /> },
        { titulo: 'Total', num: true, render: (p) => dinero(p.total, p.moneda) }, { titulo: '', acciones: true, render: (p) => <Link href={`/pedidos/${p.id}`} className="boton boton--chico">Facturar</Link> },
      ]} />
    </>
  );
}

function Emitidas() {
  const [f, setF] = useState({ q: '', estado: '', estadoCobro: '', moneda: '', desde: '', hasta: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const { datos, cargando, error } = useDatos('/facturas' + consulta(f), []);
  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Buscar" valor={f.q} onChange={set('q')} placeholder="Número o cliente…" />
        <Campo etiqueta="Estado" tipo="select" valor={f.estado} onChange={set('estado')} opciones={[{ valor: 'EMITIDA', etiqueta: 'Emitida' }, { valor: 'ANULADA', etiqueta: 'Anulada' }]} />
        <Campo etiqueta="Cobro" tipo="select" valor={f.estadoCobro} onChange={set('estadoCobro')} opciones={Object.entries(ESTADO_COBRO).map(([valor, e]) => ({ valor, etiqueta: e.texto }))} />
        <Campo etiqueta="Moneda" tipo="select" valor={f.moneda} onChange={set('moneda')} opciones={[{ valor: 'CUP', etiqueta: 'CUP' }, { valor: 'USD', etiqueta: 'USD' }]} />
        <Campo etiqueta="Desde" tipo="fecha" valor={f.desde} onChange={set('desde')} />
        <Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta} onChange={set('hasta')} />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Número', render: (x) => <Link href={`/facturas/${x.id}`}><strong>{x.numero}</strong></Link> }, { titulo: 'Fecha', render: (x) => fecha(x.fecha) },
        { titulo: 'Cliente', clave: 'clienteNombre' }, { titulo: 'Gestor', render: (x) => x.gestorNombre || '—' }, { titulo: 'Pedido', render: (x) => x.pedido.numero },
        { titulo: 'Estado', render: (x) => (x.estado === 'ANULADA' ? <span className="insignia insignia--rojo">Anulada</span> : <Insignia valor={x.estadoCobro} mapa={ESTADO_COBRO} />) },
        { titulo: 'Total', num: true, render: (x) => dinero(x.total, x.moneda) }, { titulo: 'Pendiente', num: true, render: (x) => dinero(x.pendiente, x.moneda) },
      ]} />
    </>
  );
}

export default function PaginaFacturas() {
  const [tab, setTab] = useState('emitidas');
  return (
    <>
      <Cabecera titulo="Facturas" subtitulo="Facturación electrónica de los pedidos confirmados" />
      <Pestanas activa={tab} onCambio={setTab} opciones={[{ clave: 'emitidas', titulo: 'Facturas' }, { clave: 'pendientes', titulo: 'Pedidos pendientes de facturar' }]} />
      {tab === 'emitidas' ? <Emitidas /> : <Pendientes />}
    </>
  );
}
