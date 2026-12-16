const SENSITIVE_KEYS = [
  'access_token',
  'refresh_token',
  'token',
  'mfa_code',
  'challenge_id',
  'password',
  'ticket',
  'sandbox_pass',
  'authorization',
  'cookie',
].join('|');

export const REDACTED = '[REDACTED]';

export const LOG_FIELD_PATTERNS = {
  // "key":"value", as the payload itself is logged.
  plain: new RegExp(`"(${SENSITIVE_KEYS})"\\s*:\\s*"(?:[^"\\\\]|\\\\.)*"`, 'gi'),
  // \"key\":\"value\", as it appears when a payload is nested inside another JSON string.
  escaped: new RegExp(`\\\\"(${SENSITIVE_KEYS})\\\\"\\s*:\\s*\\\\"(?:[^"\\\\]|\\\\[^"])*?\\\\"`, 'gi'),
};

// key=value, as in a query string or a cookie header.
export const LOG_VALUE_PATTERN = new RegExp(`\\b(${SENSITIVE_KEYS})=[^\\s&;"]+`, 'gi');
