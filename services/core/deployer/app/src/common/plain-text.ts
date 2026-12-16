import LogSanitizer from '@/services/log/log-sanitizer';

export function plainText(text: string, secrets: readonly string[]): string {
  const sanitizer = new LogSanitizer(secrets);
  return sanitizer.write(Buffer.from(text)) + sanitizer.end();
}
