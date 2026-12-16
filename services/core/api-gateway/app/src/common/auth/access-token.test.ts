import { generateKeyPairSync } from 'crypto';
import { SignJWT } from 'jose';
import { authService } from '@spalx/iam-pkg';
import { UnauthorizedError } from '@spalx/rest-pkg';

import { accessTokenFor, iamKeySet } from '../../../test/support/iam-keys';

const MINUTE_MS = 60_000;

describe('verifyAccessToken', () => {
  let verifyAccessToken: (token: string) => Promise<{ userId: string; expiresAt: number }>;
  let getJWKS: jest.SpyInstance;

  // A fresh copy each time, since it keeps iam's keys for the life of the process.
  beforeEach(async () => {
    getJWKS = jest.spyOn(authService, 'getJWKS').mockImplementation(() => iamKeySet());
    await jest.isolateModulesAsync(async () => {
      jest.doMock('@spalx/iam-pkg', () => ({ authService, JWT_KEY_ALGORITHM: 'ES256' }));
      jest.doMock('@spalx/rest-pkg', () => ({ UnauthorizedError }));
      verifyAccessToken = (await import('./access-token')).verifyAccessToken;
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should answer whose token it is and when it ends, asking for the keys once', async () => {
    const token = await accessTokenFor('user-1', { expiresInSeconds: 60 });

    const claims = await Promise.all([verifyAccessToken(token), verifyAccessToken(token)]);

    expect(claims[0].userId).toBe('user-1');
    expect(Math.abs(claims[0].expiresAt - Date.now() - MINUTE_MS)).toBeLessThan(2_000);
    expect(getJWKS).toHaveBeenCalledTimes(1);
  });

  it('should refuse an expired token, a forged one and nonsense', async () => {
    const stranger = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;

    await expect(verifyAccessToken(await accessTokenFor('1', { expiresInSeconds: -5 }))).rejects.toThrow(
      'Token expired'
    );
    await expect(verifyAccessToken(await accessTokenFor('1', { privateKey: stranger }))).rejects.toThrow(
      UnauthorizedError
    );
    await expect(verifyAccessToken('nonsense')).rejects.toThrow('Invalid token');
  });

  it('should refuse a token without a user, signed with a secret of ours instead of the key of iam', async () => {
    const token = await new SignJWT({ user: { id: '1' } })
      .setProtectedHeader({ alg: 'HS256', kid: 'test-key' })
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('s'.repeat(32)));

    await expect(verifyAccessToken(token)).rejects.toThrow(UnauthorizedError);
    await expect(verifyAccessToken(await accessTokenFor(''))).rejects.toThrow('Invalid token');
  });

  it('should let a failure to fetch the keys through, and ask again next time', async () => {
    getJWKS.mockRejectedValueOnce(new Error('iam is down'));
    const token = await accessTokenFor('user-1');

    await expect(verifyAccessToken(token)).rejects.toThrow('iam is down');
    await expect(verifyAccessToken(token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('should fetch the keys again for a newer key, though not for every made-up one', async () => {
    const rotated = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    await verifyAccessToken(await accessTokenFor('user-1'));
    const token = await accessTokenFor('user-1', { privateKey: rotated.privateKey, kid: 'next' });

    getJWKS.mockImplementation(() => iamKeySet(rotated.publicKey, 'next'));
    await expect(verifyAccessToken(token)).rejects.toThrow(UnauthorizedError);
    expect(getJWKS).toHaveBeenCalledTimes(1);

    jest.useFakeTimers({ now: Date.now() + MINUTE_MS, doNotFake: ['nextTick', 'setImmediate'] });
    await expect(verifyAccessToken(token)).resolves.toMatchObject({ userId: 'user-1' });
    expect(getJWKS).toHaveBeenCalledTimes(2);
  });

  it('should refresh old keys in the background and keep them when iam is down', async () => {
    const token = await accessTokenFor('user-1', { expiresInSeconds: 3_600 });
    await verifyAccessToken(token);
    getJWKS.mockRejectedValue(new Error('iam is down'));
    jest.useFakeTimers({ now: Date.now() + 11 * MINUTE_MS, doNotFake: ['nextTick', 'setImmediate'] });

    await expect(verifyAccessToken(token)).resolves.toMatchObject({ userId: 'user-1' });
    expect(getJWKS).toHaveBeenCalledTimes(2);
  });
});
