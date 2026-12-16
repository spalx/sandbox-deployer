import { CookieOptions, Request, Response } from 'express';
import { HttpStatus, UnauthorizedError } from '@spalx/rest-pkg';

import { PLAIN_REFRESH_COOKIE, SECURE_REFRESH_COOKIE } from '@/common/constants/auth.constants';
import { readCookie } from '@/common/cookies';
import { requestBrowser } from '@/common/request-browser';
import appConfig from '@/config/app.config';
import { RequestCodeSchema, SignInSchema } from '@/dto/auth.dto';
import { SessionTokens } from '@/interfaces/session.interface';
import authService from '@/services/auth/auth.service';

class AuthController {
  private readonly cookieName = appConfig.dashboard.isHttps ? SECURE_REFRESH_COOKIE : PLAIN_REFRESH_COOKIE;

  private readonly cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: appConfig.dashboard.isHttps,
    sameSite: 'strict',
    path: '/',
  };

  async requestCode(req: Request, res: Response): Promise<void> {
    const { identity } = RequestCodeSchema.parse(req.body);
    res.json(await authService.requestCode(identity));
  }

  async signIn(req: Request, res: Response): Promise<void> {
    const data = SignInSchema.parse(req.body);
    this.answer(res, await authService.signIn(data, requestBrowser(req)));
  }

  async refresh(req: Request, res: Response): Promise<void> {
    const refreshToken = readCookie(req, this.cookieName);
    if (!refreshToken) {
      throw new UnauthorizedError('Sign in first');
    }

    try {
      this.answer(res, await authService.renewSession(refreshToken, requestBrowser(req)));
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        res.clearCookie(this.cookieName, this.cookieOptions);
      }
      throw error;
    }
  }

  async signOut(req: Request, res: Response): Promise<void> {
    const refreshToken = readCookie(req, this.cookieName);
    if (refreshToken) {
      await authService.signOut(refreshToken);
    }
    res.clearCookie(this.cookieName, this.cookieOptions).status(HttpStatus.NO_CONTENT).end();
  }

  private answer(res: Response, tokens: SessionTokens): void {
    res
      .cookie(this.cookieName, tokens.refresh_token, {
        ...this.cookieOptions,
        maxAge: appConfig.refreshTokenExpiresIn * 1000,
      })
      .json({ access_token: tokens.access_token });
  }
}

export default new AuthController();
