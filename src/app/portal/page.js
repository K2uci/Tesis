'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, avisar, consulta, dinero, useDatos } from '@/lib/cliente';
import { calcularLinea, calcularTotales } from '@/lib/calculos';
import { Campo, Errores, Totales } from '@/componentes/ui';

export default function Catalogo() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [moneda, setMoneda] = useState('CUP');
  const [carrito, setCarrito] = useState({}); // productoId -> cantidad
  const [obs, setObs] = useState('');
  const [dir, setDir] = useState('');
  const [error, setError] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const { datos: productos, cargando, error: errCarga } = useDatos('/portal/catalogo' + consulta({ q, categoriaId }), []);
  const { datos: categorias } = useDatos('/portal/categorias', []);
  const { datos: todos } = useDatos('/portal/catalogo', []);

  const porId = useMemo(() => Object.fromEntries(todos.map((p) => [p.id, p])), [todos]);
  const precio = (p) => Number(moneda === 'USD' ? p.precioUSD : p.precioCUP);
  const lineas = Object.entries(carrito).filter(([, c]) => c > 0).map(([id, cantidad]) => ({ productoId: Number(id), cantidad, p: porId[id] })).filter((l) => l.p);
  const totales = calcularTotales(lineas.map((l) => ({ cantidad: l.cantidad, precioUnitario: precio(l.p), descuentoPct: 0 })));

  const poner = (id, c) => setCarrito((x) => ({ ...x, [id]: Math.max(0, Math.min(Number(c) || 0, porId[id]?.stockDisponible ?? 9999)) }));

  async function pedir() {
    setError(null); setOcupado(true);
    try {
      const p = await api('/portal/pedidos', { method: 'POST', body: { moneda, observaciones: obs, direccionEntrega: dir, detalles: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })) } });
      avisar(`Pedido ${p.numero} registrado`);
      router.push(`/portal/pedidos/${p.id}`);
    } catch (e) { setError(e.message); setOcupado(false); }
  }

  return (
    <div className="columnas columnas--2-1" style={{ alignItems: 'start' }}>
      <section>
        <h1>Catálogo de productos</h1>
        <div className="filtros">
          <Campo etiqueta="Buscar" valor={q} onChange={setQ} placeholder="Nombre o código…" />
          <Campo etiqueta="Categoría" tipo="select" valor={categoriaId} onChange={setCategoriaId} opciones={categorias.map((c) => ({ valor: c.id, etiqueta: c.nombre }))} />
          <Campo etiqueta="Ver precios en" tipo="select" valor={moneda} onChange={(v) => setMoneda(v || 'CUP')} opciones={[{ valor: 'CUP', etiqueta: 'CUP' }, { valor: 'USD', etiqueta: 'USD' }]} />
        </div>
        <Errores error={errCarga} />
        {cargando && !productos.length && <p>Cargando…</p>}
        <div className="producto-rejilla">
          {productos.map((p) => (
            <article key={p.id} className="producto">
              <div className="producto__imagen" aria-hidden="true">{p.imagen ? <img src={p.imagen} alt="" /> : '📦'}</div>
              <div className="producto__nombre">{p.nombre}</div>
              <div className="producto__meta">{p.categoria.nombre} · {p.codigo} · por {p.unidad}</div>
              <div className="producto__precio">{dinero(precio(p), moneda)}</div>
              <div className="producto__meta">{p.stockDisponible > 0 ? `Disponible: ${p.stockDisponible}` : 'Agotado'}</div>
              {p.stockDisponible > 0 && (
                <div className="cantidad">
                  <button type="button" className="boton boton--secundario boton--chico" aria-label="Quitar uno" onClick={() => poner(p.id, (carrito[p.id] || 0) - 1)}>−</button>
                  <input aria-label={`Cantidad de ${p.nombre}`} type="number" min="0" value={carrito[p.id] || 0} onChange={(e) => poner(p.id, e.target.value)} />
                  <button type="button" className="boton boton--chico" aria-label="Agregar uno" onClick={() => poner(p.id, (carrito[p.id] || 0) + 1)}>+</button>
                </div>
              )}
            </article>
          ))}
          {!cargando && !productos.length && <p className="texto-suave">No se encontraron productos.</p>}
        </div>
      </section>

      <aside className="tarjeta carrito" aria-label="Resumen del pedido">
        <h2 className="tarjeta__titulo">Su pedido</h2>
        <Errores error={error} />
        {!lineas.length ? <p className="texto-suave">Agregue productos desde el catálogo.</p> : (
          <>
            {lineas.map((l) => (
              <div key={l.productoId} style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem', fontSize: '.88rem', padding: '.25rem 0' }}>
                <span>{l.cantidad} × {l.p.nombre}</span>
                <strong>{dinero(calcularLinea({ cantidad: l.cantidad, precioUnitario: precio(l.p) }), moneda)}</strong>
              </div>
            ))}
            <div className="mt"><Totales {...totales} moneda={moneda} /></div>
            <div className="mt">
              <Campo etiqueta="Dirección de entrega" tipo="textarea" valor={dir} onChange={setDir} ayuda="Opcional; por defecto se usa la dirección registrada" />
              <Campo etiqueta="Observaciones" tipo="textarea" valor={obs} onChange={setObs} />
              <button type="button" className="boton" style={{ width: '100%', justifyContent: 'center' }} disabled={ocupado} onClick={pedir}>Enviar pedido</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
