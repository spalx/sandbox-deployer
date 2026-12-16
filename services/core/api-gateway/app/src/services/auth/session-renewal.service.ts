import { createHash } from 'crypto';
import { authService as iamAuthService } from '@spalx/iam-pkg';

import { RENEWAL_REUSE_MS } from '@/common/constants/auth.constants';
import { isRefusal } from '@/common/unanswered-call';
import { SessionRenewal, SessionTokens } from '@/interfaces/session.interface';

class SessionRenewalService {
  private readonly renewals = new Map<string, SessionRenewal>();

  async renew(refreshToken: string, browser: string): Promise<SessionTokens> {
    const key = this.keyOf(refreshToken);
    const recent = this.renewals.get(key);
    if (recent?.browser === browser) {
      return recent.tokens;
    }

    const tokens = iamAuthService.refreshToken({
      refresh_token: refreshToken,
      fingerprints: [browser],
      min_fingerprints_to_match: 1,
    });
    if (recent) {
      return tokens;
    }
    this.renewals.set(key, { browser, tokens });
    void this.forgetLater(key, tokens);
    return tokens;
  }

  // Ends the session the token belongs to, even when another tab has just renewed it.
  async end(refreshToken: string): Promise<void> {
    const current = await this.latestOf(refreshToken);
    try {
      await iamAuthService.revokeToken({ refresh_token: current });
    } catch (error) {
      // A token iam doesn't know, or has revoked already, is as good as ended.
      if (!isRefusal(error)) {
        throw error;
      }
    }
  }

  private async latestOf(refreshToken: string): Promise<string> {
    const key = this.keyOf(refreshToken);
    const renewal = this.renewals.get(key);
    if (!renewal) {
      return refreshToken;
    }

    this.renewals.delete(key);
    try {
      const { refresh_token: next } = await renewal.tokens;
      return await this.latestOf(next);
    } catch {
      // The renewal failed, so the token was not replaced.
      return refreshToken;
    }
  }

  private async forgetLater(key: string, tokens: Promise<SessionTokens>): Promise<void> {
    try {
      await tokens;
      setTimeout(() => this.renewals.delete(key), RENEWAL_REUSE_MS).unref();
    } catch {
      // The caller gets the error; the next request asks iam again.
      this.renewals.delete(key);
    }
  }

  private keyOf(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }
}

export default new SessionRenewalService();
