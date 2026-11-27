'use client';
import { use } from 'react';
import FormularioDocumento from '@/componentes/FormularioDocumento';

export default function EditarCotizacion({ params }) {
  const { id } = use(params);
  return <FormularioDocumento tipo="cotizacion" id={id} />;
}
