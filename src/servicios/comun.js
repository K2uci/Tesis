import { z } from 'zod';
import { prisma } from '@/lib/db';

/** Número correlativo por año: PED-2026-000001 (RF85). */
export async function siguienteNumero(tx, prefijo) {
  const anio = new Date().getFullYear();
  const clave = `${prefijo}-${anio}`;
  const c = await tx.contador.upsert({
    where: { clave },
    create: { clave, valor: 1 },
    update: { valor: { increment: 1 } },
  });
  return `${prefijo}-${anio}-${String(c.valor).padStart(6, '0')}`;
}

/** Tipo de cambio vigente (CUP por 1 USD) o null si no hay ninguno registrado (RF83). */
export async function tasaVigente(db = prisma, fecha = new Date()) {
  const t = await db.tipoCambio.findFirst({
    where: { vigenteDesde: { lte: fecha } },
    orderBy: { vigenteDesde: 'desc' },
  });
  return t ? Number(t.valor) : null;
}

export const num = (d) => (d == null ? 0 : Number(d));

/** Convierte cadenas vacías en null para guardar datos opcionales. */
export function vacioANull(obj) {
  const r = {};
  for (const [k, v] of Object.entries(obj)) r[k] = typeof v === 'string' && v.trim() === '' ? null : v;
  return r;
}

export function rangoFechas(desde, hasta) {
  if (!desde && !hasta) return undefined;
  const r = {};
  if (desde) r.gte = new Date(desde + (desde.length <= 10 ? 'T00:00:00' : ''));
  if (hasta) r.lte = new Date(hasta + (hasta.length <= 10 ? 'T23:59:59.999' : ''));
  return r;
}

export const aBool = (v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined);

// Esquemas reutilizables
export const idEsq = z.coerce.number().int().positive('Identificador inválido');
export const textoReq = (m = 'Campo obligatorio') => z.string().trim().min(1, m);
export const textoOpc = z.string().trim().optional().nullable();
export const monedaEsq = z.enum(['CUP', 'USD'], { error: 'Moneda no válida (CUP o USD)' });
export const fechaOpc = z.string().optional().nullable();
export const enteroPos = z.coerce.number().int().positive('Debe ser un entero mayor que cero');
export const dinero = z.coerce.number().min(0, 'No puede ser negativo');
export const pct = z.coerce.number().min(0, 'Mínimo 0').max(100, 'Máximo 100');
