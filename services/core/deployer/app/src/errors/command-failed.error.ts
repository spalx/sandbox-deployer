import { COMMAND_ERROR_MAX_LENGTH } from '@/constants/command.constants';

export default class CommandFailedError extends Error {
  constructor(
    label: string,
    readonly exitCode: number | null,
    readonly errorOutput: string
  ) {
    const detail = errorOutput.trim().slice(-COMMAND_ERROR_MAX_LENGTH);
    super(`${label} failed${detail ? `: ${detail}` : ` with status ${exitCode ?? 'unknown'}`}`);
  }
}
