// Catálogo de permisos del sistema (RF11) y roles predeterminados.
export const PERMISOS = {
  'panel.ver': 'Ver el panel de resumen comercial',
  'usuarios.ver': 'Consultar usuarios',
  'usuarios.gestionar': 'Crear, modificar y desactivar usuarios',
  'roles.ver': 'Consultar roles y permisos',
  'roles.gestionar': 'Crear, modificar, eliminar roles y asignar permisos',
  'clientes.ver': 'Consultar clientes y su historial',
  'clientes.gestionar': 'Crear, modificar y dar de baja clientes',
  'catalogo.ver': 'Consultar productos, categorías y precios',
  'catalogo.gestionar': 'Gestionar productos, categorías, precios y disponibilidad',
  'proveedores.ver': 'Consultar proveedores',
  'proveedores.gestionar': 'Gestionar proveedores',
  'inventario.ver': 'Consultar almacenes, existencias, lotes y movimientos',
  'inventario.gestionar': 'Gestionar almacenes, existencias, entradas, salidas, ajustes y recepciones',
  'cotizaciones.ver': 'Consultar cotizaciones',
  'cotizaciones.gestionar': 'Elaborar y gestionar cotizaciones',
  'pedidos.ver': 'Consultar pedidos',
  'pedidos.gestionar': 'Crear, modificar, confirmar y cancelar pedidos',
  'pedidos.almacen': 'Registrar preparación, despacho y entrega de pedidos',
  'descuentos.aplicar': 'Aplicar descuentos autorizados',
  'facturas.ver': 'Consultar facturas',
  'facturas.gestionar': 'Emitir, corregir y anular facturas',
  'pagos.ver': 'Consultar pagos y cuentas por cobrar',
  'pagos.gestionar': 'Registrar, modificar y anular pagos',
  'config.ver': 'Consultar métodos de pago y tipos de cambio',
  'config.gestionar': 'Gestionar métodos de pago y tipos de cambio',
  'reportes.ver': 'Consultar y exportar reportes',
  'auditoria.ver': 'Consultar la actividad y el historial de modificaciones',
  'portal.cliente': 'Acceso al portal de clientes',
};

export const TODOS_LOS_PERMISOS = Object.keys(PERMISOS);

export const ROLES_BASE = [
  {
    nombre: 'Administrador',
    descripcion: 'Acceso total al sistema',
    permisos: TODOS_LOS_PERMISOS.filter((p) => p !== 'portal.cliente'),
  },
  {
    nombre: 'Gestor de ventas',
    descripcion: 'Atiende clientes, cotizaciones, pedidos, facturas y cobros',
    permisos: [
      'panel.ver', 'clientes.ver', 'clientes.gestionar', 'catalogo.ver', 'inventario.ver',
      'cotizaciones.ver', 'cotizaciones.gestionar', 'pedidos.ver', 'pedidos.gestionar',
      'descuentos.aplicar', 'facturas.ver', 'facturas.gestionar', 'pagos.ver', 'pagos.gestionar',
      'config.ver', 'reportes.ver',
    ],
  },
  {
    nombre: 'Almacén',
    descripcion: 'Gestiona inventario, recepciones y la preparación y despacho de pedidos',
    permisos: [
      'panel.ver', 'catalogo.ver', 'proveedores.ver', 'inventario.ver', 'inventario.gestionar',
      'pedidos.ver', 'pedidos.almacen', 'reportes.ver',
    ],
  },
  {
    nombre: 'Cliente',
    descripcion: 'Cliente del portal: consulta el catálogo y realiza pedidos',
    permisos: ['portal.cliente'],
  },
];

export function tienePermiso(usuario, permiso) {
  return Boolean(usuario?.permisos?.includes(permiso));
}

export function esCliente(usuario) {
  return tienePermiso(usuario, 'portal.cliente');
}
