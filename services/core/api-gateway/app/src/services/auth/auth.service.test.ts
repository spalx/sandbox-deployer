import { logger } from '@spalx/common-loggers-pkg';
import { authService as iamAuthService } from '@spalx/iam-pkg';
import { BadRequestError, InternalServerError, NotFoundError, UnauthorizedError } from '@spalx/rest-pkg';

import { verifyAccessToken } from '@/common/auth/access-token';
import auditLogService from '@/services/audit-log/audit-log.service';
import signInEmailService from '@/services/email/sign-in-email.service';
import activeUserService from '@/services/user/active-user.service';
import { buildUser, OWNER_ID } from '../../../test/support/factories';
import authService from './auth.service';
import sessionRenewalService from './session-renewal.service';

jest.mock('@/common/answer-in-steps', () => ({ answerInSteps: (task: () => Promise<unknown>) => task() }));
jest.mock('@/common/auth/access-token');
jest.mock('@/services/audit-log/audit-log.service');
jest.mock('@/services/email/sign-in-email.service');
jest.mock('@/services/user/active-user.service');
jest.mock('./session-renewal.service');

const tokens = { access_token: 'access', refresh_token: 'refresh' };
const unavailable = new InternalServerError('CircuitBreaker timeout');

describe('AuthService - requestCode', () => {
  it('should email the code and answer its challenge', async () => {
    jest.spyOn(iamAuthService, 'authenticate').mockResolvedValue({ challenge_id: 'challenge', mfa_code: 'code' });

    expect(await authService.requestCode('ada@example.com')).toBe('challenge');
    expect(signInEmailService.sendCode).toHaveBeenCalledWith('ada@example.com', 'code');
  });

  it.each([new NotFoundError('User not found'), new BadRequestError('User is not active')])(
    'should answer a made-up challenge and send nothing on %p',
    async (refusal) => {
      jest.spyOn(iamAuthService, 'authenticate').mockRejectedValue(refusal);

      const [first, second] = [
        await authService.requestCode('a@example.com'),
        await authService.requestCode('a@example.com'),
      ];

      // iam's challenge ids are 32 random bytes in base64url.
      expect(first).toMatch(/^[\w-]{43}$/);
      expect(second).not.toBe(first);
      expect(signInEmailService.sendCode).not.toHaveBeenCalled();
    }
  );

  it('should not hide that iam is down', async () => {
    jest.spyOn(iamAuthService, 'authenticate').mockRejectedValue(unavailable);

    await expect(authService.requestCode('a@example.com')).rejects.toBe(unavailable);
  });
});

describe('AuthService - signIn', () => {
  const data = { challenge_id: 'challenge', mfa_code: 'code' };

  beforeEach(() => {
    jest.spyOn(iamAuthService, 'createToken').mockResolvedValue(tokens);
    jest.mocked(verifyAccessToken).mockResolvedValue({ userId: OWNER_ID, expiresAt: 1 });
    jest.mocked(activeUserService.find).mockResolvedValue(buildUser());
  });

  it('should start a session bound to the browser and record it', async () => {
    expect(await authService.signIn(data, 'Browser')).toEqual(tokens);

    expect(iamAuthService.createToken).toHaveBeenCalledWith({ ...data, fingerprints: ['Browser'] });
    expect(auditLogService.record).toHaveBeenCalledWith({
      action: 'user.signIn',
      author: buildUser(),
      targetId: OWNER_ID,
    });
  });

  it.each([new NotFoundError('Auth code not found'), new UnauthorizedError('MFA code expired')])(
    'should say the code is wrong or expired on %p',
    async (refusal) => {
      jest.mocked(iamAuthService.createToken).mockRejectedValue(refusal);

      await expect(authService.signIn(data, 'Browser')).rejects.toMatchObject({
        code: 401,
        message: 'The code is wrong or has expired',
      });
    }
  );

  it('should not blame the code when iam is down', async () => {
    jest.mocked(iamAuthService.createToken).mockRejectedValue(unavailable);

    await expect(authService.signIn(data, 'Browser')).rejects.toBe(unavailable);
  });

  it('should sign in even when the entry cannot be recorded', async () => {
    jest.mocked(verifyAccessToken).mockRejectedValueOnce(new Error('no keys')).mockRejectedValueOnce('no keys');
    expect(await authService.signIn(data, 'Browser')).toEqual(tokens);
    expect(await authService.signIn(data, 'Browser')).toEqual(tokens);
    expect(logger.error).toHaveBeenCalledTimes(2);

    jest.mocked(activeUserService.find).mockResolvedValue(null);
    expect(await authService.signIn(data, 'Browser')).toEqual(tokens);
    expect(auditLogService.record).not.toHaveBeenCalled();
  });
});

describe('AuthService - sessions', () => {
  it('should renew a session, and tell an ended one from a failure', async () => {
    const renew = jest.mocked(sessionRenewalService.renew).mockResolvedValueOnce(tokens);
    expect(await authService.renewSession('refresh', 'Browser')).toEqual(tokens);

    renew.mockRejectedValueOnce(new NotFoundError('Refresh token not found'));
    await expect(authService.renewSession('refresh', 'Browser')).rejects.toBeInstanceOf(UnauthorizedError);

    renew.mockRejectedValueOnce(unavailable);
    await expect(authService.renewSession('refresh', 'Browser')).rejects.toBe(unavailable);
  });

  it('should sign out even when iam does not answer', async () => {
    const end = jest.mocked(sessionRenewalService.end).mockRejectedValueOnce(unavailable).mockRejectedValueOnce('down');
    await authService.signOut('refresh');
    await authService.signOut('refresh');

    expect(end).toHaveBeenCalledWith('refresh');
    expect(logger.error).toHaveBeenCalledTimes(2);
  });
});
