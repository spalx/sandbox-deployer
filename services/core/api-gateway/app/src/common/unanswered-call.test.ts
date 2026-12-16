import { TransportStatusError } from '@spalx/http-transport-adapter';
import { BadRequestError, InternalServerError, NotFoundError } from '@spalx/rest-pkg';

import { isRefusal, isUnansweredCall } from './unanswered-call';

const dropped = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });

describe('isUnansweredCall', () => {
  it.each([
    ['a service not found yet', new BadRequestError('There is no active transport. Set transport.')],
    ['a timeout', new InternalServerError('CircuitBreaker timeout')],
    ['a call refused at the door', new TransportStatusError(403, 'Unknown caller')],
    ['a dropped connection', dropped],
  ])('should be true for %s', (_title, error) => {
    expect(isUnansweredCall(error)).toBe(true);
    expect(isRefusal(error)).toBe(false);
  });

  it.each([new NotFoundError('User not found'), new Error('bug'), Object.assign(new Error('x'), { code: 'X' }), null])(
    'should be false for %p',
    (error) => {
      expect(isUnansweredCall(error)).toBe(false);
    }
  );
});

describe('isRefusal', () => {
  it('should tell a deliberate no from a failure', () => {
    expect(isRefusal(new NotFoundError('User not found'))).toBe(true);
    expect(isRefusal(new InternalServerError('broken'))).toBe(false);
    expect(isRefusal(new Error('bug'))).toBe(false);
  });
});
