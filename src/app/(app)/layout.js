import { redirect } from 'next/navigation';
import { usuarioActual } from '@/lib/sesion';
import { esCliente } from '@/lib/permisos';
import Shell from '@/componentes/Shell';

export const dynamic = 'force-dynamic';

export default async function LayoutPersonal({ children }) {
  const usuario = await usuarioActual();
  if (!usuario) redirect('/login');
  if (esCliente(usuario)) redirect('/portal');
  return <Shell usuario={usuario}>{children}</Shell>;
}
