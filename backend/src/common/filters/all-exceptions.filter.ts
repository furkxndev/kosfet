import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

/** Postgres SQLSTATE codes we translate into friendly HTTP errors. */
const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

/** Anything at or above this status is logged at error level with a stack. */
const SERVER_ERROR_THRESHOLD = 500;

/** Uniform error envelope returned by every failing request. */
export interface ErrorResponseBody {
  statusCode: number;
  message: string | string[];
  error: string;
  path: string;
  timestamp: string;
  requestId?: string;
}

interface PostgresDriverError {
  code?: string;
  detail?: string;
  constraint?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();

    const { statusCode, message, error } = this.resolve(exception);

    const requestId = this.extractRequestId(request);
    const body: ErrorResponseBody = {
      statusCode,
      message,
      error,
      path: request?.url ?? '',
      timestamp: new Date().toISOString(),
    };
    if (requestId) {
      body.requestId = requestId;
    }

    if (statusCode >= SERVER_ERROR_THRESHOLD) {
      this.logger.error(
        `${request?.method ?? 'UNKNOWN'} ${body.path} -> ${statusCode} ${this.stringify(message)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(
        `${request?.method ?? 'UNKNOWN'} ${body.path} -> ${statusCode} ${this.stringify(message)}`,
      );
    }

    response.status(statusCode).json(body);
  }

  private resolve(exception: unknown): {
    statusCode: number;
    message: string | string[];
    error: string;
  } {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const payload = exception.getResponse();

      if (typeof payload === 'string') {
        return {
          statusCode,
          message: payload,
          error: this.reasonFor(statusCode),
        };
      }

      const record = payload as Record<string, unknown>;
      const rawMessage = record.message;
      const message: string | string[] = Array.isArray(rawMessage)
        ? rawMessage.map((item) => String(item))
        : typeof rawMessage === 'string'
          ? rawMessage
          : exception.message;

      const error =
        typeof record.error === 'string'
          ? record.error
          : this.reasonFor(statusCode);

      return { statusCode, message, error };
    }

    if (exception instanceof QueryFailedError) {
      const driverError = exception.driverError as
        PostgresDriverError | undefined;

      if (driverError?.code === PG_UNIQUE_VIOLATION) {
        return {
          statusCode: HttpStatus.CONFLICT,
          message: this.uniqueViolationMessage(driverError),
          error: 'Conflict',
        };
      }

      if (driverError?.code === PG_FOREIGN_KEY_VIOLATION) {
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'İlişkili kayıt bulunamadı.',
          error: 'Bad Request',
        };
      }

      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Veritabanı isteği başarısız oldu.',
        error: 'Internal Server Error',
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Beklenmeyen bir hata oluştu.',
      error: 'Internal Server Error',
    };
  }

  /** Turns a Postgres unique-constraint failure into Turkish end-user copy. */
  private uniqueViolationMessage(driverError: PostgresDriverError): string {
    const haystack =
      `${driverError.constraint ?? ''} ${driverError.detail ?? ''}`.toLowerCase();

    if (haystack.includes('email')) {
      return 'Bu e-posta adresi zaten kullanılıyor.';
    }
    if (haystack.includes('username')) {
      return 'Bu kullanıcı adı zaten alınmış.';
    }
    if (haystack.includes('requester') || haystack.includes('addressee')) {
      return 'Bu kullanıcıya zaten bir arkadaşlık isteği gönderdin.';
    }
    if (haystack.includes('h3index') || haystack.includes('territory')) {
      return 'Bu bölge zaten kayıtlı.';
    }
    return 'Bu kayıt zaten mevcut.';
  }

  private reasonFor(statusCode: number): string {
    const name = Object.keys(HttpStatus).find(
      (key) =>
        Number(HttpStatus[key as keyof typeof HttpStatus]) === statusCode,
    );
    if (!name) {
      return 'Error';
    }
    return name
      .toLowerCase()
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  private extractRequestId(request: Request | undefined): string | undefined {
    const header = request?.headers?.['x-request-id'];
    if (Array.isArray(header)) {
      return header[0];
    }
    return typeof header === 'string' && header.length > 0 ? header : undefined;
  }

  private stringify(message: string | string[]): string {
    return Array.isArray(message) ? message.join('; ') : message;
  }
}
