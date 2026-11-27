import { despachar } from '@/lib/api';
import '@/controladores';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const manejador = async (req, { params }) => despachar(req, (await params).ruta);

export const GET = manejador;
export const POST = manejador;
export const PUT = manejador;
export const PATCH = manejador;
export const DELETE = manejador;
