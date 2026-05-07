import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { trace } from '@opentelemetry/api';

/**
 * Оборачивает все успешные ответы в единый envelope:
 * { success: true, data: ..., traceId: ... }
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const activeSpan = trace.getActiveSpan();
    const traceId = activeSpan?.spanContext().traceId;

    return next.handle().pipe(
      map((data) => ({
        success: true,
        data,
        traceId,
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
