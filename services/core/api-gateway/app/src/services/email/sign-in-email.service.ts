import { emailDeliveryService } from '@spalx/email-delivery-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import appConfig from '@/config/app.config';

class SignInEmailService {
  // Never fails: the person asking is told the same either way, and can ask again.
  async sendCode(to: string, code: string): Promise<void> {
    try {
      await emailDeliveryService.sendEmail({
        from: appConfig.email.from,
        to: [to],
        subject: 'Your sign-in code',
        body:
          `<p>Your sign-in code is <strong>${code}</strong></p>` +
          '<p>It works once and expires soon. If you did not ask for it, ignore this email.</p>',
      });
    } catch (error) {
      logger.error('Could not send a sign-in code', { error: error instanceof Error ? error.message : String(error) });
    }
  }
}

export default new SignInEmailService();
