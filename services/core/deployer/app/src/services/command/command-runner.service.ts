import { spawn } from 'child_process';

import { commandEnvironment } from '@/config/command.config';
import { COMMAND_KILL_DELAY_MS, COMMAND_OUTPUT_MAX_BYTES } from '@/constants/command.constants';
import CommandFailedError from '@/errors/command-failed.error';
import { CommandOptions } from '@/interfaces/command.interface';

class CommandRunner {
  // Runs a program without a shell and returns what it wrote to its standard output.
  run(command: string, args: readonly string[], options: CommandOptions): Promise<string> {
    const limits = [options.signal, options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined];
    const signal = AbortSignal.any(limits.filter((limit) => limit !== undefined));

    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(this.abortError(signal, options));
        return;
      }

      const child = spawn(command, [...args], { shell: false, env: commandEnvironment(options.env) });
      const output: Buffer[] = [];
      const errorOutput: Buffer[] = [];
      let outputBytes = 0;
      let killTimer: NodeJS.Timeout | undefined;

      const abort = (): void => {
        child.kill('SIGTERM');
        killTimer = setTimeout(() => child.kill('SIGKILL'), COMMAND_KILL_DELAY_MS);
      };
      const settle = (act: () => void): void => {
        signal.removeEventListener('abort', abort);
        clearTimeout(killTimer);
        act();
      };
      const keep = (chunks: Buffer[], chunk: Buffer): void => {
        outputBytes += chunk.length;
        if (outputBytes <= COMMAND_OUTPUT_MAX_BYTES) {
          chunks.push(chunk);
        }
      };

      signal.addEventListener('abort', abort, { once: true });
      child.stdout.on('data', (chunk: Buffer) => (options.onOutput ? options.onOutput(chunk) : keep(output, chunk)));
      child.stderr.on('data', (chunk: Buffer) => {
        options.onOutput?.(chunk);
        keep(errorOutput, chunk);
      });
      // A command that ends without reading its input breaks the pipe; its exit status tells what happened.
      child.stdin.on('error', () => undefined);
      child.stdin.end(options.input);
      child.on('error', (error) => settle(() => reject(error)));
      child.on('close', (exitCode) =>
        settle(() => {
          if (signal.aborted) {
            reject(this.abortError(signal, options));
          } else if (exitCode !== 0) {
            reject(new CommandFailedError(options.label, exitCode, Buffer.concat(errorOutput).toString('utf8')));
          } else {
            resolve(Buffer.concat(output).toString('utf8'));
          }
        })
      );
    });
  }

  private abortError(signal: AbortSignal, { label, signal: given }: CommandOptions): unknown {
    return given?.aborted ? signal.reason : new Error(`${label} took too long`);
  }
}

export default new CommandRunner();
