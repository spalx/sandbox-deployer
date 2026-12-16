import { logger } from '@spalx/common-loggers-pkg';

import { redactSensitiveFields, redactSensitiveLogFields } from './log-redaction';

const MESSAGE = Symbol.for('message');

describe('redactSensitiveFields', () => {
  it.each([
    ['{"refresh_token":"abc","id":"1"}', '{"refresh_token":"[REDACTED]","id":"1"}'],
    ['{\\"ticket\\":\\"abc\\"}', '{\\"ticket\\":\\"[REDACTED]\\"}'],
    ['GET /enter?ticket=abc&x=1', 'GET /enter?ticket=[REDACTED]&x=1'],
    ['Cookie sandbox_pass=abc; a=b', 'Cookie sandbox_pass=[REDACTED]; a=b'],
    ['nothing secret', 'nothing secret'],
  ])('should turn %s into %s', (line, expected) => {
    expect(redactSensitiveFields(line)).toBe(expected);
  });
});

describe('redactSensitiveLogFields', () => {
  interface Transport {
    format?: { transform: (info: object, options?: object) => unknown; options?: object };
  }

  function attachTo(transport: Transport): Transport {
    Object.defineProperty(logger, 'transports', { value: [transport], configurable: true });
    redactSensitiveLogFields();
    return transport;
  }

  beforeAll(async () => {
    const { httpLogger, kafkaLogger } = await import('@spalx/common-loggers-pkg');
    Object.assign(httpLogger, { transports: [] });
    Object.assign(kafkaLogger, { transports: [] });
  });

  it('should redact the finished line of a transport that has a format', () => {
    const transport = attachTo({
      format: { transform: (info) => ({ ...info, [MESSAGE]: 'token=abc', message: 'token=abc' }) },
    });

    expect(transport.format?.transform({}, {})).toEqual({
      [MESSAGE]: 'token=[REDACTED]',
      message: 'token=[REDACTED]',
    });
  });

  it('should redact for a transport without a format, and leave other values', () => {
    const transport = attachTo({});

    expect(transport.format?.transform({ message: 5 })).toEqual({ message: 5 });
    expect(transport.format?.transform({ message: 'token=abc' })).toEqual({ message: 'token=[REDACTED]' });
  });

  it('should pass on a line the format drops', () => {
    const transport = attachTo({ format: { transform: () => false } });

    expect(transport.format?.transform({})).toBe(false);
  });
});
