'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, aInputFecha, avisar, useDatos } from '@/lib/cliente';
import { Cabecera, Campo, Errores, usePuede } from '@/componentes/ui';
import EditorLineas from '@/componentes/EditorLineas';

/** Formulario para registrar o modificar un pedido o una cotización. */
export default function FormularioDocumento({ tipo, id }) {
  const esPedido = tipo === 'pedido';
  const base = esPedido ? '/pedidos' : '/cotizaciones';
  const router = useRouter();
  const puedeDescontar = usePuede('descuentos.aplicar');
  const { datos: clientes } = useDatos('/clientes?activo=true', []);
  const { datos: productos } = useDatos('/productos/precios', []);
  const { datos: gestores } = useDatos('/gestores', []);
  const { datos: doc } = useDatos(id ? `${base}/${id}` : null);

  const [f, setF] = useState({ clienteId: '', moneda: 'CUP', gestorId: '', observaciones: '', condiciones: '', direccionEntrega: '', fechaPrevistaEntrega: '', responsableEntrega: '', vigenteHasta: '' });
  const [lineas, setLineas] = useState([]);
  const [descuentoPct, setDescuentoPct] = useState(0);
  const [error, setError] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!doc) return;
    setF({
      clienteId: doc.clienteId, moneda: doc.moneda, gestorId: doc.gestorId || '', observaciones: doc.observaciones || '', condiciones: doc.condiciones || '',
      direccionEntrega: doc.direccionEntrega || '', fechaPrevistaEntrega: aInputFecha(doc.fechaPrevistaEntrega), responsableEntrega: doc.responsableEntrega || '', vigenteHasta: aInputFecha(doc.vigenteHasta),
    });
    setDescuentoPct(Number(doc.descuentoPct || 0));
    setLineas(doc.detalles.map((d) => ({ productoId: d.productoId, cantidad: d.cantidad, descuentoPct: Number(d.descuentoPct), precioUnitario: Number(d.precioUnitario), nombre: d.producto.nombre })));
  }, [doc]);

  // En un documento existente la moneda no se cambia (los precios ya están fijados).
  const bloqueaMoneda = Boolean(id);

  async function guardar(e) {
    e.preventDefault();
    setError(null);
    if (!lineas.length) return setError('Agregue al menos un producto');
    setOcupado(true);
    const cuerpo = {
      ...f, clienteId: Number(f.clienteId), descuentoPct: Number(descuentoPct) || 0,
      detalles: lineas.map((l) => ({ productoId: l.productoId, cantidad: Number(l.cantidad), descuentoPct: Number(l.descuentoPct) || 0 })),
    };
    if (!esPedido) { delete cuerpo.gestorId; delete cuerpo.condiciones; delete cuerpo.direccionEntrega; delete cuerpo.fechaPrevistaEntrega; delete cuerpo.responsableEntrega; }
    else { delete cuerpo.vigenteHasta; if (!cuerpo.gestorId) delete cuerpo.gestorId; }
    try {
      const r = await api(id ? `${base}/${id}` : base, { method: id ? 'PUT' : 'POST', body: cuerpo });
      avisar(`${esPedido ? 'Pedido' : 'Cotización'} guardado`);
      router.push(`${base}/${r.id}`);
    } catch (err) { setError(err.message); setOcupado(false); }
  }

  return (
    <form onSubmit={guardar}>
      <Cabecera titulo={`${id ? 'Modificar' : 'Nueva'} ${esPedido ? 'pedido' : 'cotización'}`}>
        <button type="button" className="boton boton--secundario" onClick={() => router.back()}>Cancelar</button>
        <button type="submit" className="boton" disabled={ocupado}>Guardar</button>
      </Cabecera>
      <Errores error={error} />
      <div className="tarjeta">
        <h2 className="tarjeta__titulo">Datos generales</h2>
        <div className="rejilla">
          <Campo etiqueta="Cliente" tipo="select" valor={f.clienteId} onChange={set('clienteId')} requerido disabled={Boolean(id && esPedido)}
            opciones={clientes.map((c) => ({ valor: c.id, etiqueta: `${c.nombre} (${c.identificacion})` }))} />
          <Campo etiqueta="Moneda" tipo="select" valor={f.moneda} onChange={set('moneda')} disabled={bloqueaMoneda} requerido opciones={[{ valor: 'CUP', etiqueta: 'CUP — Peso cubano' }, { valor: 'USD', etiqueta: 'USD — Dólar' }]} ayuda={bloqueaMoneda ? 'La moneda no puede cambiarse en un documento existente' : undefined} />
          {esPedido ? (
            <>
              <Campo etiqueta="Gestor de ventas responsable" tipo="select" valor={f.gestorId} onChange={set('gestorId')} opciones={gestores.map((g) => ({ valor: g.id, etiqueta: g.nombre }))} ayuda="Por defecto, el usuario que registra el pedido" />
              <Campo etiqueta="Fecha prevista de entrega" tipo="fecha" valor={f.fechaPrevistaEntrega} onChange={set('fechaPrevistaEntrega')} />
              <Campo etiqueta="Dirección de entrega" valor={f.direccionEntrega} onChange={set('direccionEntrega')} ayuda="Si se deja vacía se usa la dirección del cliente" />
              <Campo etiqueta="Responsable de la entrega" valor={f.responsableEntrega} onChange={set('responsableEntrega')} />
              <Campo etiqueta="Condiciones de la operación" tipo="textarea" valor={f.condiciones} onChange={set('condiciones')} />
            </>
          ) : (
            <Campo etiqueta="Vigente hasta" tipo="fecha" valor={f.vigenteHasta} onChange={set('vigenteHasta')} />
          )}
          <Campo etiqueta="Observaciones" tipo="textarea" valor={f.observaciones} onChange={set('observaciones')} />
        </div>
      </div>
      <div className="tarjeta">
        <h2 className="tarjeta__titulo">Productos</h2>
        <EditorLineas lineas={lineas} setLineas={setLineas} productos={productos} moneda={f.moneda} puedeDescontar={puedeDescontar} descuentoPct={descuentoPct} setDescuentoPct={setDescuentoPct} />
      </div>
    </form>
  );
}
