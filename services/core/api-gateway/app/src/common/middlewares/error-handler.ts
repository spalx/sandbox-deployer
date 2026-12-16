import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '@spalx/common-loggers-pkg';
import { BaseError, HttpStatus } from '@spalx/rest-pkg';

import { ServiceUnavailableError } from '@/common/errors/service-unavailable.error';
import { isUnansweredCall } from '@/common/unanswered-call';

// Express's body parser marks the request's own faults, such as broken JSON, with a 4xx status.
function bodyParserStatus(error: unknown): number | null {
  const status = error instanceof Error && 'status' in error ? error.status : null;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : null;
}

export function handleError(error: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ZodError) {
    res.status(HttpStatus.BAD_REQUEST).json({ message: error.issues.map((issue) => issue.message).join(', ') });
    return;
  }

  if (error instanceof ServiceUnavailableError || isUnansweredCall(error)) {
    const unavailable = error instanceof ServiceUnavailableError ? error : new ServiceUnavailableError(error);
    logger.error('A service did not answer', {
      method: req.method,
      path: req.path,
      error: unavailable.cause instanceof Error ? unavailable.cause.message : String(unavailable.cause),
    });
    res.status(unavailable.code).json({ message: unavailable.message });
    return;
  }

  if (error instanceof BaseError && error.code < 500) {
    res.status(error.code).json({ message: error.message });
    return;
  }

  const status = bodyParserStatus(error);
  if (status) {
    res.status(status).json({ message: 'The request body is not valid' });
    return;
  }

  // Another service's failure text may name its internals, so it is logged and not shown.
  logger.error('Request failed', {
    method: req.method,
    path: req.path,
    error: error instanceof Error ? (error.stack ?? error.message) : String(error),
  });
  res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ message: 'Internal Server Error' });
}

export function handleNotFound(_req: Request, res: Response): void {
  res.status(HttpStatus.NOT_FOUND).json({ message: 'Not Found' });
}
