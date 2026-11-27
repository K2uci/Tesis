'use client';
import { useState } from 'react';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano, Insignia, Modal, Tabla } from '@/componentes/ui';
import { api, dinero, fecha, useDatos, ESTADO_PEDIDO, ESTADO_COBRO, ESTADO_COTIZACION } from '@/lib/cliente';
import Link from 'next/link';

function Historial({ id, onCerrar }) {
  const { datos: h } = useDatos(`/clientes/${id}/historial`);
  return (
    <Modal titulo={`Historial de ${h?.cliente?.nombre || '…'}`} ancho onCerrar={onCerrar}>
      {!h ? 'Cargando…' : (
        <>
          <h3>Pedidos ({h.pedidos.length})</h3>
          <Tabla compacta columnas={[
            { titulo: 'Número', render: (p) => <Link href={`/pedidos/${p.id}`}>{p.numero}</Link> }, { titulo: 'Fecha', render: (p) => fecha(p.fecha) },
            { titulo: 'Estado', render: (p) => <Insignia valor={p.estado} mapa={ESTADO_PEDIDO} /> }, { titulo: 'Total', num: true, render: (p) => dinero(p.total, p.moneda) },
          ]} filas={h.pedidos} />
          <h3 className="mt">Cotizaciones ({h.cotizaciones.length})</h3>
          <Tabla compacta columnas={[
            { titulo: 'Número', render: (p) => <Link href={`/cotizaciones/${p.id}`}>{p.numero}</Link> }, { titulo: 'Fecha', render: (p) => fecha(p.fecha) },
            { titulo: 'Estado', render: (p) => <Insignia valor={p.estado} mapa={ESTADO_COTIZACION} /> }, { titulo: 'Total', num: true, render: (p) => dinero(p.total, p.moneda) },
          ]} filas={h.cotizaciones} />
          <h3 className="mt">Facturas ({h.facturas.length})</h3>
          <Tabla compacta columnas={[
            { titulo: 'Número', render: (f) => <Link href={`/facturas/${f.id}`}>{f.numero}</Link> }, { titulo: 'Fecha', render: (f) => fecha(f.fecha) },
            { titulo: 'Estado', render: (f) => (f.estado === 'ANULADA' ? <span className="insignia insignia--rojo">Anulada</span> : <Insignia valor={f.estadoCobro} mapa={ESTADO_COBRO} />) }, { titulo: 'Total', num: true, render: (f) => dinero(f.total, f.moneda) },
          ]} filas={h.facturas} />
          <h3 className="mt">Pagos ({h.pagos.length})</h3>
          <Tabla compacta columnas={[
            { titulo: 'Fecha', render: (p) => fecha(p.fecha) }, { titulo: 'Factura', render: (p) => p.factura.numero }, { titulo: 'Método', render: (p) => p.metodoPago.nombre },
            { titulo: 'Importe', num: true, render: (p) => dinero(p.importe, p.moneda) }, { titulo: 'Estado', render: (p) => p.estado === 'ANULADO' ? 'Anulado' : 'Registrado' },
          ]} filas={h.pagos} />
        </>
      )}
    </Modal>
  );
}

export default function PaginaClientes() {
  const [ver, setVer] = useState(null);
  return (
    <>
      <CrudPagina
        titulo="Clientes" subtitulo="Clientes mayoristas y su gestor de ventas asignado" ruta="/clientes" permisoGestion="clientes.gestionar" nombreItem="cliente"
        extraFiltros={(extra, set) => (
          <div className="campo"><label className="campo__etiqueta" htmlFor="f-gestor">Gestor</label>
            <GestorSelect valor={extra.gestorId || ''} onChange={(v) => set({ ...extra, gestorId: v })} /></div>
        )}
        columnas={[
          { titulo: 'Nombre / razón social', clave: 'nombre' }, { titulo: 'Identificación', clave: 'identificacion' }, { titulo: 'Teléfono', clave: 'telefono' },
          { titulo: 'Gestor', render: (c) => c.gestor?.nombre || '—' }, { titulo: 'Estado', render: (c) => <Booleano valor={c.activo} /> },
        ]}
        campos={[
          { clave: 'nombre', etiqueta: 'Nombre o razón social', requerido: true, ancho: true },
          { clave: 'identificacion', etiqueta: 'Identificación (CI / NIT)', requerido: true },
          { clave: 'telefono', etiqueta: 'Teléfono' },
          { clave: 'correo', etiqueta: 'Correo electrónico', tipo: 'email' },
          { clave: 'gestorId', etiqueta: 'Gestor de ventas', tipo: 'select', opcionesUrl: '/gestores' },
          { clave: 'direccion', etiqueta: 'Dirección', tipo: 'textarea' },
        ]}
        acciones={(c) => <button type="button" className="boton boton--secundario boton--chico" onClick={() => setVer(c.id)}>Historial</button>}
      />
      {ver && <Historial id={ver} onCerrar={() => setVer(null)} />}
    </>
  );
}

function GestorSelect({ valor, onChange }) {
  const { datos } = useDatos('/gestores', []);
  return (
    <select id="f-gestor" value={valor} onChange={(e) => onChange(e.target.value)}>
      <option value="">Todos</option>
      {datos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
    </select>
  );
}
