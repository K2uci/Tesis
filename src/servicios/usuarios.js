import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ErrorNegocio, noEncontrado } from '@/lib/errores';
import { TODOS_LOS_PERMISOS } from '@/lib/permisos';
import { hashClave, verificarClave, crearSesion, cerrarSesion, estaBloqueado, registrarFallo, limpiarFallos } from '@/lib/sesion';
import { textoReq, textoOpc, idEsq, vacioANull } from '@/servicios/comun';

const claveEsq = z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(100);

// ---------- Autenticación (RF1, RF2) ----------
export async function iniciarSesion({ usuario, clave }, ip = 'local') {
  const k = `${String(usuario).toLowerCase()}|${ip}`;
  if (estaBloqueado(k)) throw new ErrorNegocio('Demasiados intentos fallidos. Intente de nuevo en unos minutos.', 429);
  const u = await prisma.usuario.findUnique({ where: { usuario: String(usuario || '').trim().toLowerCase() }, include: { rol: true } });
  const valido = u && u.activo && u.rol.activo && (await verificarClave(String(clave || ''), u.passwordHash));
  if (!valido) {
    registrarFallo(k);
    await prisma.auditoria.create({ data: { accion: 'LOGIN_FALLIDO', entidad: 'sesion', detalle: { usuario } } });
    throw new ErrorNegocio('Usuario o contraseña incorrectos', 401);
  }
  limpiarFallos(k);
  await crearSesion(u.id);
  await prisma.auditoria.create({ data: { usuarioId: u.id, accion: 'LOGIN', entidad: 'sesion' } });
  return { id: u.id, nombre: u.nombre, rol: u.rol.nombre, permisos: u.rol.permisos };
}

export async function cerrar(usuario) {
  await cerrarSesion();
  if (usuario) await prisma.auditoria.create({ data: { usuarioId: usuario.id, accion: 'LOGOUT', entidad: 'sesion' } });
  return { ok: true };
}

export async function cambiarClavePropia(usuario, { claveActual, claveNueva }) {
  claveEsq.parse(claveNueva);
  const u = await prisma.usuario.findUnique({ where: { id: usuario.id } });
  if (!(await verificarClave(String(claveActual || ''), u.passwordHash))) throw new ErrorNegocio('La contraseña actual es incorrecta');
  await prisma.usuario.update({ where: { id: u.id }, data: { passwordHash: await hashClave(claveNueva) } });
  return { ok: true };
}

// ---------- Usuarios (RF3-RF6) ----------
const seleccion = {
  id: true, nombre: true, usuario: true, correo: true, activo: true, creadoEn: true, rolId: true, clienteId: true,
  rol: { select: { id: true, nombre: true } },
  cliente: { select: { id: true, nombre: true } },
};

const usuarioEsq = z.object({
  nombre: textoReq('El nombre es obligatorio'),
  usuario: z.string().trim().toLowerCase().min(3, 'El usuario debe tener al menos 3 caracteres').regex(/^[a-z0-9._-]+$/, 'Solo letras, números, punto, guion y guion bajo'),
  correo: z.string().trim().email('Correo inválido').optional().nullable().or(z.literal('')),
  rolId: idEsq,
  clienteId: z.coerce.number().int().positive().optional().nullable().or(z.literal('')),
  activo: z.boolean().optional(),
});

async function validarRolCliente(datos) {
  const rol = await prisma.rol.findUnique({ where: { id: datos.rolId } });
  if (!rol) throw new ErrorNegocio('El rol indicado no existe');
  const esCliente = rol.permisos.includes('portal.cliente');
  if (esCliente && !datos.clienteId) throw new ErrorNegocio('Un usuario con rol de cliente debe estar asociado a un cliente');
  if (!esCliente && datos.clienteId) throw new ErrorNegocio('Solo los usuarios con rol de cliente pueden asociarse a un cliente');
}

export async function listarUsuarios({ q, activo, rolId } = {}) {
  return prisma.usuario.findMany({
    where: {
      ...(q ? { OR: [{ nombre: { contains: q, mode: 'insensitive' } }, { usuario: { contains: q, mode: 'insensitive' } }, { correo: { contains: q, mode: 'insensitive' } }] } : {}),
      ...(activo === 'true' ? { activo: true } : activo === 'false' ? { activo: false } : {}),
      ...(rolId ? { rolId: Number(rolId) } : {}),
    },
    select: seleccion,
    orderBy: { nombre: 'asc' },
  });
}

export async function obtenerUsuario(id) {
  const u = await prisma.usuario.findUnique({ where: { id: Number(id) }, select: seleccion });
  if (!u) throw noEncontrado('Usuario');
  return u;
}

