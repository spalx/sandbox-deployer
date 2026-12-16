import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '@spalx/rest-pkg';

import { verifyAccessToken } from '@/common/auth/access-token';
import activeUserService from '@/services/user/active-user.service';

const BEARER = /^Bearer (\S+)$/i;

// The user is read from iam rather than from the token, so a removed user or a lost role counts before it expires.
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
  if (!token) {
    throw new UnauthorizedError('Sign in first');
  }

  const { userId } = await verifyAccessToken(token);
  const user = await activeUserService.find(userId);
  if (!user) {
    throw new UnauthorizedError('Sign in first');
  }

  req.user = user;
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user?.is_admin) {
    throw new ForbiddenError('Only an administrator may do this');
  }
  next();
}
