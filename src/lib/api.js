import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { prisma } from '@/lib/db';
import { usuarioActual } from '@/lib/sesion';
import { ErrorNegocio } from '@/lib/errores';
import { tienePermiso } from '@/lib/permisos';

/**
 * Pequeño enrutador para la API (patrón Controlador).
 * Cada controlador declara rutas con ruta('GET', '/pedidos/:id', 'pedidos.ver', handler).
 */
const rutas = [];

export function ruta(metodo, patron, permiso, handler) {
  const claves = [];
  const regex = new RegExp(
    '^' + patron.replace(/:([a-zA-Z]+)/g, (_, k) => (claves.push(k), '([^/]+)')) + '/?$'
  );
  rutas.push({ metodo, patron, permiso, handler, regex, claves });
}

/** permiso: null = pública, '*' = cualquier usuario autenticado, 'x.y' = permiso concreto. */

function mensajeZod(e) {
  const i = e.issues[0];
  const campo = i.path?.length ? `${i.path.join('.')}: ` : '';
  return `${campo}${i.message}`;
}

const REDACTAR = ['clave', 'password', 'claveActual', 'claveNueva'];
function limpiar(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const c = Array.isArray(obj) ? [...obj] : { ...obj };
  for (const k of REDACTAR) if (k in c) c[k] = '***';
  return c;
}

async function auditar(ctx, r, resultado) {
  try {
    const segmentos = r.patron.split('/').filter(Boolean);
    const entidad = segmentos[0] || 'sistema';
    const entidadId = ctx.params.id ?? resultado?.id ?? null;
    await prisma.auditoria.create({
      data: {
        usuarioId: ctx.usuario?.id ?? null,
        accion: `${r.metodo} ${r.patron}`,
        entidad,
        entidadId: entidadId != null ? String(entidadId) : null,
        detalle: ctx.detalle ?? limpiar(ctx.body) ?? undefined,
      },
    });
  } catch (e) {
    console.error('No se pudo registrar la auditoría', e);
  }
}

function origenValido(req) {
  const origen = req.headers.get('origin');
  if (!origen) return true;
  try {
    return new URL(origen).host === req.headers.get('host');
  } catch {
    return false;
  }
}

export async function despachar(req, segmentos) {
  const camino = '/' + segmentos.join('/');
  const metodo = req.method;
  try {
    let r = null;
    let m = null;
    for (const cand of rutas) {
      if (cand.metodo !== metodo) continue;
      const x = cand.regex.exec(camino);
      if (x) { r = cand; m = x; break; }
    }
    if (!r) return NextResponse.json({ error: 'Ruta no encontrada' }, { status: 404 });

    if (metodo !== 'GET' && !origenValido(req)) {
      return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 });
    }

    const usuario = await usuarioActual();
    if (r.permiso) {
      if (!usuario) return NextResponse.json({ error: 'Debe iniciar sesión' }, { status: 401 });
      if (r.permiso !== '*' && !tienePermiso(usuario, r.permiso)) {
        return NextResponse.json({ error: 'No tiene permiso para realizar esta acción' }, { status: 403 });
      }
    }

    const params = {};
    r.claves.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    const query = Object.fromEntries(new URL(req.url).searchParams);
    let body = null;
    if (metodo !== 'GET' && metodo !== 'DELETE') {
      const texto = await req.text();
      if (texto) {
        try { body = JSON.parse(texto); } catch { throw new ErrorNegocio('Cuerpo JSON inválido'); }
      }
    }

    const ctx = { req, usuario, params, query, body: body ?? {}, detalle: undefined };
    const resultado = await r.handler(ctx);
    if (metodo !== 'GET' && r.permiso) await auditar(ctx, r, resultado);
    if (resultado instanceof Response) return resultado;
    return NextResponse.json(resultado ?? { ok: true });
  } catch (e) {
    if (e instanceof ErrorNegocio) return NextResponse.json({ error: e.message }, { status: e.estado });
    if (e instanceof ZodError) return NextResponse.json({ error: mensajeZod(e) }, { status: 400 });
    if (e?.code === 'P2002') {
      return NextResponse.json({ error: 'Ya existe un registro con ese valor único' }, { status: 409 });
    }
    if (e?.code === 'P2003') {
      return NextResponse.json({ error: 'El registro está relacionado con otros datos' }, { status: 409 });
    }
    console.error(e);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

/** Valida con zod y lanza error 400 con mensaje claro. */
export const validar = (esquema, datos) => esquema.parse(datos);

/** Convierte parámetros de consulta en filtros de paginación. */
export function paginacion(query, def = 50) {
  const take = Math.min(Number(query.limite) || def, 500);
  const skip = Math.max(Number(query.desde_registro) || 0, 0);
  return { take, skip };
}
