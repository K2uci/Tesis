'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { UsuarioContexto, Avisos } from '@/componentes/ui';
import { api } from '@/lib/cliente';

const ENLACES = [
  { href: '/portal', texto: 'Catálogo y nuevo pedido', exacto: true },
  { href: '/portal/pedidos', texto: 'Mis pedidos' },
  { href: '/portal/facturas', texto: 'Mis facturas' },
];

export default function PortalShell({ usuario, children }) {
  const ruta = usePathname();
  const router = useRouter();
  async function salir() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/login');
    router.refresh();
  }
  return (
    <UsuarioContexto.Provider value={usuario}>
      <header className="portal__barra">
        <Link href="/portal" className="portal__marca">LA MARKESINA</Link>
        <nav style={{ display: 'flex', gap: '1.2rem', flexWrap: 'wrap' }} aria-label="Portal">
          {ENLACES.map((e) => {
            const activo = e.exacto ? ruta === e.href : ruta.startsWith(e.href);
            return <Link key={e.href} href={e.href} className={`portal__enlace ${activo ? 'portal__enlace--activo' : ''}`}>{e.texto}</Link>;
          })}
        </nav>
        <span style={{ fontSize: '.88rem' }}>{usuario.nombre}</span>
        <button type="button" className="boton boton--secundario boton--chico" onClick={salir}>Cerrar sesión</button>
      </header>
      <main className="portal__contenido">{children}</main>
      <Avisos />
    </UsuarioContexto.Provider>
  );
}
