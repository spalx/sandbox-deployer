import LogSanitizer from './log-sanitizer';

const SECRET = 'example-token-value';

function sanitize(chunks: (string | Buffer)[], secrets: string[] = []): string {
  const sanitizer = new LogSanitizer(secrets);
  return chunks.map((chunk) => sanitizer.write(Buffer.from(chunk))).join('') + sanitizer.end();
}

// The text cut into two chunks at every possible place.
function splits(text: string): Buffer[][] {
  const bytes = Buffer.from(text);
  return Array.from({ length: bytes.length + 1 }, (_, at) => [bytes.subarray(0, at), bytes.subarray(at)]);
}

describe('LogSanitizer', () => {
  it('should pass ordinary text on at once', () => {
    const sanitizer = new LogSanitizer([SECRET]);

    expect(sanitizer.write(Buffer.from('Building...\n\tstep 1'))).toBe('Building...\n\tstep 1');
    expect(sanitizer.end()).toBe('');
  });

  it('should replace a secret wherever the chunks split it', () => {
    for (const chunks of splits(`before ${SECRET} and ${SECRET}after`)) {
      expect(sanitize(chunks, [SECRET])).toBe('before [secret] and [secret]after');
    }
  });

  it('should replace a secret that comes one byte at a time', () => {
    expect(sanitize([...`x${SECRET}y`], [SECRET])).toBe('x[secret]y');
  });

  it('should replace a secret with a colour sequence inside it', () => {
    expect(sanitize([`example-\u001b[1mtoken-value`], [SECRET])).toBe('[secret]');
  });

  it('should replace the longer of two secrets that start alike', () => {
    expect(sanitize([`${SECRET}-long`], [SECRET, `${SECRET}-long`])).toBe('[secret]');
  });

  it('should give back text that only started like a secret', () => {
    expect(sanitize(['example-', 'token ring'], [SECRET])).toBe('example-token ring');
    expect(sanitize(['ends in example-tok'], [SECRET])).toBe('ends in example-tok');
  });

  it('should strip escape sequences wherever the chunks split them', () => {
    const text =
      '\u001b[1;32mok\u001b[0m \u001b]0;title\u0007\u001b]8;;https://example.com\u001b\\link\u001b(B\u001b7!';
    for (const chunks of splits(text)) {
      expect(sanitize(chunks)).toBe('ok link!');
    }
  });

  it('should turn every line ending into one line feed wherever the chunks split it', () => {
    for (const chunks of splits('a\r\nb\rc\n')) {
      expect(sanitize(chunks)).toBe('a\nb\nc\n');
    }
  });

  it('should strip control characters, which a database text cannot hold', () => {
    expect(sanitize(['a\u0000b\u0008c\u007fd\u009be'])).toBe('abcde');
  });

  it('should keep a character whose bytes are split', () => {
    for (const chunks of splits('héllo 👋')) {
      expect(sanitize(chunks)).toBe('héllo 👋');
    }
  });

  it('should not hold back a title sequence that never ends', () => {
    const sanitizer = new LogSanitizer([]);

    expect(sanitizer.write(Buffer.from(`\u001b]${'x'.repeat(5_000)}`)).length).toBeGreaterThan(4_000);
  });
});
