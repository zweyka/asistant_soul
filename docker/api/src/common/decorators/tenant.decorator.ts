import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Декоратор для извлечения tenantId из заголовка X-Tenant-Id.
 * Используется в контроллерах: @TenantId() tenantId: string
 */
export const TenantId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return request.headers['x-tenant-id'] || 'default';
  },
);
