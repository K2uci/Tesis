'use client';
import { useMemo, useState } from 'react';
import { api, avisar, consulta, useDatos } from '@/lib/cliente';
import { Cabecera, Campo, Errores, Modal, Tabla, usePuede, Booleano } from '@/componentes/ui';

/**
 * Página CRUD genérica (listar, buscar, crear, modificar, dar de baja).
 * campos: [{ clave, etiqueta, tipo, opciones | opcionesUrl, requerido, ayuda, ancho, soloCrear, soloEditar, valorInicial }]
 */
export default function CrudPagina({
  titulo, subtitulo, ruta, columnas, campos, permisoGestion, nombreItem = 'registro', filtroActivo = true,
  textoBaja = 'Dar de baja', acciones, alGuardar, preparar, buscar = true, extraFiltros, soloLectura,
}) {
  const puedeGestionar = usePuede(permisoGestion);
  const [q, setQ] = useState('');
  const [activo, setActivo] = useState(filtroActivo ? 'true' : '');
  const [extra, setExtra] = useState({});
  const url = ruta + consulta({ q, activo, ...extra });
  const { datos, cargando, error, recargar } = useDatos(url, []);
  const [edicion, setEdicion] = useState(null); // null | {} (nuevo) | registro
  const opcionesUrls = useMemo(() => campos.filter((c) => c.opcionesUrl), [campos]);

  const gestion = puedeGestionar && !soloLectura;

  async function baja(r) {
    if (!window.confirm(`¿${textoBaja} ${nombreItem} "${r.nombre || r.codigo || r.id}"?`)) return;
    try { await api(`${ruta}/${r.id}`, { method: 'DELETE' }); avisar('Operación realizada'); recargar(); } catch (e) { avisar(e.message, 'error'); }
  }

  const cols = [
    ...columnas,
    ...(gestion || acciones ? [{
      titulo: '', acciones: true, render: (r) => (
        <>
          {acciones?.(r, recargar)}
          {gestion && <button type="button" className="boton boton--secundario boton--chico" onClick={() => setEdicion(r)}>Editar</button>}{' '}
          {gestion && r.activo !== false && <button type="button" className="boton boton--secundario boton--chico" onClick={() => baja(r)}>{textoBaja}</button>}
        </>
      ),
    }] : []),
  ];

  return (
    <>
      <Cabecera titulo={titulo} subtitulo={subtitulo}>
        {gestion && <button type="button" className="boton" onClick={() => setEdicion({})}>+ Nuevo</button>}
      </Cabecera>
      <div className="filtros">
        {buscar && <Campo etiqueta="Buscar" valor={q} onChange={setQ} placeholder="Escriba para buscar…" />}
        {filtroActivo && <Campo etiqueta="Estado" tipo="select" valor={activo} onChange={setActivo} opciones={[{ valor: 'true', etiqueta: 'Activos' }, { valor: 'false', etiqueta: 'Inactivos' }]} />}
        {extraFiltros?.(extra, setExtra)}
      </div>
      <Errores error={error} />
      <Tabla columnas={cols} filas={datos} cargando={cargando} />
      {edicion && (
        <Formulario
          titulo={`${edicion.id ? 'Modificar' : 'Nuevo'} ${nombreItem}`} ruta={ruta} registro={edicion} campos={campos} opcionesUrls={opcionesUrls}
          preparar={preparar} onCerrar={() => setEdicion(null)}
          onGuardado={(r) => { setEdicion(null); avisar('Guardado correctamente'); recargar(); alGuardar?.(r); }}
        />
      )}
    </>
  );
}

function Formulario({ titulo, ruta, registro, campos, opcionesUrls, preparar, onCerrar, onGuardado }) {
  const nuevo = !registro.id;
  const [valores, setValores] = useState(() => {
    const v = {};
    for (const c of campos) {
      if (c.tipo === 'checkbox') v[c.clave] = registro[c.clave] ?? c.valorInicial ?? true;
      else v[c.clave] = registro[c.clave] ?? registro[c.clave.replace(/Id$/, '')]?.id ?? c.valorInicial ?? '';
    }
    return v;
  });
  const [error, setError] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const cargadas = {};
  for (const c of opcionesUrls) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    cargadas[c.clave] = useDatos(c.opcionesUrl, []).datos;
  }

  async function enviar(e) {
    e.preventDefault();
    setOcupado(true); setError(null);
    try {
      let cuerpo = { ...valores };
      if (!nuevo) for (const c of campos) if (c.soloCrear) delete cuerpo[c.clave];
      if (nuevo) for (const c of campos) if (c.soloEditar) delete cuerpo[c.clave];
      if (!nuevo && cuerpo.clave === '') delete cuerpo.clave;
      if (preparar) cuerpo = preparar(cuerpo, registro);
      const r = await api(nuevo ? ruta : `${ruta}/${registro.id}`, { method: nuevo ? 'POST' : 'PUT', body: cuerpo });
      onGuardado(r);
    } catch (err) { setError(err.message); setOcupado(false); }
  }

  const visibles = campos.filter((c) => !(c.soloCrear && !nuevo) && !(c.soloEditar && nuevo) && !(c.visible && !c.visible(valores)));
  return (
    <Modal titulo={titulo} onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-crud" className="boton" disabled={ocupado}>Guardar</button>
    </>}>
      <form id="form-crud" onSubmit={enviar}>
        <Errores error={error} />
        <div className="rejilla">
          {visibles.map((c) => {
            const opciones = c.opciones || (c.opcionesUrl ? (cargadas[c.clave] || []).map(c.mapaOpcion || ((o) => ({ valor: o.id, etiqueta: o.nombre }))) : undefined);
            return (
              <Campo key={c.clave} etiqueta={c.etiqueta} tipo={c.tipo} valor={valores[c.clave]} opciones={opciones}
                requerido={c.requerido && !(c.soloCrear === undefined && c.tipo === 'password' && !nuevo)} ayuda={c.ayuda} ancho={c.ancho || c.tipo === 'textarea'}
                step={c.tipo === 'numero' ? c.step || 'any' : undefined} min={c.tipo === 'numero' ? c.min ?? 0 : undefined}
                autoComplete={c.tipo === 'password' ? 'new-password' : undefined}
                onChange={(val) => setValores((v) => ({ ...v, [c.clave]: val }))} />
            );
          })}
        </div>
      </form>
    </Modal>
  );
}

export { Booleano };
