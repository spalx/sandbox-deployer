import { randomBytes } from 'crypto';
import { logger } from '@spalx/common-loggers-pkg';
import { authService as iamAuthService, DidAuthenticateDTO } from '@spalx/iam-pkg';
import { UnauthorizedError } from '@spalx/rest-pkg';

import { answerInSteps } from '@/common/answer-in-steps';
import { verifyAccessToken } from '@/common/auth/access-token';
import { AuditAction } from '@/common/constants/audit.constants';
import { CHALLENGE_ID_BYTES, CODE_REQUEST_STEP_MS, WRONG_CODE_MESSAGE } from '@/common/constants/auth.constants';
import { isRefusal } from '@/common/unanswered-call';
import { SignInDTO } from '@/dto/auth.dto';
import { SessionTokens } from '@/interfaces/session.interface';
import auditLogService from '@/services/audit-log/audit-log.service';
import sessionRenewalService from '@/services/auth/session-renewal.service';
import signInEmailService from '@/services/email/sign-in-email.service';
import activeUserService from '@/services/user/active-user.service';

class AuthService {
  // Answers a challenge id for any address, so nobody learns here who has an account.
  requestCode(email: string): Promise<string> {
    return answerInSteps(() => this.startChallenge(email), CODE_REQUEST_STEP_MS);
  }

  async signIn({ challenge_id, mfa_code }: SignInDTO, browser: string): Promise<SessionTokens> {
    let tokens: SessionTokens;
    try {
      tokens = await iamAuthService.createToken({ challenge_id, mfa_code, fingerprints: [browser] });
    } catch (error) {
      throw isRefusal(error) ? new UnauthorizedError(WRONG_CODE_MESSAGE) : error;
    }

    await this.auditSignIn(tokens.access_token);
    return tokens;
  }

  async renewSession(refreshToken: string, browser: string): Promise<SessionTokens> {
    try {
      return await sessionRenewalService.renew(refreshToken, browser);
    } catch (error) {
      throw isRefusal(error) ? new UnauthorizedError('The session has ended. Sign in again.') : error;
    }
  }

  async signOut(refreshToken: string): Promise<void> {
    try {
      await sessionRenewalService.end(refreshToken);
    } catch (error) {
      // The browser drops its cookie either way, so the person is signed out.
      logger.error('Could not end a session at iam', { error: error instanceof Error ? error.message : String(error) });
    }
  }

  private async startChallenge(email: string): Promise<string> {
    let challenge: DidAuthenticateDTO;
    try {
      challenge = await iamAuthService.authenticate({ identity: email });
    } catch (error) {
      if (isRefusal(error)) {
        return randomBytes(CHALLENGE_ID_BYTES).toString('base64url');
      }
      throw error;
    }

    void signInEmailService.sendCode(email, challenge.mfa_code);
    return challenge.challenge_id;
  }

  private async auditSignIn(accessToken: string): Promise<void> {
    try {
      const { userId } = await verifyAccessToken(accessToken);
      const user = await activeUserService.find(userId);
      if (user) {
        auditLogService.record({ action: AuditAction.SignIn, author: user, targetId: user.id });
      }
    } catch (error) {
      logger.error('Could not write an audit entry', {
        action: AuditAction.SignIn,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

export default new AuthService();
