import { SignJWT } from 'jose';

import appConfig from '@/config/app.config';
import sandboxPassService from './sandbox-pass.service';

const pass = { sub: 'user-1', slug: 'abcd1234' };
const key = new TextEncoder().encode(appConfig.sandboxPassSecret);

function sign(claims: object, { audience = 'sandbox-pass', secret = key, expires = '1h' } = {}): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(audience)
    .setExpirationTime(expires)
    .sign(secret);
}

describe('SandboxPassService', () => {
  it('should read back the pass it issued', async () => {
    expect(await sandboxPassService.verify(await sandboxPassService.issue(pass))).toEqual(pass);
  });

  it('should last 8 hours', async () => {
    const payload = (await sandboxPassService.issue(pass)).split('.')[1];
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { exp: number };

    expect(Math.abs(exp - Date.now() / 1000 - 8 * 3_600)).toBeLessThan(5);
  });

  it('should refuse anything else', async () => {
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.e30.`;

    const refused = await Promise.all(
      [
        'nonsense',
        unsigned,
        await sign(pass, { secret: new TextEncoder().encode('another-secret-of-enough-length!') }),
        await sign(pass, { audience: 'something-else' }),
        await sign(pass, { expires: '-1s' }),
        await sign({ sub: 'user-1' }),
        await sign({ slug: 'abcd1234' }),
      ].map((value) => sandboxPassService.verify(value))
    );

    expect(refused).toEqual(refused.map(() => null));
  });
});
