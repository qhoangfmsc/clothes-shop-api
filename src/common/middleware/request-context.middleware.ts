import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** Phần của request mà tầng sâu được biết: IP và user do JwtAuthGuard gắn sau */
export type RequestContext = { ip?: string; user?: { id: string; email: string } };

/** Ambient context (AsyncLocalStorage): nhật ký biết ai/IP nào mà không đổi chữ ký của mọi service (spec auth/0005) */
export const requestContext = new AsyncLocalStorage<RequestContext>();

/** Phải đăng ký sau body parser, nếu không context mất theo sự kiện đọc body */
export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  requestContext.run(req as unknown as RequestContext, next);
}
