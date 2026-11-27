'use client';
import { useState } from 'react';
import { Cabecera, Campo, Errores, Modal, Pestanas, Tabla } from '@/componentes/ui';
import { consulta, fechaHora, useDatos } from '@/lib/cliente';

export default function PaginaAuditoria() {
  const [tab, setTab] = useState('modificaciones');
  const [f, setF] = useState({ usuarioId: '', entidadId: '', accion: '', desde: '', hasta: '' });
  const [ver, setVer] = useState(null);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const filtro = tab === 'modificaciones' ? { ...f, entidades: 'pedidos,facturas,pagos,inventario', accion: f.accion || '' } : f;
  const { datos, cargando, error } = useDatos('/auditoria' + consulta({ ...filtro, limite: 300 }), []);
  const { datos: usuarios } = useDatos('/usuarios', []);

  return (
    <>
      <Cabecera titulo="Auditoría" subtitulo="Registro de operaciones de los usuarios y cambios sobre pedidos, facturas, pagos e inventario" />
      <Pestanas activa={tab} onCambio={setTab} opciones={[{ clave: 'modificaciones', titulo: 'Historial de modificaciones' }, { clave: 'actividad', titulo: 'Actividad de usuarios' }]} />
      <div className="filtros">
        <Campo etiqueta="Usuario" tipo="select" valor={f.usuarioId} onChange={set('usuarioId')} opciones={usuarios.map((u) => ({ valor: u.id, etiqueta: u.nombre }))} />
        {tab === 'modificaciones' && <Campo etiqueta="N.º de registro" valor={f.entidadId} onChange={set('entidadId')} placeholder="ID del pedido, factura…" />}
        <Campo etiqueta="Acción contiene" valor={f.accion} onChange={set('accion')} placeholder="p. ej. anular" />
        <Campo etiqueta="Desde" tipo="fecha" valor={f.desde} onChange={set('desde')} />
        <Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta} onChange={set('hasta')} />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Fecha', render: (a) => fechaHora(a.fecha) }, { titulo: 'Usuario', render: (a) => a.usuario?.nombre || '—' }, { titulo: 'Acción', clave: 'accion' },
        { titulo: 'Entidad', clave: 'entidad' }, { titulo: 'Registro', render: (a) => a.entidadId || '—' },
        { titulo: '', acciones: true, render: (a) => a.detalle && <button type="button" className="boton boton--secundario boton--chico" onClick={() => setVer(a)}>Detalle</button> },
      ]} />
      {ver && (
        <Modal titulo="Detalle de la operación" onCerrar={() => setVer(null)}>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.8rem', background: 'var(--verde-fondo)', padding: '.8rem', borderRadius: 8 }}>{JSON.stringify(ver.detalle, null, 2)}</pre>
        </Modal>
      )}
    </>
  );
}
