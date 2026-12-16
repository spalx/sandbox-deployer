import { BaseError, HttpStatus } from '@spalx/rest-pkg';

export class ConflictError extends BaseError {
  readonly code = HttpStatus.CONFLICT;
}
