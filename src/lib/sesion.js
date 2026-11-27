import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';

const NOMBRE_COOKIE = 'mk_sesion';

function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET debe definirse con al menos 32 caracteres');
    }
    return new TextEncoder().encode('secreto-solo-para-desarrollo-local-1234567890');
  }
  return new TextEncoder().encode(s);
}

const horas = () => Number(process.env.SESSION_HORAS || 8);

export const hashClave = (clave) => bcrypt.hash(clave, 10);
export const verificarClave = (clave, hash) => bcrypt.compare(clave, hash);

export async function crearSesion(usuarioId) {
  const token = await new SignJWT({ sub: String(usuarioId) })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${horas()}h`)
    .sign(secreto());
  const jar = await cookies();
  jar.set(NOMBRE_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    // En producción la cookie es "secure" salvo que COOKIE_SECURE=false (p. ej. acceso por HTTP en red local).
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: horas() * 3600,
  });
}

export async function cerrarSesion() {
  const jar = await cookies();
  jar.set(NOMBRE_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
}

/** Devuelve el usuario autenticado (con sus permisos) o null. */
export async function usuarioActual() {
  try {
    const jar = await cookies();
    const token = jar.get(NOMBRE_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secreto());
    const u = await prisma.usuario.findUnique({
      where: { id: Number(payload.sub) },
      include: { rol: true },
    });
    if (!u || !u.activo || !u.rol.activo) return null;
    return {
      id: u.id,
      nombre: u.nombre,
      usuario: u.usuario,
      correo: u.correo,
      rolId: u.rolId,
      rol: u.rol.nombre,
      permisos: u.rol.permisos,
      clienteId: u.clienteId,
    };
  } catch {
    return null;
  }
}

// Limitación de intentos de inicio de sesión (protección contra fuerza bruta).
const intentos = new Map();
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 10 * 60 * 1000;

export function estaBloqueado(clave) {
  const r = intentos.get(clave);
  if (!r) return false;
  if (r.hasta && r.hasta > Date.now()) return true;
  if (r.hasta && r.hasta <= Date.now()) intentos.delete(clave);
  return false;
}

export function registrarFallo(clave) {
  const r = intentos.get(clave) || { n: 0 };
  r.n += 1;
  if (r.n >= MAX_INTENTOS) r.hasta = Date.now() + BLOQUEO_MS;
  intentos.set(clave, r);
}

export const limpiarFallos = (clave) => intentos.delete(clave);
