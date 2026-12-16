import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';

import { failure, resultOf } from './api-error';

function refusal(status: number, data: unknown) {
  return new AxiosError('Refused', undefined, undefined, null, { status, data } as AxiosResponse);
}

describe('failure', () => {
  it("keeps the server's message and the status", () => {
    const result = failure(refusal(409, { message: 'No spot is free' }));

    expect(result).toMatchObject({ success: false, status: 409, message: 'No spot is free' });
  });

  it.each([
    [refusal(500, { message: 'stack trace' }), 'Something went wrong on the server. Try again in a moment.'],
    [refusal(400, 'text'), 'Something went wrong on the server. Try again in a moment.'],
    [refusal(429, { message: 'Too Many Requests' }), 'Too many attempts. Wait a few minutes and try again.'],
    [new AxiosError('Network Error'), 'The server cannot be reached. Check your connection and try again.'],
    [new Error('other'), 'The server cannot be reached. Check your connection and try again.'],
  ])('explains the rest in plain words', (error, message) => {
    expect(failure(error).message).toBe(message);
  });
});

describe('resultOf', () => {
  it('holds the data of an answer', async () => {
    expect(await resultOf(Promise.resolve({ data: 1 }))).toMatchObject({ success: true, data: 1, message: '' });
  });
});
