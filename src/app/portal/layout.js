import { redirect } from 'next/navigation';
import { usuarioActual } from '@/lib/sesion';
import { esCliente } from '@/lib/permisos';
import PortalShell from '@/componentes/PortalShell';

export const dynamic = 'force-dynamic';

export default async function LayoutPortal({ children }) {
  const usuario = await usuarioActual();
  if (!usuario) redirect('/login');
  if (!esCliente(usuario)) redirect('/');
  return <PortalShell usuario={usuario}>{children}</PortalShell>;
}
