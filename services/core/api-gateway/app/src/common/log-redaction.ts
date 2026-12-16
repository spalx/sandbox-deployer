import { httpLogger, kafkaLogger, logger } from '@spalx/common-loggers-pkg';

import { LOG_FIELD_PATTERNS, LOG_VALUE_PATTERN, REDACTED } from '@/common/constants/log-redaction.constants';

// The line winston writes: set by the logger's printf format, before any transport format runs.
const MESSAGE = Symbol.for('message');

export function redactSensitiveFields(line: string): string {
  return line
    .replace(LOG_FIELD_PATTERNS.escaped, (_match, key: string) => `\\"${key}\\":\\"${REDACTED}\\"`)
    .replace(LOG_FIELD_PATTERNS.plain, (_match, key: string) => `"${key}":"${REDACTED}"`)
    .replace(LOG_VALUE_PATTERN, (_match, key: string) => `${key}=${REDACTED}`);
}

// Attached to every transport of the shared loggers: a transport's format runs on the finished line.
export function redactSensitiveLogFields(): void {
  for (const target of [logger, kafkaLogger, httpLogger]) {
    for (const transport of target.transports) {
      const existing = transport.format;
      transport.format = {
        transform(info, opts) {
          const formatted = existing ? existing.transform(info, opts ?? existing.options) : info;
          if (!formatted || typeof formatted === 'boolean') {
            return formatted;
          }

          const record = formatted as unknown as Record<string | symbol, unknown>;
          for (const field of [MESSAGE, 'message']) {
            const text = record[field];
            if (typeof text === 'string') {
              record[field] = redactSensitiveFields(text);
            }
          }
          return formatted;
        },
      };
    }
  }
}
