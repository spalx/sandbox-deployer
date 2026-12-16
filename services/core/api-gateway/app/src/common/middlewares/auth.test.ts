import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '@spalx/rest-pkg';

import { verifyAccessToken } from '@/common/auth/access-token';
import { currentUser } from '@/common/current-user';
import activeUserService from '@/services/user/active-user.service';
import { buildUser } from '../../../test/support/factories';
import { requireAdmin, requireAuth } from './auth';

jest.mock('@/common/auth/access-token');
jest.mock('@/services/user/active-user.service');

const res = {} as Response;
const requestWith = (authorization?: string): Request => ({ headers: { authorization } }) as Request;

describe('requireAuth', () => {
  let next: jest.Mock & NextFunction;

  beforeEach(() => {
    next = jest.fn();
    jest.mocked(verifyAccessToken).mockResolvedValue({ userId: 'user-1', expiresAt: 1 });
    jest.mocked(activeUserService.find).mockResolvedValue(buildUser());
  });

  it('should attach the user as iam knows them now', async () => {
    const req = requestWith('Bearer token-1');

    await requireAuth(req, res, next);

    expect(verifyAccessToken).toHaveBeenCalledWith('token-1');
    expect(currentUser(req)).toEqual(buildUser());
    expect(next).toHaveBeenCalledWith();
  });

  it.each([undefined, 'Basic abc', 'Bearer', 'Bearer a b'])('should refuse the header %p', async (header) => {
    await expect(requireAuth(requestWith(header), res, next)).rejects.toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  it('should refuse the token of a removed user', async () => {
    jest.mocked(activeUserService.find).mockResolvedValue(null);

    await expect(requireAuth(requestWith('Bearer token-1'), res, next)).rejects.toThrow(UnauthorizedError);
  });
});

describe('requireAdmin', () => {
  it('should let an administrator through only', () => {
    const next = jest.fn();

    requireAdmin({ user: buildUser({ is_admin: true }) } as Request, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(() => requireAdmin({ user: buildUser() } as Request, res, next)).toThrow(ForbiddenError);
    expect(() => requireAdmin({} as Request, res, next)).toThrow(ForbiddenError);
  });
});

describe('currentUser', () => {
  it('should refuse a request nobody signed in for', () => {
    expect(() => currentUser({} as Request)).toThrow(UnauthorizedError);
  });
});
