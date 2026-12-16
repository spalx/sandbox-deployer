import { Request } from 'express';
import { UnauthorizedError } from '@spalx/rest-pkg';

import { User } from '@/interfaces/user.interface';

export function currentUser(req: Request): User {
  if (!req.user) {
    throw new UnauthorizedError('Sign in first');
  }
  return req.user;
}
