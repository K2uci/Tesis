'use client';
import { useState } from 'react';
import { Cabecera, Campo, Errores, Modal, Pestanas, Tabla, usePuede } from '@/componentes/ui';
import { api, avisar, consulta, fecha, fechaHora, useDatos, MOTIVOS_SALIDA } from '@/lib/cliente';

function MovimientoModal({ tipo, existencia, onCerrar, onHecho }) {
  const { datos: productos } = useDatos('/productos', []);
  const { datos: almacenes } = useDatos('/almacenes?activo=true', []);
  const [v, setV] = useState({ productoId: existencia?.productoId || '', almacenId: existencia?.almacenId || '', cantidad: '', nuevaCantidad: existencia?.cantidad ?? '', motivo: tipo === 'salida' ? 'VENTA' : '', lote: '', vencimiento: '', observacion: '' });
  const [error, setError] = useState(null);
  const set = (k) => (x) => setV((a) => ({ ...a, [k]: x }));
  const prod = productos.find((p) => String(p.id) === String(v.productoId));
  const titulos = { entrada: 'Registrar entrada de mercancía', salida: 'Registrar salida de mercancía', ajuste: 'Ajustar existencia', nueva: 'Añadir existencia de un producto' };

  async function enviar(e) {
    e.preventDefault(); setError(null);
    const base = { productoId: Number(v.productoId), almacenId: Number(v.almacenId) };
    try {
      if (tipo === 'entrada') await api('/inventario/entradas', { method: 'POST', body: { ...base, cantidad: Number(v.cantidad), motivo: v.motivo, lote: v.lote, vencimiento: v.vencimiento } });
      if (tipo === 'nueva') await api('/inventario/existencias', { method: 'POST', body: { ...base, cantidad: Number(v.cantidad || 0), lote: v.lote, vencimiento: v.vencimiento } });
      if (tipo === 'salida') await api('/inventario/salidas', { method: 'POST', body: { ...base, cantidad: Number(v.cantidad), motivo: v.motivo, observacion: v.observacion } });
      if (tipo === 'ajuste') await api('/inventario/ajustes', { method: 'POST', body: { ...base, nuevaCantidad: Number(v.nuevaCantidad), motivo: v.motivo } });
      avisar('Movimiento registrado'); onHecho();
    } catch (err) { setError(err.message); }
  }

  return (
    <Modal titulo={titulos[tipo]} onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-mov" className="boton">Registrar</button>
    </>}>
      <form id="form-mov" onSubmit={enviar}>
        <Errores error={error} />
        <Campo etiqueta="Producto" tipo="select" valor={v.productoId} onChange={set('productoId')} requerido disabled={Boolean(existencia)} opciones={productos.map((p) => ({ valor: p.id, etiqueta: `${p.codigo} — ${p.nombre}` }))} />
        <Campo etiqueta="Almacén" tipo="select" valor={v.almacenId} onChange={set('almacenId')} requerido disabled={Boolean(existencia)} opciones={almacenes.map((a) => ({ valor: a.id, etiqueta: a.nombre }))} />
        {tipo === 'ajuste' ? (
          <>
            <Campo etiqueta="Nueva cantidad en existencia" tipo="numero" step="1" min="0" valor={v.nuevaCantidad} onChange={set('nuevaCantidad')} requerido />
            <Campo etiqueta="Justificación del ajuste" tipo="textarea" valor={v.motivo} onChange={set('motivo')} requerido />
          </>
        ) : (
          <>
            <Campo etiqueta={tipo === 'nueva' ? 'Cantidad inicial' : 'Cantidad'} tipo="numero" step="1" min={tipo === 'nueva' ? 0 : 1} valor={v.cantidad} onChange={set('cantidad')} requerido={tipo !== 'nueva'} />
            {tipo === 'salida' && (
              <>
                <Campo etiqueta="Motivo" tipo="select" valor={v.motivo} onChange={set('motivo')} requerido opciones={Object.entries(MOTIVOS_SALIDA).map(([valor, etiqueta]) => ({ valor, etiqueta }))} />
                <Campo etiqueta="Observación" valor={v.observacion} onChange={set('observacion')} />
              </>
            )}
            {tipo === 'entrada' && <Campo etiqueta="Motivo / referencia" valor={v.motivo} onChange={set('motivo')} />}
            {tipo !== 'salida' && (
              <div className="rejilla">
                <Campo etiqueta={`Lote${prod?.requiereLote ? ' *' : ''}`} valor={v.lote} onChange={set('lote')} requerido={prod?.requiereLote} />
                <Campo etiqueta={`Vencimiento${prod?.requiereLote ? ' *' : ''}`} tipo="fecha" valor={v.vencimiento} onChange={set('vencimiento')} requerido={prod?.requiereLote} />
              </div>
            )}
          </>
        )}
      </form>
    </Modal>
  );
}

