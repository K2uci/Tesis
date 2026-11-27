'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/cliente';
import { Campo, Errores } from '@/componentes/ui';

export default function Acceso() {
  const router = useRouter();
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setOcupado(true); setError(null);
    try {
      const u = await api('/auth/login', { method: 'POST', body: { usuario, clave } });
      router.replace(u.permisos.includes('portal.cliente') ? '/portal' : '/');
      router.refresh();
    } catch (err) { setError(err.message); setOcupado(false); }
  }

  return (
    <main className="acceso">
      <form className="acceso__caja" onSubmit={enviar}>
        <div className="acceso__marca">
          <h1>LA MARKESINA</h1>
          <p>Portal de gestión de pedidos y ventas</p>
        </div>
        <Errores error={error} />
        <Campo etiqueta="Usuario" valor={usuario} onChange={setUsuario} requerido autoFocus autoComplete="username" />
        <Campo etiqueta="Contraseña" tipo="password" valor={clave} onChange={setClave} requerido autoComplete="current-password" />
        <button type="submit" className="boton" style={{ width: '100%', justifyContent: 'center' }} disabled={ocupado}>{ocupado ? 'Entrando…' : 'Iniciar sesión'}</button>
      </form>
    </main>
  );
}
