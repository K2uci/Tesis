'use client';
import { useState } from 'react';
import { Cabecera, Campo, Errores, Tabla } from '@/componentes/ui';
import { consulta, dinero, useDatos } from '@/lib/cliente';

const REPORTES = {
  ventas: { titulo: 'Ventas', filtros: ['fechas', 'cliente', 'gestor', 'producto', 'moneda'] },
  pedidos: { titulo: 'Pedidos', filtros: ['fechas', 'cliente', 'gestor', 'estado', 'moneda'] },
  inventario: { titulo: 'Inventario (existencias, entradas y salidas)', filtros: ['fechas', 'almacen'] },
  facturacion: { titulo: 'Facturación', filtros: ['fechas', 'cliente', 'estadoFactura', 'cobro', 'moneda'] },
  pagos: { titulo: 'Pagos recibidos', filtros: ['fechas', 'cliente', 'metodo', 'moneda'] },
  'ventas-por-gestor': { titulo: 'Ventas por gestor de ventas', filtros: ['fechas'] },
  'productos-mas-vendidos': { titulo: 'Productos más vendidos', filtros: ['fechas'] },
};

export default function PaginaReportes() {
  const [tipo, setTipo] = useState('ventas');
  const [f, setF] = useState({});
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const cfg = REPORTES[tipo];
  const q = consulta(f);
  const { datos: rep, cargando, error } = useDatos(`/reportes/${tipo}${q}`);
  const { datos: clientes } = useDatos('/clientes', []);
  const { datos: gestores } = useDatos('/gestores', []);
  const { datos: productos } = useDatos('/productos', []);
  const { datos: almacenes } = useDatos('/almacenes', []);
  const { datos: metodos } = useDatos('/metodos-pago', []);
  const mon = [{ valor: 'CUP', etiqueta: 'CUP' }, { valor: 'USD', etiqueta: 'USD' }];
  const has = (x) => cfg.filtros.includes(x);

  const exportar = (formato) => `/api/reportes/${tipo}/exportar${consulta({ ...f, formato })}`;

  return (
    <>
      <Cabecera titulo="Reportes y estadísticas" subtitulo="Consulte la actividad comercial y expórtela a PDF o Excel">
        <a className="boton boton--secundario" href={exportar('pdf')} target="_blank" rel="noopener noreferrer">Exportar PDF</a>
        <a className="boton" href={exportar('xlsx')}>Exportar Excel</a>
      </Cabecera>
      <div className="filtros">
        <Campo etiqueta="Reporte" tipo="select" valor={tipo} onChange={(v) => { setTipo(v || 'ventas'); setF({}); }} opciones={Object.entries(REPORTES).map(([valor, r]) => ({ valor, etiqueta: r.titulo }))} />
        {has('fechas') && <><Campo etiqueta="Desde" tipo="fecha" valor={f.desde || ''} onChange={set('desde')} /><Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta || ''} onChange={set('hasta')} /></>}
        {has('cliente') && <Campo etiqueta="Cliente" tipo="select" valor={f.clienteId || ''} onChange={set('clienteId')} opciones={clientes.map((c) => ({ valor: c.id, etiqueta: c.nombre }))} />}
        {has('gestor') && <Campo etiqueta="Gestor" tipo="select" valor={f.gestorId || ''} onChange={set('gestorId')} opciones={gestores.map((g) => ({ valor: g.id, etiqueta: g.nombre }))} />}
        {has('producto') && <Campo etiqueta="Producto" tipo="select" valor={f.productoId || ''} onChange={set('productoId')} opciones={productos.map((p) => ({ valor: p.id, etiqueta: p.nombre }))} />}
        {has('almacen') && <Campo etiqueta="Almacén" tipo="select" valor={f.almacenId || ''} onChange={set('almacenId')} opciones={almacenes.map((a) => ({ valor: a.id, etiqueta: a.nombre }))} />}
        {has('metodo') && <Campo etiqueta="Método de pago" tipo="select" valor={f.metodoPagoId || ''} onChange={set('metodoPagoId')} opciones={metodos.map((m) => ({ valor: m.id, etiqueta: m.nombre }))} />}
        {has('estado') && <Campo etiqueta="Estado" tipo="select" valor={f.estado || ''} onChange={set('estado')} opciones={['PENDIENTE', 'CONFIRMADO', 'EN_PREPARACION', 'DESPACHADO', 'ENTREGADO', 'CANCELADO'].map((v) => ({ valor: v, etiqueta: v.replace('_', ' ').toLowerCase() }))} />}
        {has('estadoFactura') && <Campo etiqueta="Estado de la factura" tipo="select" valor={f.estado || ''} onChange={set('estado')} opciones={[{ valor: 'EMITIDA', etiqueta: 'Emitidas' }, { valor: 'ANULADA', etiqueta: 'Anuladas' }]} />}
        {has('cobro') && <Campo etiqueta="Cobro" tipo="select" valor={f.estadoCobro || ''} onChange={set('estadoCobro')} opciones={[{ valor: 'PENDIENTE', etiqueta: 'Pendientes' }, { valor: 'PARCIAL', etiqueta: 'Parciales' }, { valor: 'PAGADA', etiqueta: 'Pagadas' }]} />}
        {has('moneda') && <Campo etiqueta="Moneda" tipo="select" valor={f.moneda || ''} onChange={set('moneda')} opciones={mon} />}
      </div>
      <Errores error={error} />
      {rep && (
        <>
          <Tabla cargando={cargando} filas={rep.filas} clave="__i" columnas={rep.columnas.map((c) => ({ titulo: c.titulo, num: Boolean(c.tipo), render: (r) => (c.tipo === 'dinero' ? dinero(r[c.clave]) : r[c.clave]) }))} />
          {rep.totales?.length > 0 && (
            <div className="metricas mt">
              {rep.totales.map((t) => <div key={t.etiqueta} className="metrica"><div className="metrica__etiqueta">{t.etiqueta}</div><div className="metrica__valor">{dinero(t.valor)}</div></div>)}
            </div>
          )}
        </>
      )}
    </>
  );
}