function Existencias({ gestiona }) {
  const [q, setQ] = useState('');
  const [almacenId, setAlmacenId] = useState('');
  const { datos, cargando, error, recargar } = useDatos('/inventario/existencias' + consulta({ q, almacenId }), []);
  const { datos: almacenes } = useDatos('/almacenes', []);
  const [dlg, setDlg] = useState(null);
  const hecho = () => { setDlg(null); recargar(); };

  async function quitar(x) {
    if (!window.confirm('¿Eliminar este registro de existencia (sin cantidad)?')) return;
    try { await api(`/inventario/existencias/${x.id}`, { method: 'DELETE' }); avisar('Registro eliminado'); recargar(); } catch (e) { avisar(e.message, 'error'); }
  }
  async function minimo(x) {
    const v = window.prompt(`Existencia mínima de "${x.producto.nombre}":`, x.producto.existenciaMinima);
    if (v === null) return;
    try { await api(`/inventario/minimos/${x.productoId}`, { method: 'PUT', body: { existenciaMinima: Number(v) } }); avisar('Mínimo actualizado'); recargar(); } catch (e) { avisar(e.message, 'error'); }
  }

  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Buscar" valor={q} onChange={setQ} placeholder="Producto o código…" />
        <Campo etiqueta="Almacén" tipo="select" valor={almacenId} onChange={setAlmacenId} opciones={almacenes.map((a) => ({ valor: a.id, etiqueta: a.nombre }))} />
        {gestiona && (
          <div className="pagina__acciones" style={{ marginLeft: 'auto' }}>
            <button type="button" className="boton" onClick={() => setDlg({ tipo: 'entrada' })}>+ Entrada</button>
            <button type="button" className="boton boton--secundario" onClick={() => setDlg({ tipo: 'salida' })}>− Salida</button>
            <button type="button" className="boton boton--secundario" onClick={() => setDlg({ tipo: 'nueva' })}>Nuevo registro</button>
          </div>
        )}
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Código', render: (x) => x.producto.codigo }, { titulo: 'Producto', render: (x) => x.producto.nombre }, { titulo: 'Almacén', render: (x) => x.almacen.nombre },
        { titulo: 'Existencia', num: true, render: (x) => <strong style={{ color: x.cantidad < x.producto.existenciaMinima ? 'var(--rojo)' : undefined }}>{x.cantidad}</strong> },
        { titulo: 'Reservada', num: true, clave: 'reservada' }, { titulo: 'Libre', num: true, render: (x) => x.cantidad - x.reservada }, { titulo: 'Mínimo', num: true, render: (x) => x.producto.existenciaMinima },
        { titulo: '', acciones: true, render: (x) => gestiona && (
          <>
            <button type="button" className="boton boton--secundario boton--chico" onClick={() => setDlg({ tipo: 'ajuste', existencia: x })}>Ajustar</button>{' '}
            <button type="button" className="boton boton--secundario boton--chico" onClick={() => minimo(x)}>Mínimo</button>{' '}
            {x.cantidad === 0 && x.reservada === 0 && <button type="button" className="boton boton--secundario boton--chico" onClick={() => quitar(x)}>Eliminar</button>}
          </>
        ) },
      ]} />
      {dlg && <MovimientoModal tipo={dlg.tipo} existencia={dlg.existencia} onCerrar={() => setDlg(null)} onHecho={hecho} />}
    </>
  );
}

