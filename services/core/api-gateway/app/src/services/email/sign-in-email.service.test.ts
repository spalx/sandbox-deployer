import { logger } from '@spalx/common-loggers-pkg';
import { emailDeliveryService } from '@spalx/email-delivery-pkg';

import signInEmailService from './sign-in-email.service';

describe('SignInEmailService - sendCode', () => {
  it('should send the code to the address', async () => {
    const sendEmail = jest.spyOn(emailDeliveryService, 'sendEmail').mockResolvedValue(undefined);

    await signInEmailService.sendCode('ada@example.com', 'A1b2C3');

    expect(sendEmail).toHaveBeenCalledWith({
      from: 'noreply@example.com',
      to: ['ada@example.com'],
      subject: 'Your sign-in code',
      body: expect.stringContaining('A1b2C3'),
    });
  });

  it.each([new Error('down'), 'down'])('should log a failure without the code or the address (%p)', async (failure) => {
    jest.spyOn(emailDeliveryService, 'sendEmail').mockRejectedValue(failure);

    await signInEmailService.sendCode('ada@example.com', 'A1b2C3');

    expect(logger.error).toHaveBeenCalledWith('Could not send a sign-in code', { error: 'down' });
  });
});
