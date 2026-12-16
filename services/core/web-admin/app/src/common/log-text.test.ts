import { describe, expect, it } from 'vitest';

import { plainText } from './log-text';

describe('plainText', () => {
  it('removes colours, cursor moves and window titles', () => {
    expect(plainText('\u001b[1;32mdone\u001b[0m\u001b[2K \u001b]0;title\u0007ok')).toBe('done ok');
  });

  it('turns carriage returns into line breaks', () => {
    expect(plainText('10%\r50%\r\n100%\n')).toBe('10%\n50%\n100%\n');
  });

  it('leaves markup as it is', () => {
    expect(plainText('<b>[1m</b>')).toBe('<b>[1m</b>');
  });
});
