'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { dinero } from '@/lib/cliente';

// ---------- Usuario actual ----------
export const UsuarioContexto = createContext(null);
export const useUsuario = () => useContext(UsuarioContexto);
export function usePuede(permiso) {
  const u = useUsuario();
  return Boolean(u?.permisos?.includes(permiso));
}

// ---------- Insignia de estado ----------
export function Insignia({ valor, mapa }) {
  const e = mapa?.[valor] || { texto: valor, color: 'gris' };
  return <span className={`insignia insignia--${e.color}`}>{e.texto}</span>;
}

export const Booleano = ({ valor, si = 'Activo', no = 'Inactivo' }) => (
  <span className={`insignia insignia--${valor ? 'verde' : 'gris'}`}>{valor ? si : no}</span>
);

// ---------- Avisos ----------
export function Avisos() {
  const [lista, setLista] = useState([]);
  useEffect(() => {
    const al = (e) => {
      const a = e.detail;
      setLista((l) => [...l, a]);
      setTimeout(() => setLista((l) => l.filter((x) => x.id !== a.id)), 5000);
    };
    window.addEventListener('aviso', al);
    return () => window.removeEventListener('aviso', al);
  }, []);
  return (
    <div className="avisos" role="status" aria-live="polite">
      {lista.map((a) => <div key={a.id} className={`aviso ${a.tipo === 'error' ? 'aviso--error' : ''}`}>{a.mensaje}</div>)}
    </div>
  );
}

// ---------- Modal ----------
export function Modal({ titulo, onCerrar, children, pie, ancho }) {
  useEffect(() => {
    const t = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  }, [onCerrar]);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className={`modal__caja ${ancho ? 'modal__caja--ancha' : ''}`}>
        <div className="modal__cabecera">
          <h2>{titulo}</h2>
          <button type="button" className="modal__cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
        </div>
        <div className="modal__cuerpo">{children}</div>
        {pie && <div className="modal__pie">{pie}</div>}
      </div>
    </div>
  );
}

// ---------- Campo de formulario ----------
export function Campo({ etiqueta, tipo = 'texto', valor, onChange, opciones, requerido, ayuda, ancho, ...resto }) {
  const id = `c-${etiqueta?.replace(/\W+/g, '-')}-${resto.name || ''}`;
  const clase = ancho ? 'campo rejilla__ancho' : 'campo';
  if (tipo === 'checkbox') {
    return (
      <div className={`${clase} campo--check`}>
        <input id={id} type="checkbox" checked={Boolean(valor)} onChange={(e) => onChange(e.target.checked)} />
        <label htmlFor={id} className="campo__etiqueta">{etiqueta}</label>
      </div>
    );
  }
  return (
    <div className={clase}>
      <label htmlFor={id} className="campo__etiqueta">{etiqueta}{requerido ? ' *' : ''}</label>
      {tipo === 'select' ? (
        <select id={id} value={valor ?? ''} onChange={(e) => onChange(e.target.value)} required={requerido} {...resto}>
          <option value="">— Seleccione —</option>
          {(opciones || []).map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
        </select>
      ) : tipo === 'textarea' ? (
        <textarea id={id} rows={3} value={valor ?? ''} onChange={(e) => onChange(e.target.value)} required={requerido} {...resto} />
      ) : (
        <input id={id} type={{ numero: 'number', texto: 'text', email: 'email', password: 'password', fecha: 'date' }[tipo] || tipo} value={valor ?? ''} onChange={(e) => onChange(e.target.value)} required={requerido} {...resto} />
      )}
      {ayuda && <span className="campo__ayuda">{ayuda}</span>}
    </div>
  );
}

// ---------- Tabla ----------
export function Tabla({ columnas, filas, vacio = 'No hay registros para mostrar', cargando, clave = 'id', compacta }) {
  return (
    <div className="tabla-envoltura">
      <table className={`tabla ${compacta ? 'tabla--compacta' : ''}`}>
        <thead>
          <tr>{columnas.map((c, i) => <th key={i} className={c.num ? 'tabla__num' : ''}>{c.titulo}</th>)}</tr>
        </thead>
        <tbody>
          {cargando && !filas?.length ? (
            <tr><td colSpan={columnas.length} className="tabla__vacia">Cargando…</td></tr>
          ) : !filas?.length ? (
            <tr><td colSpan={columnas.length} className="tabla__vacia">{vacio}</td></tr>
          ) : (
            filas.map((f, r) => (
              <tr key={f[clave] ?? r}>
                {columnas.map((c, i) => (
                  <td key={i} className={c.acciones ? 'tabla__acciones' : c.num ? 'tabla__num' : ''}>{c.render ? c.render(f) : f[c.clave]}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Pestanas({ opciones, activa, onCambio }) {
  return (
    <div className="pestanas" role="tablist">
      {opciones.map((o) => (
        <button key={o.clave} type="button" role="tab" aria-selected={activa === o.clave} className={`pestanas__boton ${activa === o.clave ? 'pestanas__boton--activa' : ''}`} onClick={() => onCambio(o.clave)}>
          {o.titulo}
        </button>
      ))}
    </div>
  );
}

export function Totales({ subtotal, descuento, total, moneda }) {
  return (
    <div className="totales">
      <div className="totales__fila"><span>Subtotal</span><span>{dinero(subtotal, moneda)}</span></div>
      {Number(descuento) > 0 && <div className="totales__fila"><span>Descuento</span><span>− {dinero(descuento, moneda)}</span></div>}
      <div className="totales__fila totales__fila--total"><span>Total</span><span>{dinero(total, moneda)}</span></div>
    </div>
  );
}

export function Cabecera({ titulo, subtitulo, children }) {
  return (
    <div className="pagina__cabecera">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p className="pagina__subtitulo">{subtitulo}</p>}
      </div>
      <div className="pagina__acciones">{children}</div>
    </div>
  );
}

export const Errores = ({ error }) => (error ? <div className="alerta" role="alert">{error}</div> : null);

/** Diálogo para pedir un motivo (cancelaciones y anulaciones — RF113). */
export function DialogoMotivo({ titulo, etiqueta = 'Motivo', confirmar = 'Confirmar', peligro, onCerrar, onConfirmar }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (!motivo.trim()) return setError('Debe indicar el motivo');
    setOcupado(true);
    try { await onConfirmar(motivo.trim()); } catch (err) { setError(err.message); setOcupado(false); }
  }
  return (
    <Modal titulo={titulo} onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Volver</button>
      <button type="submit" form="form-motivo" className={`boton ${peligro ? 'boton--peligro' : ''}`} disabled={ocupado}>{confirmar}</button>
    </>}>
      <form id="form-motivo" onSubmit={enviar}>
        <Errores error={error} />
        <Campo etiqueta={etiqueta} tipo="textarea" valor={motivo} onChange={setMotivo} requerido autoFocus />
      </form>
    </Modal>
  );
}
