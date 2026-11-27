/** Error controlado de negocio: se devuelve al cliente con su estado HTTP. */
export class ErrorNegocio extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.estado = estado;
  }
}

export const noEncontrado = (que = 'Registro') => new ErrorNegocio(`${que} no encontrado`, 404);
export const prohibido = (m = 'No tiene permiso para realizar esta acción') => new ErrorNegocio(m, 403);
