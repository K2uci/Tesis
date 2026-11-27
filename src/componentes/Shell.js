'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { UsuarioContexto, Avisos } from '@/componentes/ui';
import { api } from '@/lib/cliente';

const MENU = [
  { grupo: 'General', items: [{ href: '/', texto: 'Panel', permiso: 'panel.ver' }] },
  { grupo: 'Ventas', items: [
    { href: '/pedidos', texto: 'Pedidos', permiso: 'pedidos.ver' },
    { href: '/cotizaciones', texto: 'Cotizaciones', permiso: 'cotizaciones.ver' },
    { href: '/clientes', texto: 'Clientes', permiso: 'clientes.ver' },
  ] },
  { grupo: 'Facturación', items: [
    { href: '/facturas', texto: 'Facturas', permiso: 'facturas.ver' },
    { href: '/pagos', texto: 'Pagos y cobros', permiso: 'pagos.ver' },
  ] },
  { grupo: 'Catálogo', items: [
    { href: '/productos', texto: 'Productos', permiso: 'catalogo.ver' },
    { href: '/categorias', texto: 'Categorías', permiso: 'catalogo.ver' },
    { href: '/proveedores', texto: 'Proveedores', permiso: 'proveedores.ver' },
  ] },
  { grupo: 'Inventario', items: [
    { href: '/inventario', texto: 'Existencias y movimientos', permiso: 'inventario.ver' },
    { href: '/recepciones', texto: 'Recepción de mercancías', permiso: 'inventario.ver' },
    { href: '/almacenes', texto: 'Almacenes', permiso: 'inventario.ver' },
  ] },
  { grupo: 'Análisis', items: [{ href: '/reportes', texto: 'Reportes', permiso: 'reportes.ver' }] },
  { grupo: 'Administración', items: [
    { href: '/usuarios', texto: 'Usuarios', permiso: 'usuarios.ver' },
    { href: '/roles', texto: 'Roles y permisos', permiso: 'roles.ver' },
    { href: '/configuracion', texto: 'Pago y tipo de cambio', permiso: 'config.ver' },
    { href: '/auditoria', texto: 'Auditoría', permiso: 'auditoria.ver' },
  ] },
];

export default function Shell({ usuario, children }) {
  const ruta = usePathname();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const activo = (href) => (href === '/' ? ruta === '/' : ruta === href || ruta.startsWith(href + '/'));

  async function salir() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/login');
    router.refresh();
  }

  return (
    <UsuarioContexto.Provider value={usuario}>
      <div className="shell">
        <aside className={`shell__lateral ${abierto ? 'shell__lateral--abierto' : ''}`}>
          <Link href="/" className="shell__marca" onClick={() => setAbierto(false)}>
            LA MARKESINA<small>Gestión de pedidos y ventas</small>
          </Link>
          <nav aria-label="Principal">
            {MENU.map((g) => {
              const items = g.items.filter((i) => usuario.permisos.includes(i.permiso));
              if (!items.length) return null;
              return (
                <div key={g.grupo}>
                  <div className="shell__grupo">{g.grupo}</div>
                  {items.map((i) => (
                    <Link key={i.href} href={i.href} onClick={() => setAbierto(false)} className={`shell__enlace ${activo(i.href) ? 'shell__enlace--activo' : ''}`}>{i.texto}</Link>
                  ))}
                </div>
              );
            })}
          </nav>
        </aside>
        <div className="shell__principal">
          <header className="shell__barra">
            <button type="button" className="boton boton--secundario boton--chico shell__menu" onClick={() => setAbierto(!abierto)} aria-label="Abrir menú">☰ Menú</button>
            <span />
            <div className="shell__usuario">
              <div><strong>{usuario.nombre}</strong><small>{usuario.rol}</small></div>
              <button type="button" className="boton boton--secundario boton--chico" onClick={salir}>Cerrar sesión</button>
            </div>
          </header>
          <main className="shell__contenido">{children}</main>
        </div>
      </div>
      <Avisos />
    </UsuarioContexto.Provider>
  );
}
