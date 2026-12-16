import { randomInt } from 'crypto';

import { SLUG_ALPHABET, SLUG_LENGTH } from '@/constants/sandbox.constants';

export function createSlug(): string {
  return Array.from({ length: SLUG_LENGTH }, () => SLUG_ALPHABET[randomInt(SLUG_ALPHABET.length)]).join('');
}
