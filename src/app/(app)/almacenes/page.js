'use client';
import CrudPagina from '@/componentes/CrudPagina';
import { Booleano } from '@/componentes/ui';

export default function PaginaAlmacenes() {
  return (
    <CrudPagina
      titulo="Almacenes" subtitulo="Ubicaciones donde se guarda la mercancía" ruta="/almacenes" permisoGestion="inventario.gestionar" nombreItem="almacén"
      columnas={[{ titulo: 'Nombre', clave: 'nombre' }, { titulo: 'Dirección', clave: 'direccion' }, { titulo: 'Estado', render: (a) => <Booleano valor={a.activo} /> }]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
        { clave: 'direccion', etiqueta: 'Dirección', tipo: 'textarea' },
        { clave: 'activo', etiqueta: 'Activo', tipo: 'checkbox', soloEditar: true },
      ]}
    />
  );
}
