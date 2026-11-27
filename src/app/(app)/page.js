'use client';
import Link from 'next/link';
import { Cabecera, Errores, Insignia, Tabla, usePuede, useUsuario } from '@/componentes/ui';
import { dinero, fecha, useDatos, ESTADO_PEDIDO } from '@/lib/cliente';

function Resumen() {
  const { datos: r, error } = useDatos('/resumen');
  if (error) return <Errores error={error} />;
  if (!r) return <p>Cargando…</p>;
  const e = r.pedidosPorEstado;
  const abiertos = (e.PENDIENTE || 0) + (e.CONFIRMADO || 0) + (e.EN_PREPARACION || 0) + (e.DESPACHADO || 0);
  return (
    <>
      <div className="metricas">
        <div className="metrica"><div className="metrica__etiqueta">Pedidos pendientes</div><div className="metrica__valor">{e.PENDIENTE || 0}</div></div>
        <div className="metrica"><div className="metrica__etiqueta">Pedidos en curso</div><div className="metrica__valor">{abiertos}</div></div>
        <div className="metrica"><div className="metrica__etiqueta">Ventas del mes (CUP)</div><div className="metrica__valor">{dinero(r.ventasMes.CUP)}</div></div>
        <div className="metrica"><div className="metrica__etiqueta">Ventas del mes (USD)</div><div className="metrica__valor">{dinero(r.ventasMes.USD)}</div></div>
        <div className="metrica"><div className="metrica__etiqueta">Por cobrar (CUP)</div><div className="metrica__valor">{dinero(r.porCobrar.CUP)}</div></div>
        <div className="metrica"><div className="metrica__etiqueta">Por cobrar (USD)</div><div className="metrica__valor">{dinero(r.porCobrar.USD)}</div></div>
        <div className="metrica"><div className="metrica__etiqueta">Clientes activos</div><div className="metrica__valor">{r.clientesActivos}</div></div>
        <div className={`metrica ${r.bajoInventario ? 'metrica--alerta' : ''}`}><div className="metrica__etiqueta">Productos bajo inventario</div><div className="metrica__valor">{r.bajoInventario}</div></div>
      </div>
      <div className="columnas">
        <div className="tarjeta">
          <h2 className="tarjeta__titulo">Pedidos recientes</h2>
          <Tabla compacta filas={r.pedidosRecientes} columnas={[
            { titulo: 'Pedido', render: (p) => <Link href={`/pedidos/${p.id}`}>{p.numero}</Link> }, { titulo: 'Cliente', clave: 'cliente' }, { titulo: 'Fecha', render: (p) => fecha(p.fecha) },
            { titulo: 'Estado', render: (p) => <Insignia valor={p.estado} mapa={ESTADO_PEDIDO} /> }, { titulo: 'Total', num: true, render: (p) => dinero(p.total, p.moneda) },
          ]} />
        </div>
        <div>
          {r.productosBajos.length > 0 && (
            <div className="tarjeta">
              <h2 className="tarjeta__titulo">Reposición necesaria</h2>
              <Tabla compacta filas={r.productosBajos} columnas={[{ titulo: 'Producto', clave: 'nombre' }, { titulo: 'Existencia', num: true, clave: 'stockTotal' }, { titulo: 'Mínimo', num: true, clave: 'existenciaMinima' }]} />
            </div>
          )}
          <div className="tarjeta">
            <h2 className="tarjeta__titulo">Productos más vendidos</h2>
            <Tabla compacta filas={r.topProductos} vacio="Aún no hay ventas facturadas" clave="codigo" columnas={[{ titulo: 'Producto', clave: 'producto' }, { titulo: 'Unidades', num: true, clave: 'unidades' }]} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function Panel() {
  const u = useUsuario();
  const puede = usePuede('panel.ver');
  return (
    <>
      <Cabecera titulo={`Hola, ${u.nombre.split(' ')[0]}`} subtitulo="Resumen comercial de La Markesina" />
      {puede ? <Resumen /> : <div className="tarjeta">Utilice el menú lateral para acceder a sus funciones.</div>}
    </>
  );
}
