'use client';
import { Errores, Insignia, Tabla } from '@/componentes/ui';
import { dinero, fecha, useDatos, ESTADO_COBRO } from '@/lib/cliente';

export default function MisFacturas() {
  const { datos, cargando, error } = useDatos('/portal/facturas', []);
  return (
    <>
      <h1>Mis facturas</h1>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} vacio="Todavía no tiene facturas" columnas={[
        { titulo: 'Número', clave: 'numero' }, { titulo: 'Fecha', render: (f) => fecha(f.fecha) }, { titulo: 'Pedido', render: (f) => f.pedido.numero },
        { titulo: 'Estado de pago', render: (f) => <Insignia valor={f.estadoCobro} mapa={ESTADO_COBRO} /> }, { titulo: 'Total', num: true, render: (f) => dinero(f.total, f.moneda) },
        { titulo: 'Pendiente', num: true, render: (f) => dinero(f.pendiente, f.moneda) },
        { titulo: '', acciones: true, render: (f) => <a className="boton boton--secundario boton--chico" href={`/api/portal/facturas/${f.id}/pdf`} target="_blank" rel="noopener noreferrer">Descargar PDF</a> },
      ]} />
    </>
  );
}
