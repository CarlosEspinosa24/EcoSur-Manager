import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../generated/prisma/client.js';

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
  path: string;
  timestamp: string;
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
};

const DEFAULT_MESSAGES: Record<number, string> = {
  401: 'Sesión no válida o expirada. Inicia sesión nuevamente.',
  403: 'No tienes permiso para realizar esta acción.',
  404: 'Recurso no encontrado.',
  429: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
};

/**
 * Convierte cualquier error en una respuesta JSON con forma uniforme.
 * Los errores inesperados se registran en el log pero NO se exponen detalles al cliente.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const body = this.toBody(exception);
    body.path = req.originalUrl ?? req.url;

    if (body.statusCode >= 500) {
      this.logger.error(
        `${req.method} ${body.path} -> ${body.statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ErrorBody {
    const base = { path: '', timestamp: new Date().toISOString() };

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      let code = DEFAULT_CODES[status] ?? 'ERROR';
      let message = DEFAULT_MESSAGES[status] ?? exception.message;
      let details: unknown;

      if (typeof response === 'object' && response !== null) {
        const r = response as Record<string, unknown>;
        if (typeof r.code === 'string') code = r.code;
        // Los mensajes genéricos de Nest vienen en inglés; para esos usamos el nuestro.
        const isFrameworkDefault = typeof r.code !== 'string' && status in DEFAULT_MESSAGES;
        // ValidationPipe devuelve `message` como arreglo de errores por campo.
        if (Array.isArray(r.message)) {
          code = 'VALIDATION_ERROR';
          message = 'Revisa los datos enviados.';
          details = r.message;
        } else if (typeof r.message === 'string' && !isFrameworkDefault) {
          message = r.message;
        }
        if (r.details !== undefined) details = r.details;
      }
      return { statusCode: status, code, message, details, ...base };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002':
          return {
            statusCode: HttpStatus.CONFLICT,
            code: 'UNIQUE_VIOLATION',
            message: 'Ya existe un registro con esos datos.',
            details: exception.meta,
            ...base,
          };
        case 'P2025':
          return {
            statusCode: HttpStatus.NOT_FOUND,
            code: 'NOT_FOUND',
            message: 'Registro no encontrado.',
            ...base,
          };
        case 'P2003':
          return {
            statusCode: HttpStatus.CONFLICT,
            code: 'FOREIGN_KEY_VIOLATION',
            message: 'El registro está relacionado con otros datos y no puede modificarse así.',
            ...base,
          };
      }
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Ocurrió un error inesperado. Inténtalo de nuevo más tarde.',
      ...base,
    };
  }
}
