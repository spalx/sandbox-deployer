import { StringDecoder } from 'string_decoder';

import {
  CONTROL_CHARACTER,
  ESCAPE_SEQUENCE,
  LINE_ENDING,
  UNFINISHED_SEQUENCE,
  UNFINISHED_SEQUENCE_MAX_LENGTH,
} from '@/constants/log-pattern.constants';
import { SECRET_REPLACEMENT } from '@/constants/log.constants';

// Turns a command's output into plain text with its secrets replaced. Whatever could still become a character, an
// escape sequence or a secret with the next chunk is held back until then.
export default class LogSanitizer {
  private readonly decoder = new StringDecoder('utf8');
  private readonly secrets: string[];
  private unfinished = '';
  private unmasked = '';

  constructor(secrets: readonly string[]) {
    this.secrets = [...secrets].sort((a, b) => b.length - a.length);
  }

  write(chunk: Buffer): string {
    const text = this.unfinished + this.decoder.write(chunk);
    const start = UNFINISHED_SEQUENCE.exec(text)?.index ?? text.length;
    const end = text.length - start > UNFINISHED_SEQUENCE_MAX_LENGTH ? text.length : start;
    this.unfinished = text.slice(end);

    const masked = this.mask(this.unmasked + this.toPlainText(text.slice(0, end)));
    const ready = masked.length - this.secretStartLength(masked);
    this.unmasked = masked.slice(ready);
    return masked.slice(0, ready);
  }

  end(): string {
    const rest = this.unmasked + this.toPlainText(this.unfinished + this.decoder.end());
    this.unfinished = '';
    this.unmasked = '';
    return this.mask(rest);
  }

  private toPlainText(text: string): string {
    return text.replace(ESCAPE_SEQUENCE, '').replace(LINE_ENDING, '\n').replace(CONTROL_CHARACTER, '');
  }

  private mask(text: string): string {
    return this.secrets.reduce((masked, secret) => masked.replaceAll(secret, SECRET_REPLACEMENT), text);
  }

  // How much of the text's end could be the start of a secret.
  private secretStartLength(text: string): number {
    const lengths = this.secrets.map((secret) => {
      let length = Math.min(secret.length - 1, text.length);
      while (length > 0 && !text.endsWith(secret.slice(0, length))) {
        length -= 1;
      }
      return length;
    });
    return Math.max(0, ...lengths);
  }
}
