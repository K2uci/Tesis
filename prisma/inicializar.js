// Inicialización mínima y segura: crea los roles base y, si no existe ningún usuario,
// un administrador con las credenciales indicadas en ADMIN_USUARIO / ADMIN_CLAVE.
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { ROLES_BASE } from '../src/lib/permisos.js';

const prisma = new PrismaClient();

async function main() {
  for (const r of ROLES_BASE) {
    await prisma.rol.upsert({
      where: { nombre: r.nombre },
      // El rol Administrador siempre conserva todos los permisos; los demás roles no se sobrescriben.
      update: r.nombre === 'Administrador' ? { permisos: r.permisos } : {},
      create: r,
    });
  }

  const usuarios = await prisma.usuario.count();
  if (usuarios > 0) return console.log('[inicializar] Ya existen usuarios; no se crea administrador.');

  const clave = process.env.ADMIN_CLAVE;
  if (!clave) {
    return console.log('[inicializar] No hay usuarios y ADMIN_CLAVE no está definida: defínala o use SEED_DATOS_EJEMPLO=true para crear el primer acceso.');
  }
  if (clave.length < 8) throw new Error('ADMIN_CLAVE debe tener al menos 8 caracteres');

  const rol = await prisma.rol.findUnique({ where: { nombre: 'Administrador' } });
  const usuario = (process.env.ADMIN_USUARIO || 'admin').toLowerCase();
  await prisma.usuario.create({
    data: { nombre: 'Administrador del sistema', usuario, passwordHash: bcrypt.hashSync(clave, 10), rolId: rol.id },
  });
  console.log(`[inicializar] Administrador "${usuario}" creado.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
