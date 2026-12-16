import { Request, Response } from 'express';
import { UnauthorizedError } from '@spalx/rest-pkg';

import authService from '@/services/auth/auth.service';
import authController from './auth.controller';

jest.mock('@/services/auth/auth.service');

const SECURE = '__Host-refresh_token';
const tokens = { access_token: 'access', refresh_token: 'refresh' };

type ResponseMock = Record<'json' | 'cookie' | 'clearCookie' | 'status' | 'end', jest.Mock>;

function buildResponse(): ResponseMock & Response {
  const res: Partial<ResponseMock> = {};
  for (const name of ['json', 'cookie', 'clearCookie', 'status', 'end'] as const) {
    res[name] = jest.fn().mockReturnValue(res);
  }
  return res as ResponseMock & Response;
}

const request = (body: unknown, cookie?: string): Request =>
  ({ body, headers: { cookie, 'user-agent': 'Browser/1.0' } }) as unknown as Request;

describe('AuthController', () => {
  it('should answer the challenge id on its own', async () => {
    jest.mocked(authService.requestCode).mockResolvedValue('challenge');
    const res = buildResponse();

    await authController.requestCode(request({ identity: 'Ada@Example.com' }), res);

    expect(authService.requestCode).toHaveBeenCalledWith('ada@example.com');
    expect(res.json).toHaveBeenCalledWith('challenge');
  });

  it('should keep the refresh token in a cookie and out of the body', async () => {
    jest.mocked(authService.signIn).mockResolvedValue(tokens);
    const res = buildResponse();

    await authController.signIn(request({ challenge_id: 'c', mfa_code: ' code ' }), res);

    expect(authService.signIn).toHaveBeenCalledWith({ challenge_id: 'c', mfa_code: 'code' }, 'Browser/');
    expect(res.cookie).toHaveBeenCalledWith(SECURE, 'refresh', {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 604_800_000,
    });
    expect(res.json).toHaveBeenCalledWith({ access_token: 'access' });
  });

  it('should refuse input of the wrong shape before anything else', async () => {
    await expect(authController.signIn(request({ challenge_id: 'c' }), buildResponse())).rejects.toThrow(
      'mfa_code is required'
    );
    await expect(authController.requestCode(request(undefined), buildResponse())).rejects.toThrow();
    expect(authService.signIn).not.toHaveBeenCalled();
  });

  it('should drop the cookie of an ended session only', async () => {
    const renew = jest.mocked(authService.renewSession).mockResolvedValueOnce(tokens);
    const renewed = buildResponse();
    await authController.refresh(request(undefined, `${SECURE}=old`), renewed);
    expect(renewed.cookie).toHaveBeenCalledWith(SECURE, 'refresh', expect.any(Object));

    renew.mockRejectedValueOnce(new Error('iam is down'));
    const unsure = buildResponse();
    await expect(authController.refresh(request(undefined, `${SECURE}=old`), unsure)).rejects.toThrow('iam is down');
    expect(unsure.clearCookie).not.toHaveBeenCalled();

    renew.mockRejectedValueOnce(new UnauthorizedError('ended'));
    const ended = buildResponse();
    await expect(authController.refresh(request(undefined, `${SECURE}=old`), ended)).rejects.toThrow('ended');
    expect(ended.clearCookie).toHaveBeenCalledTimes(1);
  });

  it('should refuse to renew without a cookie', async () => {
    await expect(authController.refresh(request(undefined), buildResponse())).rejects.toThrow(UnauthorizedError);
  });

  it('should sign out with or without a session', async () => {
    const res = buildResponse();

    await authController.signOut(request(undefined, `${SECURE}=old`), res);
    await authController.signOut(request(undefined), res);

    expect(authService.signOut).toHaveBeenCalledTimes(1);
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
    expect(res.status).toHaveBeenCalledWith(204);
  });

  it('should use a plain name without Secure over http, where browsers refuse the prefix', async () => {
    const dashboardUrl = process.env.DASHBOARD_URL;
    process.env.DASHBOARD_URL = 'http://localhost:8080';
    const res = buildResponse();

    await jest.isolateModulesAsync(async () => {
      const { default: service } = await import('@/services/auth/auth.service');
      jest.mocked(service.signIn).mockResolvedValue(tokens);
      const { default: controller } = await import('./auth.controller');
      await controller.signIn(request({ challenge_id: 'c', mfa_code: 'code' }), res);
    });
    process.env.DASHBOARD_URL = dashboardUrl;

    expect(res.cookie).toHaveBeenCalledWith('refresh_token', 'refresh', expect.objectContaining({ secure: false }));
  });
});
