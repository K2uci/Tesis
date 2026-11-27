'use client';
// Utilidades del lado del navegador: llamadas a la API, formatos y etiquetas.
import { useCallback, useEffect, useState } from 'react';

export async function api(url, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  if (res.status === 401 && !url.startsWith('/auth/login')) {
    window.location.href = '/login';
    throw new Error('Su sesión expiró. Inicie sesión nuevamente.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'No se pudo completar la operación');
  return data;
}

export const consulta = (obj = {}) => {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => v !== '' && v != null && p.set(k, v));
  const s = p.toString();
  return s ? '?' + s : '';
};

/** Carga datos de la API y permite recargarlos. `url` null = no cargar. */
export function useDatos(url, inicial = null) {
  const [datos, setDatos] = useState(inicial);
  const [cargando, setCargando] = useState(Boolean(url));
  const [error, setError] = useState(null);
  const recargar = useCallback(async () => {
    if (!url) return;
    setCargando(true);
    try { setDatos(await api(url)); setError(null); } catch (e) { setError(e.message); } finally { setCargando(false); }
  }, [url]);
  useEffect(() => { recargar(); }, [recargar]);
  return { datos, cargando, error, recargar, setDatos };
}

export function avisar(mensaje, tipo = 'ok') {
  window.dispatchEvent(new CustomEvent('aviso', { detail: { mensaje, tipo, id: Math.random() } }));
}

export const dinero = (v, moneda) => {
  const n = Number(v ?? 0);
  return `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${moneda ? ' ' + moneda : ''}`;
};
export const fecha = (d) => (d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fechaHora = (d) => (d ? new Date(d).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const aInputFecha = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export const ESTADO_PEDIDO = {
  PENDIENTE: { texto: 'Pendiente', color: 'ambar' },
  CONFIRMADO: { texto: 'Confirmado', color: 'azul' },
  EN_PREPARACION: { texto: 'En preparación', color: 'azul' },
  DESPACHADO: { texto: 'Despachado', color: 'azul' },
  ENTREGADO: { texto: 'Entregado', color: 'verde' },
  CANCELADO: { texto: 'Cancelado', color: 'rojo' },
};
export const ESTADO_COTIZACION = {
  BORRADOR: { texto: 'Borrador', color: 'gris' }, ENVIADA: { texto: 'Enviada', color: 'azul' }, ACEPTADA: { texto: 'Aceptada', color: 'verde' },
  RECHAZADA: { texto: 'Rechazada', color: 'rojo' }, CONVERTIDA: { texto: 'Convertida en pedido', color: 'verde' },
};
export const ESTADO_COBRO = { PENDIENTE: { texto: 'Pendiente de pago', color: 'ambar' }, PARCIAL: { texto: 'Pago parcial', color: 'azul' }, PAGADA: { texto: 'Pagada', color: 'verde' } };
export const ESTADO_FACTURACION = { NO_APLICA: { texto: '—', color: 'gris' }, PENDIENTE: { texto: 'Pendiente de facturar', color: 'ambar' }, FACTURADO: { texto: 'Facturado', color: 'verde' }, ANULADO: { texto: 'Factura anulada', color: 'rojo' } };
export const TIPOS_INCIDENCIA = { ENTREGA_INCOMPLETA: 'Entrega incompleta', PRODUCTO_DANADO: 'Producto dañado', DEVOLUCION: 'Devolución', RETRASO: 'Retraso en la entrega', OTRO: 'Otro' };
export const MOTIVOS_SALIDA = { VENTA: 'Venta', ENTREGA: 'Entrega', PERDIDA: 'Pérdida', MERMA: 'Merma', OTRO: 'Otro' };
