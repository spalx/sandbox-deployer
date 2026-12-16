import { TransportStatusError } from '@spalx/http-transport-adapter';
import { BaseError } from '@spalx/rest-pkg';

import { NETWORK_ERROR_CODE, UNANSWERED_CALL_MESSAGES } from '@/common/constants/dependency.constants';

// Tells a call that another service never handled (not found, refused at the door, timed out, dropped) from one it
// answered with an error.
export function isUnansweredCall(error: unknown): boolean {
  if (error instanceof TransportStatusError) {
    return true;
  }
  if (error instanceof BaseError) {
    return UNANSWERED_CALL_MESSAGES.some((message) => error.message.startsWith(message));
  }
  return error instanceof Error && 'code' in error && NETWORK_ERROR_CODE.test(String(error.code));
}

// Another service's deliberate "no", as opposed to its failure.
export function isRefusal(error: unknown): boolean {
  return error instanceof BaseError && error.code < 500 && !isUnansweredCall(error);
}
