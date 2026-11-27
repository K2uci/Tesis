'use client';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano } from '@/componentes/ui';
import { api, avisar, dinero, useDatos } from '@/lib/cliente';

function FiltroCategoria({ extra, set }) {
  const { datos } = useDatos('/categorias', []);
  return (
    <div className="campo"><label className="campo__etiqueta" htmlFor="f-cat">Categoría</label>
      <select id="f-cat" value={extra.categoriaId || ''} onChange={(e) => set({ ...extra, categoriaId: e.target.value })}>
        <option value="">Todas</option>{datos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
      </select></div>
  );
}

export default function PaginaProductos() {
  return (
    <CrudPagina
      titulo="Productos" subtitulo="Catálogo con precios en CUP y USD" ruta="/productos" permisoGestion="catalogo.gestionar" nombreItem="producto"
      extraFiltros={(extra, set) => <FiltroCategoria extra={extra} set={set} />}
      columnas={[
        { titulo: 'Código', clave: 'codigo' }, { titulo: 'Producto', clave: 'nombre' }, { titulo: 'Categoría', render: (p) => p.categoria?.nombre },
        { titulo: 'Precio CUP', num: true, render: (p) => dinero(p.precioCUP) }, { titulo: 'Precio USD', num: true, render: (p) => dinero(p.precioUSD) },
        { titulo: 'Stock disp.', num: true, render: (p) => <span style={{ color: p.existenciaMinima > 0 && p.stockTotal < p.existenciaMinima ? 'var(--rojo)' : undefined }}>{p.stockDisponible}</span> },
        { titulo: 'Venta', render: (p) => <Booleano valor={p.disponible} si="Disponible" no="No disponible" /> },
      ]}
      campos={[
        { clave: 'codigo', etiqueta: 'Código', requerido: true },
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
        { clave: 'categoriaId', etiqueta: 'Categoría', tipo: 'select', opcionesUrl: '/categorias?activo=true', requerido: true },
        { clave: 'unidad', etiqueta: 'Unidad de venta', valorInicial: 'unidad' },
        { clave: 'precioCUP', etiqueta: 'Precio de venta (CUP)', tipo: 'numero', requerido: true, step: '0.01', valorInicial: 0 },
        { clave: 'precioUSD', etiqueta: 'Precio de venta (USD)', tipo: 'numero', requerido: true, step: '0.01', valorInicial: 0 },
        { clave: 'existenciaMinima', etiqueta: 'Existencia mínima', tipo: 'numero', step: '1', valorInicial: 0 },
        { clave: 'imagen', etiqueta: 'URL de imagen', tipo: 'texto' },
        { clave: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
        { clave: 'requiereLote', etiqueta: 'Requiere lote y fecha de vencimiento (perecedero)', tipo: 'checkbox', valorInicial: false, ancho: true },
        { clave: 'disponible', etiqueta: 'Disponible para la venta', tipo: 'checkbox', valorInicial: true, ancho: true },
      ]}
      preparar={(c) => ({ ...c, precioCUP: Number(c.precioCUP), precioUSD: Number(c.precioUSD), existenciaMinima: Number(c.existenciaMinima || 0) })}
      acciones={(p, recargar) => p.activo && (
        <button type="button" className="boton boton--secundario boton--chico" onClick={async () => {
          try { await api(`/productos/${p.id}/disponibilidad`, { method: 'PATCH', body: { disponible: !p.disponible } }); avisar('Disponibilidad actualizada'); recargar(); } catch (e) { avisar(e.message, 'error'); }
        }}>{p.disponible ? 'Deshabilitar' : 'Habilitar'}</button>
      )}
    />
  );
}
