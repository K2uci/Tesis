'use client';
import { use } from 'react';
import FormularioDocumento from '@/componentes/FormularioDocumento';

export default function EditarPedido({ params }) {
  const { id } = use(params);
  return <FormularioDocumento tipo="pedido" id={id} />;
}
