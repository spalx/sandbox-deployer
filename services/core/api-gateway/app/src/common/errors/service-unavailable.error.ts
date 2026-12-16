import { BaseError, HttpStatus } from '@spalx/rest-pkg';

import { UNAVAILABLE_MESSAGE } from '@/common/constants/dependency.constants';

export class ServiceUnavailableError extends BaseError {
  readonly code = HttpStatus.SERVICE_UNAVAILABLE;

  constructor(cause: unknown) {
    super(UNAVAILABLE_MESSAGE);
    this.cause = cause;
  }
}
