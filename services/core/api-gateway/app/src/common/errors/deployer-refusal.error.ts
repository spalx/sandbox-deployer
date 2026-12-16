import { BaseError } from '@spalx/rest-pkg';

// The deployer's own answer to a request it declined, with the status it gave.
export class DeployerRefusalError extends BaseError {
  constructor(
    private readonly status: number,
    message: string
  ) {
    super(message);
  }

  get code(): number {
    return this.status;
  }
}
