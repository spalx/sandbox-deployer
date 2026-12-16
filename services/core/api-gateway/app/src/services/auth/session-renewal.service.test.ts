import { authService } from '@spalx/iam-pkg';
import { BadRequestError, UnauthorizedError } from '@spalx/rest-pkg';

import { RENEWAL_REUSE_MS } from '@/common/constants/auth.constants';
import sessionRenewalService from './session-renewal.service';

const tokens = (name: string): { access_token: string; refresh_token: string } => ({
  access_token: `access-${name}`,
  refresh_token: name,
});

describe('SessionRenewalService', () => {
  let refreshToken: jest.SpyInstance;
  let revokeToken: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    refreshToken = jest.spyOn(authService, 'refreshToken');
    revokeToken = jest.spyOn(authService, 'revokeToken').mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await jest.advanceTimersByTimeAsync(RENEWAL_REUSE_MS);
    jest.useRealTimers();
  });

  it('should bind the session to the browser', async () => {
    refreshToken.mockResolvedValue(tokens('b'));

    await sessionRenewalService.renew('a', 'Browser');

    expect(refreshToken).toHaveBeenCalledWith({
      refresh_token: 'a',
      fingerprints: ['Browser'],
      min_fingerprints_to_match: 1,
    });
  });

  it('should give tabs of one browser the same renewal for a short while', async () => {
    refreshToken.mockResolvedValueOnce(tokens('b')).mockRejectedValue(new UnauthorizedError('Reused'));

    const renewals = await Promise.all([
      sessionRenewalService.renew('a', 'Browser'),
      sessionRenewalService.renew('a', 'Browser'),
    ]);
    expect(renewals).toEqual([tokens('b'), tokens('b')]);
    expect(refreshToken).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(RENEWAL_REUSE_MS);
    await expect(sessionRenewalService.renew('a', 'Browser')).rejects.toThrow('Reused');
  });

  it('should leave another browser with the same token to iam', async () => {
    refreshToken.mockResolvedValueOnce(tokens('b')).mockRejectedValue(new UnauthorizedError('Stolen'));
    await sessionRenewalService.renew('a', 'Browser');

    await expect(sessionRenewalService.renew('a', 'Other')).rejects.toThrow('Stolen');
  });

  it('should ask again after a failed renewal', async () => {
    refreshToken.mockRejectedValueOnce(new Error('iam is down')).mockResolvedValueOnce(tokens('b'));
    await expect(sessionRenewalService.renew('a', 'Browser')).rejects.toThrow('iam is down');

    await expect(sessionRenewalService.renew('a', 'Browser')).resolves.toEqual(tokens('b'));
  });

  it('should end the newest token of the session', async () => {
    refreshToken.mockResolvedValueOnce(tokens('b')).mockResolvedValueOnce(tokens('c'));
    await sessionRenewalService.renew('a', 'Browser');
    await sessionRenewalService.renew('b', 'Browser');

    await sessionRenewalService.end('a');

    expect(revokeToken).toHaveBeenCalledWith({ refresh_token: 'c' });
  });

  it('should end the token itself when its renewal is failing', async () => {
    refreshToken.mockRejectedValueOnce(new Error('iam is down'));
    const renewal = sessionRenewalService.renew('a', 'Browser');

    await Promise.all([expect(renewal).rejects.toThrow(), sessionRenewalService.end('a')]);

    expect(revokeToken).toHaveBeenCalledWith({ refresh_token: 'a' });
  });

  it('should take a token already revoked as ended, and let a failure through', async () => {
    revokeToken.mockRejectedValueOnce(new BadRequestError('Token already revoked'));
    await expect(sessionRenewalService.end('a')).resolves.toBeUndefined();

    revokeToken.mockRejectedValueOnce(new Error('iam is down'));
    await expect(sessionRenewalService.end('a')).rejects.toThrow('iam is down');
  });
});
