'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Cabecera, Campo, Errores, Insignia, Tabla, usePuede } from '@/componentes/ui';
import { consulta, dinero, fecha, useDatos, ESTADO_COTIZACION } from '@/lib/cliente';

export default function PaginaCotizaciones() {
  const puede = usePuede('cotizaciones.gestionar');
  const [f, setF] = useState({ q: '', estado: '', desde: '', hasta: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const { datos, cargando, error } = useDatos('/cotizaciones' + consulta(f), []);
  return (
    <>
      <Cabecera titulo="Cotizaciones" subtitulo="Ofertas a clientes que pueden convertirse en pedidos">
        {puede && <Link href="/cotizaciones/nuevo" className="boton">+ Nueva cotización</Link>}
      </Cabecera>
      <div className="filtros">
        <Campo etiqueta="Buscar" valor={f.q} onChange={set('q')} placeholder="Número o cliente…" />
        <Campo etiqueta="Estado" tipo="select" valor={f.estado} onChange={set('estado')} opciones={Object.entries(ESTADO_COTIZACION).map(([valor, e]) => ({ valor, etiqueta: e.texto }))} />
        <Campo etiqueta="Desde" tipo="fecha" valor={f.desde} onChange={set('desde')} />
        <Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta} onChange={set('hasta')} />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Número', render: (c) => <Link href={`/cotizaciones/${c.id}`}><strong>{c.numero}</strong></Link> }, { titulo: 'Fecha', render: (c) => fecha(c.fecha) },
        { titulo: 'Cliente', render: (c) => c.cliente.nombre }, { titulo: 'Vigencia', render: (c) => fecha(c.vigenteHasta) },
        { titulo: 'Estado', render: (c) => <Insignia valor={c.estado} mapa={ESTADO_COTIZACION} /> }, { titulo: 'Total', num: true, render: (c) => dinero(c.total, c.moneda) },
      ]} />
    </>
  );
}
