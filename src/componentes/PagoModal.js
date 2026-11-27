'use client';
import { useState } from 'react';
import { api, aInputFecha, avisar, dinero, useDatos } from '@/lib/cliente';
import { Campo, Errores, Modal } from '@/componentes/ui';

/** Registrar o corregir un pago (RF92, RF94, RF97, RF99). `pago` presente = modificar. */
export default function PagoModal({ factura, pago, pendientes, onCerrar, onHecho }) {
  const { datos: metodos } = useDatos('/metodos-pago?activo=true', []);
  const [v, setV] = useState({
    facturaId: factura?.id || pago?.facturaId || '', metodoPagoId: pago?.metodoPagoId || '', importe: pago ? Number(pago.importe) : '',
    moneda: pago?.moneda || factura?.moneda || 'CUP', tasaCambio: '', referencia: pago?.referencia || '', fecha: aInputFecha(pago?.fecha || new Date()), motivo: '',
  });
  const [error, setError] = useState(null);
  const set = (k) => (x) => setV((a) => ({ ...a, [k]: x }));
  const sel = factura || pendientes?.find((f) => String(f.id) === String(v.facturaId));
  const otraMoneda = sel && v.moneda !== sel.moneda;

  async function enviar(e) {
    e.preventDefault(); setError(null);
    try {
      const cuerpo = { facturaId: Number(v.facturaId), metodoPagoId: Number(v.metodoPagoId), importe: Number(v.importe), moneda: v.moneda, referencia: v.referencia, fecha: v.fecha, ...(v.tasaCambio ? { tasaCambio: Number(v.tasaCambio) } : {}) };
      if (pago) await api(`/pagos/${pago.id}`, { method: 'PUT', body: { ...cuerpo, motivo: v.motivo } });
      else await api('/pagos', { method: 'POST', body: cuerpo });
      avisar(pago ? 'Pago corregido' : 'Pago registrado'); onHecho();
    } catch (err) { setError(err.message); }
  }

  return (
    <Modal titulo={pago ? 'Corregir pago' : 'Registrar pago'} onCerrar={onCerrar} pie={<>
      <button type="button" className="boton boton--secundario" onClick={onCerrar}>Cancelar</button>
      <button type="submit" form="form-pago" className="boton">Guardar</button>
    </>}>
      <form id="form-pago" onSubmit={enviar}>
        <Errores error={error} />
        {!factura && !pago && (
          <Campo etiqueta="Factura" tipo="select" valor={v.facturaId} onChange={set('facturaId')} requerido
            opciones={(pendientes || []).map((f) => ({ valor: f.id, etiqueta: `${f.numero} — ${f.clienteNombre} — pendiente ${dinero(f.pendiente, f.moneda)}` }))} />
        )}
        {sel?.pendiente !== undefined && <div className="alerta alerta--info">Importe pendiente de la factura: <strong>{dinero(sel.pendiente + (pago ? Number(pago.importeFactura) : 0), sel.moneda)}</strong></div>}
        <div className="rejilla">
          <Campo etiqueta="Método de pago" tipo="select" valor={v.metodoPagoId} onChange={set('metodoPagoId')} requerido opciones={metodos.map((m) => ({ valor: m.id, etiqueta: m.nombre }))} />
          <Campo etiqueta="Fecha del pago" tipo="fecha" valor={v.fecha} onChange={set('fecha')} />
          <Campo etiqueta="Importe" tipo="numero" step="0.01" min="0.01" valor={v.importe} onChange={set('importe')} requerido />
          <Campo etiqueta="Moneda del pago" tipo="select" valor={v.moneda} onChange={set('moneda')} requerido opciones={[{ valor: 'CUP', etiqueta: 'CUP' }, { valor: 'USD', etiqueta: 'USD' }]} />
          {otraMoneda && <Campo etiqueta="Tipo de cambio (CUP por 1 USD)" tipo="numero" step="0.0001" min="0" valor={v.tasaCambio} onChange={set('tasaCambio')} ayuda="Déjelo vacío para usar el tipo de cambio vigente" ancho />}
          <Campo etiqueta="Referencia / comprobante" valor={v.referencia} onChange={set('referencia')} ancho />
          {pago && <Campo etiqueta="Motivo de la corrección" tipo="textarea" valor={v.motivo} onChange={set('motivo')} requerido ancho />}
        </div>
      </form>
    </Modal>
  );
}
