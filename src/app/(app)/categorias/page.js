'use client';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano } from '@/componentes/ui';

export default function PaginaCategorias() {
  return (
    <CrudPagina
      titulo="Categorías" subtitulo="Clasificación de los productos comercializados" ruta="/categorias" permisoGestion="catalogo.gestionar" nombreItem="categoría" textoBaja="Desactivar" buscar={false}
      columnas={[
        { titulo: 'Nombre', clave: 'nombre' }, { titulo: 'Descripción', clave: 'descripcion' },
        { titulo: 'Productos activos', num: true, render: (c) => c._count?.productos ?? 0 }, { titulo: 'Estado', render: (c) => <Booleano valor={c.activo} /> },
      ]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
        { clave: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
        { clave: 'activo', etiqueta: 'Activa', tipo: 'checkbox', soloEditar: true },
      ]}
    />
  );
}
