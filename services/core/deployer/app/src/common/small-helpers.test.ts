import { errorMessage } from './error-message';
import { plainText } from './plain-text';
import { createSlug } from './slug';

describe('createSlug', () => {
  it('should make 8 lowercase letters and digits, different each time', () => {
    const slugs = Array.from({ length: 50 }, createSlug);

    slugs.forEach((slug) => expect(slug).toMatch(/^[a-z0-9]{8}$/));
    expect(new Set(slugs).size).toBe(50);
  });
});

describe('errorMessage', () => {
  it('should give the message of an error, and the text of anything else', () => {
    expect(errorMessage(new Error('no space left'))).toBe('no space left');
    expect(errorMessage('stopped')).toBe('stopped');
  });
});

describe('plainText', () => {
  it('should strip control characters and replace secrets', () => {
    expect(plainText('\u001b[31mtoken-12345\u001b[0m\u0000 at the end: token-1', ['token-12345'])).toBe(
      '[secret] at the end: token-1'
    );
  });
});
