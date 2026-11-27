'use client';
import { useState } from 'react';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano, Errores, Modal, usePuede } from '@/componentes/ui';
import { api, avisar, useDatos } from '@/lib/cliente';

function Productos({ proveedor, onCerrar }) {
  const puede = usePuede('proveedores.gestionar');
  const { datos: prod } = useDatos('/productos', []);
  const { datos: det } = useDatos(`/proveedores/${proveedor.id}`);
  const [sel, setSel] = useState(null);
  const [error, setError] = useState(null);
  const actuales = sel ?? (det?.productos || []).map((x) => x.productoId);
  const alternar = (id) => setSel(actuales.includes(id) ? actuales.filter((x) => x !== id) : [...actuales, id]);

  async function guardar() {
    try { await api(`/proveedores/${proveedor.id}/productos`, { method: 'PUT', body: { productoIds: actuales } }); avisar('Productos asociados actualizados'); onCerrar(); } catch (e) { setError(e.message); }
  }
  return (
    <Modal titulo={`Productos de ${proveedor.nombre}`} onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cerrar</button>
      {puede && <button type="button" className="boton" onClick={guardar}>Guardar</button>}
    </>}>
      <Errores error={error} />
      {prod.map((p) => (
        <div key={p.id} className="campo campo--check">
          <input id={`p${p.id}`} type="checkbox" disabled={!puede} checked={actuales.includes(p.id)} onChange={() => alternar(p.id)} />
          <label htmlFor={`p${p.id}`}>{p.codigo} — {p.nombre}</label>
        </div>
      ))}
    </Modal>
  );
}

export default function PaginaProveedores() {
  const [ver, setVer] = useState(null);
  return (
    <>
      <CrudPagina
        titulo="Proveedores" subtitulo="Fuentes de abastecimiento de mercancía" ruta="/proveedores" permisoGestion="proveedores.gestionar" nombreItem="proveedor"
        columnas={[
          { titulo: 'Nombre', clave: 'nombre' }, { titulo: 'Identificación', clave: 'identificacion' }, { titulo: 'Teléfono', clave: 'telefono' }, { titulo: 'Correo', clave: 'correo' },
          { titulo: 'Productos', num: true, render: (p) => p._count?.productos ?? 0 }, { titulo: 'Estado', render: (p) => <Booleano valor={p.activo} /> },
        ]}
        campos={[
          { clave: 'nombre', etiqueta: 'Nombre o razón social', requerido: true },
          { clave: 'identificacion', etiqueta: 'Identificación fiscal' },
          { clave: 'telefono', etiqueta: 'Teléfono' },
          { clave: 'correo', etiqueta: 'Correo electrónico', tipo: 'email' },
          { clave: 'direccion', etiqueta: 'Dirección', tipo: 'textarea' },
          { clave: 'activo', etiqueta: 'Activo', tipo: 'checkbox', soloEditar: true },
        ]}
        acciones={(p) => <button type="button" className="boton boton--secundario boton--chico" onClick={() => setVer(p)}>Productos</button>}
      />
      {ver && <Productos proveedor={ver} onCerrar={() => setVer(null)} />}
    </>
  );
}
