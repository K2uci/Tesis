'use client';
import { useMemo, useState } from 'react';
import { calcularLinea, calcularTotales } from '@/lib/calculos';
import { dinero } from '@/lib/cliente';
import { Totales } from '@/componentes/ui';

/** Editor de productos y cantidades para pedidos y cotizaciones (RF58-RF62). */
export default function EditorLineas({ lineas, setLineas, productos, moneda, puedeDescontar, descuentoPct, setDescuentoPct }) {
  const [busca, setBusca] = useState('');
  const porId = useMemo(() => Object.fromEntries((productos || []).map((p) => [p.id, p])), [productos]);
  const precio = (l) => l.precioUnitario ?? Number(moneda === 'USD' ? porId[l.productoId]?.precioUSD : porId[l.productoId]?.precioCUP) ?? 0;

  const candidatos = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const usados = new Set(lineas.map((l) => l.productoId));
    return (productos || []).filter((p) => !usados.has(p.id) && (!t || p.nombre.toLowerCase().includes(t) || p.codigo.toLowerCase().includes(t))).slice(0, 30);
  }, [productos, busca, lineas]);

  const calculo = lineas.map((l) => ({ cantidad: Number(l.cantidad) || 0, precioUnitario: precio(l), descuentoPct: Number(l.descuentoPct) || 0 }));
  const totales = calcularTotales(calculo, Number(descuentoPct) || 0);

  const cambiar = (i, parche) => setLineas(lineas.map((l, k) => (k === i ? { ...l, ...parche } : l)));

  return (
    <div>
      <div className="campo">
        <label className="campo__etiqueta" htmlFor="buscar-prod">Agregar producto</label>
        <input id="buscar-prod" type="search" placeholder="Buscar por nombre o código…" value={busca} onChange={(e) => setBusca(e.target.value)} list="lista-productos" autoComplete="off"
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          onInput={(e) => {
            const p = (productos || []).find((x) => `${x.codigo} — ${x.nombre}` === e.target.value);
            if (p && !lineas.some((l) => l.productoId === p.id)) { setLineas([...lineas, { productoId: p.id, cantidad: 1, descuentoPct: 0 }]); setBusca(''); }
          }} />
        <datalist id="lista-productos">
          {candidatos.map((p) => <option key={p.id} value={`${p.codigo} — ${p.nombre}`} />)}
        </datalist>
        <span className="campo__ayuda">Elija un producto de la lista para agregarlo al documento.</span>
      </div>

      <div className="tabla-envoltura">
        <table className="tabla tabla--compacta">
          <thead>
            <tr><th>Producto</th><th className="tabla__num">Precio</th><th className="tabla__num">Cant.</th>{puedeDescontar && <th className="tabla__num">Desc. %</th>}<th className="tabla__num">Subtotal</th><th /></tr>
          </thead>
          <tbody>
            {lineas.length === 0 && <tr><td colSpan={6} className="tabla__vacia">Aún no hay productos</td></tr>}
            {lineas.map((l, i) => {
              const p = porId[l.productoId];
              const stock = p?.stockDisponible;
              const exceso = stock != null && Number(l.cantidad) > stock;
              return (
                <tr key={l.productoId}>
                  <td>
                    <strong>{p?.nombre || l.nombre || `Producto ${l.productoId}`}</strong>
                    <div className="texto-suave" style={{ fontSize: '.75rem' }}>{p?.codigo}{stock != null && ` · disponible: ${stock}`}</div>
                    {exceso && <div style={{ color: 'var(--rojo)', fontSize: '.75rem' }}>Supera la existencia disponible</div>}
                  </td>
                  <td className="tabla__num">{dinero(precio(l), moneda)}</td>
                  <td className="tabla__num"><input aria-label="Cantidad" type="number" min="1" step="1" style={{ width: 80 }} value={l.cantidad} onChange={(e) => cambiar(i, { cantidad: e.target.value })} className="entrada" /></td>
                  {puedeDescontar && <td className="tabla__num"><input aria-label="Descuento" type="number" min="0" max="100" step="any" style={{ width: 70 }} value={l.descuentoPct} onChange={(e) => cambiar(i, { descuentoPct: e.target.value })} className="entrada" /></td>}
                  <td className="tabla__num">{dinero(calcularLinea(calculo[i]), moneda)}</td>
                  <td className="tabla__acciones"><button type="button" className="boton boton--secundario boton--chico" onClick={() => setLineas(lineas.filter((_, k) => k !== i))} aria-label="Quitar producto">Quitar</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt" style={{ display: 'flex', gap: '1rem', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {puedeDescontar ? (
          <div className="campo" style={{ maxWidth: 200 }}>
            <label className="campo__etiqueta" htmlFor="desc-global">Descuento general (%)</label>
            <input id="desc-global" type="number" min="0" max="100" step="any" className="entrada" value={descuentoPct} onChange={(e) => setDescuentoPct(e.target.value)} />
          </div>
        ) : <span />}
        <Totales {...totales} moneda={moneda} />
      </div>
    </div>
  );
}
