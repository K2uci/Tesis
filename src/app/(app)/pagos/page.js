'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Cabecera, Campo, Errores, Insignia, Pestanas, Tabla, usePuede } from '@/componentes/ui';
import { consulta, dinero, fecha, useDatos, ESTADO_COBRO } from '@/lib/cliente';
import PagoModal from '@/componentes/PagoModal';

function Pendientes({ recargarPadre }) {
  const puede = usePuede('pagos.gestionar');
  const { datos, cargando, error, recargar } = useDatos('/pagos/pendientes', []);
  const [factura, setFactura] = useState(null);
  const total = datos.reduce((t, f) => ({ ...t, [f.moneda]: (t[f.moneda] || 0) + f.pendiente }), {});
  return (
    <>
      <div className="metricas">
        {Object.entries(total).map(([m, v]) => <div key={m} className="metrica"><div className="metrica__etiqueta">Por cobrar en {m}</div><div className="metrica__valor">{dinero(v, m)}</div></div>)}
        <div className="metrica"><div className="metrica__etiqueta">Facturas con saldo</div><div className="metrica__valor">{datos.length}</div></div>
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} vacio="No hay cuentas pendientes de cobro" columnas={[
        { titulo: 'Factura', render: (f) => <Link href={`/facturas/${f.id}`}><strong>{f.numero}</strong></Link> }, { titulo: 'Fecha', render: (f) => fecha(f.fecha) }, { titulo: 'Cliente', clave: 'clienteNombre' },
        { titulo: 'Estado', render: (f) => <Insignia valor={f.estadoCobro} mapa={ESTADO_COBRO} /> }, { titulo: 'Total', num: true, render: (f) => dinero(f.total, f.moneda) },
        { titulo: 'Pagado', num: true, render: (f) => dinero(f.pagado, f.moneda) }, { titulo: 'Pendiente', num: true, render: (f) => <strong>{dinero(f.pendiente, f.moneda)}</strong> },
        { titulo: '', acciones: true, render: (f) => puede && <button type="button" className="boton boton--chico" onClick={() => setFactura(f)}>Registrar pago</button> },
      ]} />
      {factura && <PagoModal factura={factura} onCerrar={() => setFactura(null)} onHecho={() => { setFactura(null); recargar(); recargarPadre(); }} />}
    </>
  );
}

function Historial({ clave }) {
  const [f, setF] = useState({ metodoPagoId: '', moneda: '', estado: '', desde: '', hasta: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const { datos, cargando, error } = useDatos('/pagos' + consulta(f) + (clave ? '' : ''), []);
  const { datos: metodos } = useDatos('/metodos-pago', []);
  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Método" tipo="select" valor={f.metodoPagoId} onChange={set('metodoPagoId')} opciones={metodos.map((m) => ({ valor: m.id, etiqueta: m.nombre }))} />
        <Campo etiqueta="Moneda" tipo="select" valor={f.moneda} onChange={set('moneda')} opciones={[{ valor: 'CUP', etiqueta: 'CUP' }, { valor: 'USD', etiqueta: 'USD' }]} />
        <Campo etiqueta="Estado" tipo="select" valor={f.estado} onChange={set('estado')} opciones={[{ valor: 'REGISTRADO', etiqueta: 'Registrado' }, { valor: 'ANULADO', etiqueta: 'Anulado' }]} />
        <Campo etiqueta="Desde" tipo="fecha" valor={f.desde} onChange={set('desde')} />
        <Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta} onChange={set('hasta')} />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Fecha', render: (p) => fecha(p.fecha) }, { titulo: 'Factura', render: (p) => <Link href={`/facturas/${p.factura.id}`}>{p.factura.numero}</Link> }, { titulo: 'Cliente', render: (p) => p.factura.clienteNombre },
        { titulo: 'Método', render: (p) => p.metodoPago.nombre }, { titulo: 'Importe', num: true, render: (p) => dinero(p.importe, p.moneda) }, { titulo: 'Referencia', render: (p) => p.referencia || '—' },
        { titulo: 'Estado', render: (p) => (p.estado === 'ANULADO' ? <span className="insignia insignia--rojo">Anulado</span> : <span className="insignia insignia--verde">Registrado</span>) },
      ]} />
    </>
  );
}

export default function PaginaPagos() {
  const [tab, setTab] = useState('pendientes');
  const [n, setN] = useState(0);
  return (
    <>
      <Cabecera titulo="Pagos y cobros" subtitulo="Cuentas por cobrar y registro de pagos en CUP o USD" />
      <Pestanas activa={tab} onCambio={setTab} opciones={[{ clave: 'pendientes', titulo: 'Cuentas por cobrar' }, { clave: 'historial', titulo: 'Pagos registrados' }]} />
      {tab === 'pendientes' ? <Pendientes recargarPadre={() => setN(n + 1)} /> : <Historial clave={n} />}
    </>
  );
}
