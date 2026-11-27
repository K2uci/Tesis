'use client';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano } from '@/componentes/ui';
import { fechaHora } from '@/lib/cliente';

export default function PaginaUsuarios() {
  return (
    <CrudPagina
      titulo="Usuarios" subtitulo="Personal y clientes con acceso al sistema" ruta="/usuarios" permisoGestion="usuarios.gestionar" nombreItem="usuario" textoBaja="Desactivar"
      columnas={[
        { titulo: 'Nombre', clave: 'nombre' }, { titulo: 'Usuario', clave: 'usuario' }, { titulo: 'Correo', clave: 'correo' },
        { titulo: 'Rol', render: (u) => u.rol?.nombre }, { titulo: 'Cliente', render: (u) => u.cliente?.nombre || '—' },
        { titulo: 'Estado', render: (u) => <Booleano valor={u.activo} /> }, { titulo: 'Creado', render: (u) => fechaHora(u.creadoEn) },
      ]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre completo', requerido: true },
        { clave: 'usuario', etiqueta: 'Nombre de usuario', requerido: true, ayuda: 'Letras minúsculas, números, punto, guion' },
        { clave: 'correo', etiqueta: 'Correo electrónico', tipo: 'email' },
        { clave: 'rolId', etiqueta: 'Rol', tipo: 'select', opcionesUrl: '/roles', requerido: true },
        { clave: 'clienteId', etiqueta: 'Cliente asociado (solo rol Cliente)', tipo: 'select', opcionesUrl: '/clientes?activo=true' },
        { clave: 'clave', etiqueta: 'Contraseña', tipo: 'password', requerido: true, ayuda: 'Mínimo 8 caracteres. Al editar, déjela vacía para conservarla.' },
        { clave: 'activo', etiqueta: 'Cuenta activa', tipo: 'checkbox', soloEditar: true },
      ]}
    />
  );
}
