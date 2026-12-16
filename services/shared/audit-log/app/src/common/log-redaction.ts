import { httpLogger, kafkaLogger, logger } from '@spalx/common-loggers-pkg';

// The transport adapters log every request and response body in full. These fields must never reach a log file:
// credentials, and card data (PCI DSS forbids storing a full card number, and card_number may hold a payment gateway's
// card token). A stack adds its own field names, such as its payment gateway's, in LOG_REDACT_EXTRA_KEYS.
const SENSITIVE_KEYS = [
  'access_token',
  'refresh_token',
  'token',
  'mfa_code',
  'password',
  'card_number',
  'cvv',
  'exp_date',
  'expiry',
  'expire_month',
  'expire_year',
  'expiry_month',
  'expiry_year',
  'exp_month',
  'exp_year',
];

const REDACTED = '[REDACTED]';
const NUMBER = '-?\\d[\\d.eE+-]*';

/** The field names in a comma-separated setting, such as LOG_REDACT_EXTRA_KEYS. */
export function extraKeysFrom(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key !== '');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Masks the value of every generic sensitive key, and of each extra key, in a log line. */
export function createFieldRedactor(extraKeys: string[]): (line: string) => string {
  const keys = [...SENSITIVE_KEYS, ...extraKeys].map(escapeRegExp).join('|');
  // "key":"value" or "key":123, as the payload itself is logged.
  const plainField = new RegExp(`"(${keys})"\\s*:\\s*(?:"(?:[^"\\\\]|\\\\.)*"|${NUMBER})`, 'g');
  // \"key\":\"value\", as it appears when a payload is nested inside another JSON string.
  const escapedField = new RegExp(`\\\\"(${keys})\\\\"\\s*:\\s*(?:\\\\"(?:[^"\\\\]|\\\\[^"])*?\\\\"|${NUMBER})`, 'g');

  return (line) =>
    line
      .replace(escapedField, (_, key: string) => `\\"${key}\\":\\"${REDACTED}\\"`)
      .replace(plainField, (_, key: string) => `"${key}":"${REDACTED}"`);
}

export const redactSensitiveFields = createFieldRedactor(extraKeysFrom(process.env.LOG_REDACT_EXTRA_KEYS));

// The line winston writes: set by the logger's printf format, before any transport format runs.
const MESSAGE = Symbol.for('message');

/**
 * Redacts sensitive fields from every line the shared loggers write. The loggers come from @spalx/common-loggers-pkg,
 * so the redaction is attached to each of their transports: a transport's format runs on the finished line.
 */
export function redactSensitiveLogFields(): void {
  for (const target of [logger, kafkaLogger, httpLogger]) {
    for (const transport of target.transports) {
      const existing = transport.format;
      transport.format = {
        transform(info, opts) {
          const formatted = existing ? existing.transform(info, opts ?? existing.options) : info;
          if (!formatted) {
            return formatted;
          }

          const record = formatted as unknown as Record<string | symbol, unknown>;
          if (typeof record[MESSAGE] === 'string') {
            record[MESSAGE] = redactSensitiveFields(record[MESSAGE]);
          }
          if (typeof record.message === 'string') {
            record.message = redactSensitiveFields(record.message);
          }
          return formatted;
        },
      };
    }
  }
}