export async function crearUsuario(body) {
  const datos = usuarioEsq.parse(body);
  const clave = claveEsq.parse(body.clave);
  const d = vacioANull(datos);
  await validarRolCliente(d);
  const u = await prisma.usuario.create({
    data: { nombre: d.nombre, usuario: d.usuario, correo: d.correo, rolId: d.rolId, clienteId: d.clienteId ? Number(d.clienteId) : null, passwordHash: await hashClave(clave) },
    select: seleccion,
  });
  return u;
}

export async function modificarUsuario(id, body, actual) {
  const datos = usuarioEsq.parse(body);
  const d = vacioANull(datos);
  await validarRolCliente(d);
  const previo = await prisma.usuario.findUnique({ where: { id: Number(id) }, include: { rol: true } });
  if (!previo) throw noEncontrado('Usuario');
  const activo = datos.activo ?? previo.activo;
  if (!activo) await verificarDesactivacion(previo, actual);
  const data = { nombre: d.nombre, usuario: d.usuario, correo: d.correo, rolId: d.rolId, clienteId: d.clienteId ? Number(d.clienteId) : null, activo };
  if (body.clave) data.passwordHash = await hashClave(claveEsq.parse(body.clave));
  if (previo.rol.nombre === 'Administrador' && d.rolId !== previo.rolId) await verificarUltimoAdmin(previo);
  return prisma.usuario.update({ where: { id: Number(id) }, data, select: seleccion });
}

async function verificarUltimoAdmin(u) {
  if (u.rol.nombre !== 'Administrador' || !u.activo) return;
  const otros = await prisma.usuario.count({ where: { id: { not: u.id }, activo: true, rol: { nombre: 'Administrador' } } });
  if (otros === 0) throw new ErrorNegocio('Debe existir al menos un administrador activo');
}

async function verificarDesactivacion(u, actual) {
  if (actual && u.id === actual.id) throw new ErrorNegocio('No puede desactivar su propia cuenta');
  await verificarUltimoAdmin(u);
}

/** RF6: se desactiva la cuenta, conservando el historial de sus operaciones. */
export async function desactivarUsuario(id, actual) {
  const u = await prisma.usuario.findUnique({ where: { id: Number(id) }, include: { rol: true } });
  if (!u) throw noEncontrado('Usuario');
  await verificarDesactivacion(u, actual);
  return prisma.usuario.update({ where: { id: u.id }, data: { activo: false }, select: seleccion });
}

// ---------- Roles y permisos (RF7-RF11) ----------
const rolEsq = z.object({
  nombre: textoReq('El nombre del rol es obligatorio'),
  descripcion: textoOpc,
  permisos: z.array(z.string()).default([]),
});

function validarPermisos(lista) {
  const invalidos = lista.filter((p) => !TODOS_LOS_PERMISOS.includes(p));
  if (invalidos.length) throw new ErrorNegocio(`Permisos no válidos: ${invalidos.join(', ')}`);
}

export const listarRoles = () =>
  prisma.rol.findMany({ orderBy: { nombre: 'asc' }, include: { _count: { select: { usuarios: true } } } });

export async function obtenerRol(id) {
  const r = await prisma.rol.findUnique({ where: { id: Number(id) }, include: { _count: { select: { usuarios: true } } } });
  if (!r) throw noEncontrado('Rol');
  return r;
}

export async function crearRol(body) {
  const d = rolEsq.parse(body);
  validarPermisos(d.permisos);
  return prisma.rol.create({ data: vacioANull(d) });
}

export async function modificarRol(id, body) {
  const d = rolEsq.parse(body);
  validarPermisos(d.permisos);
  const previo = await obtenerRol(id);
  if (previo.nombre === 'Administrador' && (d.nombre !== 'Administrador' || !d.permisos.includes('roles.gestionar'))) {
    throw new ErrorNegocio('El rol Administrador no puede perder su nombre ni la gestión de roles');
  }
  return prisma.rol.update({ where: { id: previo.id }, data: { ...vacioANull(d), activo: body.activo ?? previo.activo } });
}

export async function asignarPermisos(id, body) {
  const permisos = z.array(z.string()).parse(body.permisos);
  validarPermisos(permisos);
  const previo = await obtenerRol(id);
  if (previo.nombre === 'Administrador' && !permisos.includes('roles.gestionar')) throw new ErrorNegocio('El administrador debe conservar la gestión de roles');
  return prisma.rol.update({ where: { id: previo.id }, data: { permisos } });
}

/** RF10: solo roles sin usuarios asignados. */
export async function eliminarRol(id) {
  const r = await obtenerRol(id);
  if (r.nombre === 'Administrador') throw new ErrorNegocio('El rol Administrador es necesario para el sistema');
  if (r._count.usuarios > 0) throw new ErrorNegocio('El rol tiene usuarios asignados y no puede eliminarse');
  await prisma.rol.delete({ where: { id: r.id } });
  return { ok: true };
}
