import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

/**
 * Logs one line per HTTP request: `GET /api/v1/runs -> 200 (12ms)`.
 * Failures are logged by the AllExceptionsFilter, so here we only note the
 * elapsed time and let the error propagate.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const method = request.method;
    const path = request.originalUrl ?? request.url;
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(
            `${method} ${path} -> ${response.statusCode} (${Date.now() - startedAt}ms)`,
          );
        },
        error: (error: unknown) => {
          const status =
            typeof (error as { status?: number })?.status === 'number'
              ? (error as { status: number }).status
              : 500;
          this.logger.log(
            `${method} ${path} -> ${status} (${Date.now() - startedAt}ms)`,
          );
        },
      }),
    );
  }
}
