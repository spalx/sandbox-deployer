import { ValueTransformer } from 'typeorm';
import { BadRequestError, RestFilterField, RestFilterFieldOperator } from '@spalx/rest-pkg';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';

import { columnKeys } from './column-keys';

const ALGORITHM = 'aes-256-gcm';
const FORMAT_VERSION = 'v2';
// GCM's native IV size; any other length is first run through GHASH.
const IV_BYTES = 12;

// Stored as v2:<iv>:<ciphertext>:<tag>, base64url. Each value has its own random IV, because GCM under one
// key and one IV leaks the XOR of plaintexts and lets anyone forge a valid tag.
export function encryptColumnValue(value: string | null | undefined, key: Buffer): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);

  return [
    FORMAT_VERSION,
    iv.toString('base64url'),
    ciphertext.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
  ].join(':');
}

export function isEncryptedValue(stored: string | null | undefined): boolean {
  return typeof stored === 'string' && stored.startsWith(`${FORMAT_VERSION}:`);
}

export function decryptColumnValue(stored: string | null | undefined, key: Buffer): string | null {
  if (!stored) {
    return null;
  }

  const parts = stored.split(':');
  if (parts.length !== 4 || parts[0] !== FORMAT_VERSION) {
    return null;
  }

  try {
    const [, iv, ciphertext, tag] = parts;
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));

    return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export const encryptionTransformer: ValueTransformer = {
  to(value: string | null | undefined): string | null {
    return encryptColumnValue(value, columnKeys().encryption);
  },

  from(value: string | null | undefined): string | null {
    return decryptColumnValue(value, columnKeys().encryption);
  },
};

// For a column that holds a JSON value: the whole value is encrypted as its JSON text, so the column is text.
export const encryptedJsonTransformer: ValueTransformer = {
  to(value: unknown): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    return encryptColumnValue(JSON.stringify(value), columnKeys().encryption);
  },

  from(value: string | null | undefined): unknown {
    const json = decryptColumnValue(value, columnKeys().encryption);

    return json === null ? null : JSON.parse(json);
  },
};

// Finds encrypted values by exact match: equal values hash the same, and without the key the hash says nothing
// about the value. Callers tag the value with its field, so equal values in two fields hash differently.
export function lookupHash(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  return createHmac('sha256', columnKeys().lookup).update(value, 'utf8').digest('hex');
}

const EXACT_OPERATORS: RestFilterFieldOperator[] = [
  RestFilterFieldOperator.Equal,
  RestFilterFieldOperator.Unequal,
  RestFilterFieldOperator.In,
  RestFilterFieldOperator.NotIn,
];

// A list filter on an encrypted field compares hashes, which can only answer exact matches.
export function hashFilterValues(filter: RestFilterField, hash: (value: string) => string | null): RestFilterField {
  if (!EXACT_OPERATORS.includes(filter.operator)) {
    throw new BadRequestError(`${filter.name} can only be matched exactly`);
  }

  return {
    ...filter,
    // An empty value stays empty, so the list ignores it as it does any empty filter.
    values: filter.values.map((value) => (value === '' ? value : (hash(value) ?? value))),
  };
}
