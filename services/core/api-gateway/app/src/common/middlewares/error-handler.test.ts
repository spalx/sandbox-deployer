import { Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '@spalx/common-loggers-pkg';
import { InternalServerError, NotFoundError } from '@spalx/rest-pkg';

import { ServiceUnavailableError } from '@/common/errors/service-unavailable.error';
import { handleError, handleNotFound } from './error-handler';

function answerTo(error: unknown): { status: number; body: unknown } {
  const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() };
  handleError(error, { method: 'GET', path: '/x' } as Request, res as unknown as Response, jest.fn());
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

describe('handleError', () => {
  it('should answer what was wrong with the input', () => {
    const { error } = z.object({ a: z.string('a is required') }).safeParse({});

    expect(answerTo(error)).toEqual({ status: 400, body: { message: 'a is required' } });
  });

  it('should keep the status and message of a refusal', () => {
    expect(answerTo(new NotFoundError('No such sandbox'))).toEqual({
      status: 404,
      body: { message: 'No such sandbox' },
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each([
    new ServiceUnavailableError(new Error('ECONNREFUSED 10.0.0.1')),
    new ServiceUnavailableError('ECONNREFUSED 10.0.0.1'),
    new InternalServerError('CircuitBreaker timeout'),
  ])('should answer 503 and log the cause of %p', (error) => {
    const answer = answerTo(error);

    expect(answer.status).toBe(503);
    expect(JSON.stringify(answer.body)).not.toContain('10.0.0.1');
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('should blame the caller for a body that cannot be read', () => {
    const error = Object.assign(new SyntaxError('Unexpected token'), { status: 400 });

    expect(answerTo(error)).toEqual({ status: 400, body: { message: 'The request body is not valid' } });
  });

  it.each([new InternalServerError('relation "users" is missing'), new Error('bug'), 'text', { status: 400 }])(
    'should hide and log the failure %p',
    (error) => {
      expect(answerTo(error)).toEqual({ status: 500, body: { message: 'Internal Server Error' } });
      expect(logger.error).toHaveBeenCalledTimes(1);
    }
  );

  it('should leave an answer that has begun to Express', () => {
    const next = jest.fn();
    const error = new Error('late');

    handleError(error, {} as Request, { headersSent: true } as Response, next);

    expect(next).toHaveBeenCalledWith(error);
  });
});

describe('handleNotFound', () => {
  it('should answer 404', () => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    handleNotFound({} as Request, res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
