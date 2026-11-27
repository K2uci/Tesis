'use client';
import { useState } from 'react';
import { Cabecera, Campo, Errores, Modal, Tabla, usePuede } from '@/componentes/ui';
import { api, aInputFecha, avisar, fecha, useDatos } from '@/lib/cliente';

function Nueva({ onCerrar, onHecho }) {
  const { datos: proveedores } = useDatos('/proveedores?activo=true', []);
  const { datos: almacenes } = useDatos('/almacenes?activo=true', []);
  const { datos: productos } = useDatos('/productos', []);
  const [v, setV] = useState({ proveedorId: '', almacenId: '', fecha: aInputFecha(new Date()), observaciones: '' });
  const [lineas, setLineas] = useState([{ productoId: '', cantidad: '', lote: '', vencimiento: '' }]);
  const [error, setError] = useState(null);
  const set = (k) => (x) => setV((a) => ({ ...a, [k]: x }));
  const cambiar = (i, k, x) => setLineas(lineas.map((l, j) => (j === i ? { ...l, [k]: x } : l)));

  async function enviar(e) {
    e.preventDefault(); setError(null);
    try {
      await api('/inventario/recepciones', { method: 'POST', body: {
        proveedorId: Number(v.proveedorId), almacenId: Number(v.almacenId), fecha: v.fecha, observaciones: v.observaciones,
        detalles: lineas.filter((l) => l.productoId).map((l) => ({ productoId: Number(l.productoId), cantidad: Number(l.cantidad), lote: l.lote, vencimiento: l.vencimiento })),
      } });
      avisar('Recepción registrada: existencias actualizadas'); onHecho();
    } catch (err) { setError(err.message); }
  }

  return (
    <Modal titulo="Registrar recepción de mercancías" ancho onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-rec" className="boton">Registrar recepción</button>
    </>}>
      <form id="form-rec" onSubmit={enviar}>
        <Errores error={error} />
        <div className="rejilla rejilla--3">
          <Campo etiqueta="Proveedor" tipo="select" valor={v.proveedorId} onChange={set('proveedorId')} requerido opciones={proveedores.map((p) => ({ valor: p.id, etiqueta: p.nombre }))} />
          <Campo etiqueta="Almacén de destino" tipo="select" valor={v.almacenId} onChange={set('almacenId')} requerido opciones={almacenes.map((a) => ({ valor: a.id, etiqueta: a.nombre }))} />
          <Campo etiqueta="Fecha" tipo="fecha" valor={v.fecha} onChange={set('fecha')} />
        </div>
        <Campo etiqueta="Observaciones" valor={v.observaciones} onChange={set('observaciones')} />
        <h3>Productos recibidos</h3>
        {lineas.map((l, i) => {
          const p = productos.find((x) => String(x.id) === String(l.productoId));
          return (
            <div key={i} className="rejilla rejilla--4" style={{ alignItems: 'end' }}>
              <Campo etiqueta="Producto" tipo="select" valor={l.productoId} onChange={(x) => cambiar(i, 'productoId', x)} opciones={productos.map((x) => ({ valor: x.id, etiqueta: `${x.codigo} — ${x.nombre}` }))} />
              <Campo etiqueta="Cantidad" tipo="numero" step="1" min="1" valor={l.cantidad} onChange={(x) => cambiar(i, 'cantidad', x)} />
              <Campo etiqueta={`Lote${p?.requiereLote ? ' *' : ''}`} valor={l.lote} onChange={(x) => cambiar(i, 'lote', x)} />
              <Campo etiqueta={`Vencimiento${p?.requiereLote ? ' *' : ''}`} tipo="fecha" valor={l.vencimiento} onChange={(x) => cambiar(i, 'vencimiento', x)} />
            </div>
          );
        })}
        <button type="button" className="boton boton--secundario boton--chico" onClick={() => setLineas([...lineas, { productoId: '', cantidad: '', lote: '', vencimiento: '' }])}>+ Agregar producto</button>
      </form>
    </Modal>
  );
}

function Detalle({ id, onCerrar }) {
  const { datos: r } = useDatos(`/inventario/recepciones/${id}`);
  return (
    <Modal titulo={`Recepción ${r?.numero || ''}`} onCerrar={onCerrar}>
      {!r ? 'Cargando…' : (
        <>
          <dl className="datos"><dt>Proveedor</dt><dd>{r.proveedor.nombre}</dd><dt>Almacén</dt><dd>{r.almacen.nombre}</dd><dt>Fecha</dt><dd>{fecha(r.fecha)}</dd>{r.observaciones && <><dt>Notas</dt><dd>{r.observaciones}</dd></>}</dl>
          <div className="mt"><Tabla compacta filas={r.detalles} columnas={[
            { titulo: 'Producto', render: (d) => `${d.producto.codigo} — ${d.producto.nombre}` }, { titulo: 'Cantidad', num: true, clave: 'cantidad' }, { titulo: 'Lote', render: (d) => d.lote || '—' }, { titulo: 'Vence', render: (d) => fecha(d.vencimiento) },
          ]} /></div>
        </>
      )}
    </Modal>
  );
}

export default function PaginaRecepciones() {
  const puede = usePuede('inventario.gestionar');
  const { datos, cargando, error, recargar } = useDatos('/inventario/recepciones', []);
  const [nueva, setNueva] = useState(false);
  const [ver, setVer] = useState(null);
  return (
    <>
      <Cabecera titulo="Recepción de mercancías" subtitulo="Entradas de producto desde los proveedores">
        {puede && <button type="button" className="boton" onClick={() => setNueva(true)}>+ Nueva recepción</button>}
      </Cabecera>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Número', render: (r) => <button type="button" className="boton boton--secundario boton--chico" onClick={() => setVer(r.id)}>{r.numero}</button> },
        { titulo: 'Fecha', render: (r) => fecha(r.fecha) }, { titulo: 'Proveedor', render: (r) => r.proveedor.nombre }, { titulo: 'Almacén', render: (r) => r.almacen.nombre }, { titulo: 'Líneas', num: true, render: (r) => r._count.detalles },
      ]} />
      {nueva && <Nueva onCerrar={() => setNueva(false)} onHecho={() => { setNueva(false); recargar(); }} />}
      {ver && <Detalle id={ver} onCerrar={() => setVer(null)} />}
    </>
  );
}
