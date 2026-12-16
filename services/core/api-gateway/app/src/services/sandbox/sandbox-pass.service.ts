import { errors, jwtVerify, SignJWT } from 'jose';

import {
  SANDBOX_PASS_ALGORITHM,
  SANDBOX_PASS_AUDIENCE,
  SANDBOX_PASS_EXPIRES_IN,
} from '@/common/constants/sandbox-access.constants';
import appConfig from '@/config/app.config';
import { SandboxPassSchema } from '@/dto/sandbox-access.dto';
import { SandboxPass } from '@/interfaces/sandbox-access.interface';

class SandboxPassService {
  private readonly key = new TextEncoder().encode(appConfig.sandboxPassSecret);

  issue({ sub, slug }: SandboxPass): Promise<string> {
    return new SignJWT({ slug })
      .setProtectedHeader({ alg: SANDBOX_PASS_ALGORITHM })
      .setSubject(sub)
      .setAudience(SANDBOX_PASS_AUDIENCE)
      .setExpirationTime(Math.floor(Date.now() / 1000) + SANDBOX_PASS_EXPIRES_IN)
      .sign(this.key);
  }

  // Null for a pass that is forged, altered or expired.
  async verify(pass: string): Promise<SandboxPass | null> {
    try {
      const { payload } = await jwtVerify(pass, this.key, {
        algorithms: [SANDBOX_PASS_ALGORITHM],
        audience: SANDBOX_PASS_AUDIENCE,
        requiredClaims: ['exp', 'sub'],
      });
      return SandboxPassSchema.safeParse(payload).data ?? null;
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        return null;
      }
      throw error;
    }
  }
}

export default new SandboxPassService();
