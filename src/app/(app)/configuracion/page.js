'use client';
import { useState } from 'react';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano, Campo, Cabecera, Errores, Pestanas, Tabla, usePuede } from '@/componentes/ui';
import { api, avisar, dinero, fechaHora, useDatos } from '@/lib/cliente';

function TipoCambio() {
  const puede = usePuede('config.gestionar');
  const { datos, recargar, error } = useDatos('/tipo-cambio', { vigente: null, historial: [] });
  const [valor, setValor] = useState('');
  const [desde, setDesde] = useState('');
  const [err, setErr] = useState(null);

  async function registrar(e) {
    e.preventDefault(); setErr(null);
    try { await api('/tipo-cambio', { method: 'POST', body: { valor: Number(valor), vigenteDesde: desde || undefined } }); avisar('Tipo de cambio registrado'); setValor(''); setDesde(''); recargar(); } catch (x) { setErr(x.message); }
  }
  return (
    <>
      <div className="metricas">
        <div className="metrica"><div className="metrica__etiqueta">Tipo de cambio vigente</div><div className="metrica__valor">{datos.vigente ? `${dinero(datos.vigente.valor)} CUP` : 'No registrado'}</div><div className="texto-suave">por 1 USD</div></div>
      </div>
      {puede && (
        <form className="tarjeta" onSubmit={registrar}>
          <h2 className="tarjeta__titulo">Registrar nuevo tipo de cambio</h2>
          <Errores error={err || error} />
          <div className="filtros">
            <Campo etiqueta="CUP por 1 USD" tipo="numero" step="0.0001" min="0" valor={valor} onChange={setValor} requerido />
            <Campo etiqueta="Vigente desde (opcional)" tipo="fecha" valor={desde} onChange={setDesde} />
            <button type="submit" className="boton">Registrar</button>
          </div>
        </form>
      )}
      <Tabla filas={datos.historial} columnas={[{ titulo: 'Vigente desde', render: (t) => fechaHora(t.vigenteDesde) }, { titulo: 'CUP por 1 USD', num: true, render: (t) => dinero(t.valor) }]} />
    </>
  );
}

export default function Configuracion() {
  const [tab, setTab] = useState('metodos');
  return (
    <>
      <Cabecera titulo="Métodos de pago y tipo de cambio" subtitulo="Configuración comercial usada en facturas y pagos" />
      <Pestanas activa={tab} onCambio={setTab} opciones={[{ clave: 'metodos', titulo: 'Métodos de pago' }, { clave: 'cambio', titulo: 'Tipo de cambio' }]} />
      {tab === 'metodos' ? (
        <CrudPagina
          titulo="" ruta="/metodos-pago" permisoGestion="config.gestionar" nombreItem="método de pago" textoBaja="Deshabilitar" buscar={false}
          columnas={[{ titulo: 'Método', clave: 'nombre' }, { titulo: 'Estado', render: (m) => <Booleano valor={m.activo} si="Habilitado" no="Deshabilitado" /> }]}
          campos={[{ clave: 'nombre', etiqueta: 'Nombre', requerido: true }, { clave: 'activo', etiqueta: 'Habilitado', tipo: 'checkbox', soloEditar: true }]}
        />
      ) : <TipoCambio />}
    </>
  );
}
