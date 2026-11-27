'use client';
import { useState } from 'react';
import { Booleano, Cabecera, Campo, Errores, Modal, Tabla, usePuede } from '@/componentes/ui';
import { api, avisar, useDatos } from '@/lib/cliente';

function Editor({ rol, permisos, onCerrar, onGuardado }) {
  const nuevo = !rol.id;
  const [nombre, setNombre] = useState(rol.nombre || '');
  const [descripcion, setDescripcion] = useState(rol.descripcion || '');
  const [sel, setSel] = useState(rol.permisos || []);
  const [error, setError] = useState(null);
  const alternar = (p) => setSel(sel.includes(p) ? sel.filter((x) => x !== p) : [...sel, p]);

  async function guardar(e) {
    e.preventDefault();
    try {
      const cuerpo = { nombre, descripcion, permisos: sel };
      await api(nuevo ? '/roles' : `/roles/${rol.id}`, { method: nuevo ? 'POST' : 'PUT', body: cuerpo });
      avisar('Rol guardado'); onGuardado();
    } catch (err) { setError(err.message); }
  }
  return (
    <Modal titulo={nuevo ? 'Nuevo rol' : `Rol ${rol.nombre}`} ancho onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-rol" className="boton">Guardar</button>
    </>}>
      <form id="form-rol" onSubmit={guardar}>
        <Errores error={error} />
        <div className="rejilla">
          <Campo etiqueta="Nombre del rol" valor={nombre} onChange={setNombre} requerido />
          <Campo etiqueta="Descripción" valor={descripcion} onChange={setDescripcion} />
        </div>
        <h3>Permisos asignados</h3>
        <div className="rejilla">
          {permisos.map((p) => (
            <div key={p.clave} className="campo campo--check">
              <input id={`perm-${p.clave}`} type="checkbox" checked={sel.includes(p.clave)} onChange={() => alternar(p.clave)} />
              <label htmlFor={`perm-${p.clave}`}><strong>{p.clave}</strong><br /><span className="texto-suave" style={{ fontSize: '.78rem' }}>{p.descripcion}</span></label>
            </div>
          ))}
        </div>
      </form>
    </Modal>
  );
}

export default function PaginaRoles() {
  const puede = usePuede('roles.gestionar');
  const { datos, cargando, error, recargar } = useDatos('/roles', []);
  const { datos: permisos } = useDatos('/permisos', []);
  const [edicion, setEdicion] = useState(null);

  async function eliminar(r) {
    if (!window.confirm(`¿Eliminar el rol "${r.nombre}"?`)) return;
    try { await api(`/roles/${r.id}`, { method: 'DELETE' }); avisar('Rol eliminado'); recargar(); } catch (e) { avisar(e.message, 'error'); }
  }

  return (
    <>
      <Cabecera titulo="Roles y permisos" subtitulo="Defina qué puede hacer cada tipo de usuario">
        {puede && <button type="button" className="boton" onClick={() => setEdicion({})}>+ Nuevo rol</button>}
      </Cabecera>
      <Errores error={error} />
      <Tabla cargando={cargando} filas={datos} columnas={[
        { titulo: 'Rol', clave: 'nombre' }, { titulo: 'Descripción', clave: 'descripcion' },
        { titulo: 'Permisos', num: true, render: (r) => r.permisos.length }, { titulo: 'Usuarios', num: true, render: (r) => r._count?.usuarios ?? 0 },
        { titulo: 'Estado', render: (r) => <Booleano valor={r.activo} /> },
        { titulo: '', acciones: true, render: (r) => (
          <>
            <button type="button" className="boton boton--secundario boton--chico" onClick={() => setEdicion(r)}>{puede ? 'Editar permisos' : 'Ver permisos'}</button>{' '}
            {puede && r.nombre !== 'Administrador' && <button type="button" className="boton boton--secundario boton--chico" onClick={() => eliminar(r)}>Eliminar</button>}
          </>
        ) },
      ]} />
      {edicion && <Editor rol={edicion} permisos={permisos} onCerrar={() => setEdicion(null)} onGuardado={() => { setEdicion(null); recargar(); }} />}
    </>
  );
}
