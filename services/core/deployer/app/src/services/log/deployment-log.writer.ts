import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { plainText } from '@/common/plain-text';
import { LOG_FLUSH_INTERVAL_MS, LOG_MAX_LENGTH, LOG_PART_MAX_LENGTH } from '@/constants/log.constants';
import { DeploymentLogPartDTO } from '@/dto/deployment-log.dto';
import { LogSource, StoredPart } from '@/interfaces/deployment-log.interface';
import deploymentLogRepository from '@/repositories/deployment-log.repository';
import sandboxRepository from '@/repositories/sandbox.repository';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import LogSanitizer from '@/services/log/log-sanitizer';

// Stores and announces a deployment's log, about once a second while it grows.
export default class DeploymentLogWriter {
  private buffer = '';
  private endsLine = true;
  private sequence = 0;
  private stored: StoredPart[] = [];
  private storedLength = 0;
  private flushing: Promise<void> = Promise.resolve();
  private readonly timer: NodeJS.Timeout;

  constructor(private readonly source: LogSource) {
    this.timer = setInterval(() => void this.flush(), LOG_FLUSH_INTERVAL_MS);
  }

  writeLine(text: string): void {
    this.append(`${this.endsLine ? '' : '\n'}${plainText(text, this.source.secrets)}\n`);
  }

  // Gives the command a place to write to, and adds what is still held back once it has ended.
  async capture<T>(run: (onOutput: (chunk: Buffer) => void) => Promise<T>): Promise<T> {
    const sanitizer = new LogSanitizer(this.source.secrets);
    try {
      return await run((chunk) => this.append(sanitizer.write(chunk)));
    } finally {
      this.append(sanitizer.end());
    }
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }

  private append(text: string): void {
    if (text) {
      this.buffer += text;
      this.endsLine = text.endsWith('\n');
    }
  }

  private flush(): Promise<void> {
    this.flushing = this.flushing.then(async () => {
      try {
        await this.store(this.takeParts());
      } catch (error) {
        logger.error('A part of a deployment log could not be stored', {
          deployment_id: this.source.deploymentId,
          error: errorMessage(error),
        });
      }
    });
    return this.flushing;
  }

  private takeParts(): DeploymentLogPartDTO[] {
    const parts: DeploymentLogPartDTO[] = [];
    for (let start = 0; start < this.buffer.length; start += LOG_PART_MAX_LENGTH) {
      this.sequence += 1;
      parts.push({ sequence: this.sequence, text: this.buffer.slice(start, start + LOG_PART_MAX_LENGTH) });
    }
    this.buffer = '';
    return parts;
  }

  private async store(parts: DeploymentLogPartDTO[]): Promise<void> {
    if (!parts.length) {
      return;
    }

    const { deploymentId, sandboxId } = this.source;
    await deploymentLogRepository.append(deploymentId, parts);
    await this.trim(parts);

    // Read each time, since the owner can change the visibility during a deployment.
    const sandbox = await sandboxRepository.findById(sandboxId);
    if (!sandbox) {
      return;
    }
    for (const part of parts) {
      void eventBroadcaster.didAppendLog({
        sandbox_id: sandboxId,
        owner_id: sandbox.owner_id,
        is_public: sandbox.is_public,
        deployment_id: deploymentId,
        ...part,
      });
    }
  }

  // Drops the oldest parts of a log that is too long: what went wrong is usually at its end.
  private async trim(added: DeploymentLogPartDTO[]): Promise<void> {
    for (const { sequence, text } of added) {
      this.stored.push({ sequence, length: text.length });
      this.storedLength += text.length;
    }

    let removed: StoredPart | undefined;
    while (this.storedLength > LOG_MAX_LENGTH) {
      removed = this.stored.shift();
      this.storedLength -= removed?.length ?? this.storedLength;
    }
    if (removed) {
      await deploymentLogRepository.trim(this.source.deploymentId, removed.sequence);
    }
  }
}
