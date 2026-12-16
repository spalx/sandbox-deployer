import { Request, Response } from 'express';
import { HttpStatus, UnauthorizedError } from '@spalx/rest-pkg';

import {
  SANDBOX_PASS_COOKIE,
  SANDBOX_PASS_EXPIRES_IN,
  SANDBOX_SLUG_HEADER,
} from '@/common/constants/sandbox-access.constants';
import { readCookie } from '@/common/cookies';
import appConfig from '@/config/app.config';
import { EnterSandboxSchema, SandboxSlugSchema } from '@/dto/sandbox-access.dto';
import sandboxAccessService from '@/services/sandbox/sandbox-access.service';

class SandboxAccessController {
  async check(req: Request, res: Response): Promise<void> {
    const slug = SandboxSlugSchema.safeParse(req.headers[SANDBOX_SLUG_HEADER]);
    const pass = readCookie(req, SANDBOX_PASS_COOKIE);
    if (!slug.success || !pass || !(await sandboxAccessService.isAllowed(pass, slug.data))) {
      throw new UnauthorizedError('No valid pass for this sandbox');
    }
    res.status(HttpStatus.NO_CONTENT).end();
  }

  async enter(req: Request, res: Response): Promise<void> {
    const slug = SandboxSlugSchema.safeParse(req.headers[SANDBOX_SLUG_HEADER]);
    const query = EnterSandboxSchema.safeParse(req.query);
    const entry = slug.success && query.success ? await sandboxAccessService.enter(query.data.ticket, slug.data) : null;
    if (!entry) {
      res.redirect(HttpStatus.FOUND, appConfig.dashboard.url);
      return;
    }

    // No Domain, so the browser sends it to this sandbox's address only.
    res
      .cookie(SANDBOX_PASS_COOKIE, entry.pass, {
        httpOnly: true,
        secure: entry.isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: SANDBOX_PASS_EXPIRES_IN * 1000,
      })
      .redirect(HttpStatus.FOUND, '/');
  }
}

export default new SandboxAccessController();
