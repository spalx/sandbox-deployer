class Result<T> {
  success: boolean;
  data: T;
  errors: string[];
  // The HTTP status of a failure; undefined when the server gave no answer.
  status?: number;

  constructor(success: boolean, data?: T, errors?: string[], status?: number) {
    this.success = success;
    this.data = data as T;
    this.errors = errors ?? [];
    this.status = status;
  }

  get message(): string {
    return this.errors.join(' ');
  }
}

export default Result;
