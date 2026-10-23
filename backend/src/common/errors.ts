import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Error de negocio con un código estable que la app móvil puede interpretar
 * (por ejemplo, `QUOTE_NOT_EDITABLE`), además de un mensaje legible en español.
 */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export const notFound = (entity: string) =>
  new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${entity} no encontrado(a)`);

export const conflict = (code: string, message: string, details?: unknown) =>
  new AppException(HttpStatus.CONFLICT, code, message, details);

export const badRequest = (code: string, message: string, details?: unknown) =>
  new AppException(HttpStatus.BAD_REQUEST, code, message, details);

export const unprocessable = (code: string, message: string, details?: unknown) =>
  new AppException(HttpStatus.UNPROCESSABLE_ENTITY, code, message, details);
