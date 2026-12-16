export interface CommandOptions {
  // Names the command in an error, in place of its arguments.
  label: string;
  input?: string;
  env?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  // Receives the output as it arrives. It is then not kept for the result.
  onOutput?: (chunk: Buffer) => void;
}
