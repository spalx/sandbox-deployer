import { NextFunction, Request, Response } from 'express';
import { ForbiddenError } from '@spalx/rest-pkg';

import appConfig from '@/config/app.config';

const REFUSAL = 'This request may come from the dashboard only';

// Sandboxes live on sibling addresses, which SameSite counts as the same site, so only Origin tells them from the
// dashboard. A browser names it on every POST and DELETE.
export function requireDashboardOrigin(req: Request, _res: Response, next: NextFunction): void {
  if (req.headers.origin !== appConfig.dashboard.origin) {
    throw new ForbiddenError(REFUSAL);
  }
  next();
}

// For requests that carry no cookie: a caller that is not a browser sends no Origin, and may go on.
export function refuseForeignOrigin(req: Request, _res: Response, next: NextFunction): void {
  if (req.headers.origin !== undefined && req.headers.origin !== appConfig.dashboard.origin) {
    throw new ForbiddenError(REFUSAL);
  }
  next();
}
