'use client';
import Link from 'next/link';
import { Errores, Insignia, Tabla } from '@/componentes/ui';
import { dinero, fecha, useDatos, ESTADO_PEDIDO } from '@/lib/cliente';

export default function MisPedidos() {
  const { datos, cargando, error } = useDatos('/portal/pedidos', []);
  return (
    <>
      <h1>Mis pedidos</h1>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} vacio="Todavía no ha realizado pedidos" columnas={[
        { titulo: 'Número', render: (p) => <Link href={`/portal/pedidos/${p.id}`}><strong>{p.numero}</strong></Link> }, { titulo: 'Fecha', render: (p) => fecha(p.fecha) },
        { titulo: 'Estado', render: (p) => <Insignia valor={p.estado} mapa={ESTADO_PEDIDO} /> }, { titulo: 'Total', num: true, render: (p) => dinero(p.total, p.moneda) },
      ]} />
    </>
  );
}
