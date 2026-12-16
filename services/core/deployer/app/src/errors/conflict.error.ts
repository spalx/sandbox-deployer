import { BaseError } from '@spalx/rest-pkg';

export default class ConflictError extends BaseError {
  readonly code = 409;
}