function Movimientos() {
  const [f, setF] = useState({ tipo: '', desde: '', hasta: '', almacenId: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const { datos, cargando, error } = useDatos('/inventario/movimientos' + consulta(f), []);
  const { datos: almacenes } = useDatos('/almacenes', []);
  const tipos = { ENTRADA: 'insignia--verde', SALIDA: 'insignia--rojo', AJUSTE: 'insignia--ambar' };
  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Tipo" tipo="select" valor={f.tipo} onChange={set('tipo')} opciones={['ENTRADA', 'SALIDA', 'AJUSTE'].map((t) => ({ valor: t, etiqueta: t.charAt(0) + t.slice(1).toLowerCase() }))} />
        <Campo etiqueta="Almacén" tipo="select" valor={f.almacenId} onChange={set('almacenId')} opciones={almacenes.map((a) => ({ valor: a.id, etiqueta: a.nombre }))} />
        <Campo etiqueta="Desde" tipo="fecha" valor={f.desde} onChange={set('desde')} />
        <Campo etiqueta="Hasta" tipo="fecha" valor={f.hasta} onChange={set('hasta')} />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Fecha', render: (m) => fechaHora(m.fecha) }, { titulo: 'Tipo', render: (m) => <span className={`insignia ${tipos[m.tipo]}`}>{m.tipo}</span> },
        { titulo: 'Producto', render: (m) => `${m.producto.codigo} — ${m.producto.nombre}` }, { titulo: 'Almacén', render: (m) => m.almacen.nombre },
        { titulo: 'Cantidad', num: true, render: (m) => (m.cantidad > 0 && m.tipo === 'AJUSTE' ? `+${m.cantidad}` : m.cantidad) }, { titulo: 'Saldo', num: true, clave: 'saldo' },
        { titulo: 'Motivo', render: (m) => m.motivo || '—' }, { titulo: 'Referencia', render: (m) => m.referencia || '—' },
      ]} />
    </>
  );
}

function Lotes() {
  const [dias, setDias] = useState('');
  const { datos, cargando, error } = useDatos('/inventario/lotes' + consulta({ porVencerDias: dias }), []);
  return (
    <>
      <div className="filtros">
        <Campo etiqueta="Vencen en los próximos (días)" tipo="numero" min="1" valor={dias} onChange={setDias} placeholder="Todos" />
      </div>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Producto', render: (l) => `${l.producto.codigo} — ${l.producto.nombre}` }, { titulo: 'Almacén', render: (l) => l.almacen.nombre }, { titulo: 'Lote', clave: 'codigo' },
        { titulo: 'Cantidad', num: true, clave: 'cantidad' }, { titulo: 'Vencimiento', render: (l) => fecha(l.vencimiento) },
        { titulo: 'Estado', render: (l) => (l.vencido ? <span className="insignia insignia--rojo">Vencido</span> : l.diasParaVencer != null && l.diasParaVencer <= 30 ? <span className="insignia insignia--ambar">Vence en {l.diasParaVencer} d</span> : <span className="insignia insignia--verde">Vigente</span>) },
      ]} />
    </>
  );
}

function Bajo() {
  const { datos, cargando, error } = useDatos('/inventario/bajo', []);
  return (
    <>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} vacio="Ningún producto está por debajo de su existencia mínima" columnas={[
        { titulo: 'Código', clave: 'codigo' }, { titulo: 'Producto', clave: 'nombre' }, { titulo: 'Categoría', clave: 'categoria' },
        { titulo: 'Existencia', num: true, render: (p) => <strong style={{ color: 'var(--rojo)' }}>{p.stockTotal}</strong> }, { titulo: 'Mínimo', num: true, clave: 'existenciaMinima' }, { titulo: 'Faltante', num: true, clave: 'faltante' },
      ]} />
    </>
  );
}

export default function PaginaInventario() {
  const gestiona = usePuede('inventario.gestionar');
  const [tab, setTab] = useState('existencias');
  return (
    <>
      <Cabecera titulo="Inventario" subtitulo="Existencias por almacén, movimientos, lotes y alertas de reposición" />
      <Pestanas activa={tab} onCambio={setTab} opciones={[{ clave: 'existencias', titulo: 'Existencias' }, { clave: 'movimientos', titulo: 'Movimientos' }, { clave: 'lotes', titulo: 'Lotes y vencimientos' }, { clave: 'bajo', titulo: 'Bajo inventario' }]} />
      {tab === 'existencias' && <Existencias gestiona={gestiona} />}
      {tab === 'movimientos' && <Movimientos />}
      {tab === 'lotes' && <Lotes />}
      {tab === 'bajo' && <Bajo />}
    </>
  );
}
