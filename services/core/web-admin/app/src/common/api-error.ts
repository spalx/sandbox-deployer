import { isAxiosError } from 'axios';

import Result from './Result';

function messageOf(status: number | undefined, body: unknown): string {
  if (status === undefined) return 'The server cannot be reached. Check your connection and try again.';
  if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';

  const message = (body as { message?: unknown } | undefined)?.message;
  if (status < 500 && typeof message === 'string' && message) return message;
  return 'Something went wrong on the server. Try again in a moment.';
}

export function failure<T>(err: unknown, data?: T): Result<T> {
  const response = isAxiosError(err) ? err.response : undefined;
  return new Result<T>(false, data, [messageOf(response?.status, response?.data)], response?.status);
}

export async function resultOf<T>(request: Promise<{ data: T }>): Promise<Result<T>> {
  try {
    return new Result<T>(true, (await request).data);
  } catch (err) {
    return failure<T>(err);
  }
}
