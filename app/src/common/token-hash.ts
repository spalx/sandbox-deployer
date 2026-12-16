import { lookupHash } from '@/common/crypto/column-encryption';

// Older callers turned nested objects into this text; it names no value, so nothing should match it.
const EMPTY_OBJECT_TEXT = '[object object]';

// A search token is stored only as this keyed hash, so the details search matches whole values. Case and outer
// spaces don't count, as before.
export function tokenHash(token: string): string | null {
  const value = token.trim().toLowerCase();
  if (!value || value === EMPTY_OBJECT_TEXT) {
    return null;
  }

  return lookupHash(`token:${value}`);
}
