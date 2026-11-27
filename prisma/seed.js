// Datos de ejemplo para La Markesina. Uso: npm run db:seed
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { ROLES_BASE } from '../src/lib/permisos.js';

const prisma = new PrismaClient();
const hash = (c) => bcrypt.hashSync(c, 10);

async function main() {
  // Roles
  const roles = {};
  for (const r of ROLES_BASE) {
    roles[r.nombre] = await prisma.rol.upsert({ where: { nombre: r.nombre }, update: { permisos: r.permisos, descripcion: r.descripcion }, create: r });
  }

  // Usuarios del personal
  const personal = [
    { nombre: 'Administrador del sistema', usuario: 'admin', rol: 'Administrador', clave: 'Admin2026*' },
    { nombre: 'Laura Fernández', usuario: 'gestor', rol: 'Gestor de ventas', clave: 'Gestor2026*' },
    { nombre: 'Carlos Pérez', usuario: 'gestor2', rol: 'Gestor de ventas', clave: 'Gestor2026*' },
    { nombre: 'Miguel Rodríguez', usuario: 'almacen', rol: 'Almacén', clave: 'Almacen2026*' },
  ];
  const us = {};
  for (const p of personal) {
    us[p.usuario] = await prisma.usuario.upsert({
      where: { usuario: p.usuario }, update: {},
      create: { nombre: p.nombre, usuario: p.usuario, correo: `${p.usuario}@lamarkesina.cu`, passwordHash: hash(p.clave), rolId: roles[p.rol].id },
    });
  }

  // Categorías
  const nombresCat = [['Artículos de aseo', 'Jabones, detergentes, cuidado personal y limpieza'], ['Productos cárnicos', 'Embutidos, picadillo, pollo y otras carnes'], ['Confituras', 'Dulces, galletas, caramelos y chocolates'], ['Electrodomésticos', 'Equipos eléctricos para el hogar'], ['Bebidas y refrescos', 'Refrescos, jugos, maltas y agua'], ['Granos y conservas', 'Arroz, frijoles, enlatados']];
  const cat = {};
  for (const [nombre, descripcion] of nombresCat) cat[nombre] = await prisma.categoria.upsert({ where: { nombre }, update: {}, create: { nombre, descripcion } });

  // Productos [codigo, nombre, categoria, CUP, USD, unidad, minimo, lote]
  const productos = [
    ['ASE-001', 'Jabón de baño (caja 48 u)', 'Artículos de aseo', 7200, 24, 'caja', 10, false],
    ['ASE-002', 'Detergente en polvo 1 kg', 'Artículos de aseo', 1500, 5, 'bolsa', 40, false],
    ['ASE-003', 'Pasta dental 100 ml (caja 24 u)', 'Artículos de aseo', 6600, 22, 'caja', 8, false],
    ['ASE-004', 'Papel sanitario (paquete 12 rollos)', 'Artículos de aseo', 2400, 8, 'paquete', 30, false],
    ['CAR-001', 'Picadillo de pollo 5 kg', 'Productos cárnicos', 4500, 15, 'bolsa', 20, true],
    ['CAR-002', 'Pollo entero congelado (caja 10 kg)', 'Productos cárnicos', 9000, 30, 'caja', 15, true],
    ['CAR-003', 'Jamón de cerdo 2 kg', 'Productos cárnicos', 5400, 18, 'pieza', 12, true],
    ['CAR-004', 'Salchichas (paquete 1 kg)', 'Productos cárnicos', 1800, 6, 'paquete', 30, true],
    ['CON-001', 'Galletas de sal (caja 24 paquetes)', 'Confituras', 4200, 14, 'caja', 15, true],
    ['CON-002', 'Chocolate en barra (caja 36 u)', 'Confituras', 8100, 27, 'caja', 10, true],
    ['CON-003', 'Caramelos surtidos 1 kg', 'Confituras', 1200, 4, 'bolsa', 25, true],
    ['ELE-001', 'Ventilador de pie 16"', 'Electrodomésticos', 21000, 70, 'unidad', 5, false],
    ['ELE-002', 'Olla arrocera 1.8 L', 'Electrodomésticos', 13500, 45, 'unidad', 5, false],
    ['ELE-003', 'Batidora de mano', 'Electrodomésticos', 9000, 30, 'unidad', 4, false],
    ['BEB-001', 'Refresco de cola (caja 24 latas)', 'Bebidas y refrescos', 7800, 26, 'caja', 20, true],
    ['BEB-002', 'Jugo de mango 1 L (caja 12 u)', 'Bebidas y refrescos', 4800, 16, 'caja', 15, true],
    ['GRA-001', 'Arroz blanco (saco 25 kg)', 'Granos y conservas', 10500, 35, 'saco', 20, false],
    ['GRA-002', 'Frijoles negros (saco 25 kg)', 'Granos y conservas', 13500, 45, 'saco', 12, false],
  ];
  const prod = {};
  for (const [codigo, nombre, c, cup, usd, unidad, minimo, lote] of productos) {
    prod[codigo] = await prisma.producto.upsert({
      where: { codigo }, update: {},
      create: { codigo, nombre, categoriaId: cat[c].id, precioCUP: cup, precioUSD: usd, unidad, existenciaMinima: minimo, requiereLote: lote, descripcion: `${nombre} - venta mayorista` },
    });
  }

  // Almacenes
  const alm = {};
  for (const [nombre, direccion] of [['Almacén Central', 'Calle 100 e/ 51 y 53, Marianao, La Habana'], ['Almacén Refrigerado', 'Carretera Central km 7, Boyeros, La Habana']]) {
    alm[nombre] = await prisma.almacen.upsert({ where: { nombre }, update: {}, create: { nombre, direccion } });
  }

  // Proveedores
  const provs = [['Importadora Caribe S.A.', 'NIT-0012345', '+53 7 555 0101', 'ventas@caribe.cu', 'Zona Libre, Mariel'], ['Cárnicos Occidente', 'NIT-0023456', '+53 7 555 0202', 'pedidos@carnicosocc.cu', 'Artemisa'], ['Distribuidora Hogar+', 'NIT-0034567', '+53 7 555 0303', 'contacto@hogarmas.cu', 'Habana del Este']];
  if ((await prisma.proveedor.count()) === 0) {
    for (const [nombre, identificacion, telefono, correo, direccion] of provs) await prisma.proveedor.create({ data: { nombre, identificacion, telefono, correo, direccion } });
    const pv = await prisma.proveedor.findMany();
    const rel = (n, codigos) => codigos.map((c) => ({ proveedorId: pv.find((p) => p.nombre === n).id, productoId: prod[c].id }));
    await prisma.proveedorProducto.createMany({ data: [...rel('Importadora Caribe S.A.', ['ASE-001', 'ASE-002', 'ASE-003', 'ASE-004', 'CON-001', 'CON-002', 'CON-003', 'BEB-001', 'BEB-002', 'GRA-001', 'GRA-002']), ...rel('Cárnicos Occidente', ['CAR-001', 'CAR-002', 'CAR-003', 'CAR-004']), ...rel('Distribuidora Hogar+', ['ELE-001', 'ELE-002', 'ELE-003'])] });
  }

  // Métodos de pago y tipo de cambio
  for (const nombre of ['Efectivo', 'Transferencia bancaria', 'Transfermóvil', 'EnZona', 'Tarjeta']) await prisma.metodoPago.upsert({ where: { nombre }, update: {}, create: { nombre } });
  if ((await prisma.tipoCambio.count()) === 0) await prisma.tipoCambio.create({ data: { valor: 320, usuarioId: us.admin.id } });

  // Existencias iniciales
  if ((await prisma.existencia.count()) === 0) {
    const refrig = ['CAR-001', 'CAR-002', 'CAR-003', 'CAR-004'];
    const en = new Date(); en.setMonth(en.getMonth() + 6);
    const pronto = new Date(); pronto.setDate(pronto.getDate() + 20);
    for (const [codigo, , , , , , minimo, lote] of productos) {
      const almacenId = (refrig.includes(codigo) ? alm['Almacén Refrigerado'] : alm['Almacén Central']).id;
      const cantidad = minimo * 4 + 10;
      await prisma.existencia.create({ data: { productoId: prod[codigo].id, almacenId, cantidad } });
      await prisma.movimientoInventario.create({ data: { productoId: prod[codigo].id, almacenId, tipo: 'ENTRADA', cantidad, saldo: cantidad, motivo: 'Existencia inicial', usuarioId: us.almacen.id } });
      if (lote) {
        const mitad = Math.floor(cantidad / 2);
        await prisma.lote.create({ data: { productoId: prod[codigo].id, almacenId, codigo: 'L-2026-A', vencimiento: pronto, cantidad: mitad } });
        await prisma.lote.create({ data: { productoId: prod[codigo].id, almacenId, codigo: 'L-2026-B', vencimiento: en, cantidad: cantidad - mitad } });
      }
    }
    // Un producto bajo mínimo para demostrar la alerta
    await prisma.existencia.update({ where: { productoId_almacenId: { productoId: prod['ELE-003'].id, almacenId: alm['Almacén Central'].id } }, data: { cantidad: 2 } });
  }

  // Clientes y usuarios de portal
  const clientes = [
    ['Cafetería El Rápido', '90010112345', '+53 5 5551234', 'Calle 23 #456, Vedado, La Habana', 'elrapido@correo.cu', 'gestor', 'cliente'],
    ['MIPYME Dulce Hogar', '85030298765', '+53 5 5555678', 'Ave. 51 #1203, Playa, La Habana', 'dulcehogar@correo.cu', 'gestor2', 'cliente2'],
    ['Bodega La Esquina', '78112054321', '+53 5 5559012', 'Calle 10 #89, Cerro, La Habana', 'laesquina@correo.cu', 'gestor', null],
  ];
  for (const [nombre, identificacion, telefono, direccion, correo, gestor, portal] of clientes) {
    const c = await prisma.cliente.upsert({ where: { identificacion }, update: {}, create: { nombre, identificacion, telefono, direccion, correo, gestorId: us[gestor].id } });
    if (portal) await prisma.usuario.upsert({ where: { usuario: portal }, update: {}, create: { nombre, usuario: portal, correo, passwordHash: hash('Cliente2026*'), rolId: roles['Cliente'].id, clienteId: c.id } });
  }

  console.log('Datos de ejemplo cargados.');
  console.log('Usuarios (usuario / contraseña): admin / Admin2026*, gestor / Gestor2026*, almacen / Almacen2026*, cliente / Cliente2026*');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
