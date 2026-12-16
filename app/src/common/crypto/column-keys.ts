import appConfig from '@/config/app.config';

export interface ColumnKeys {
  encryption: Buffer;
  lookup: Buffer;
}

interface ColumnKeySettings {
  encryptionKey: string | undefined;
  lookupKey: string | undefined;
}

const HEX_KEY = /^[0-9a-fA-F]{64}$/;

function parseKey(name: string, value: string | undefined): Buffer {
  if (!value) {
    throw new Error(`${name} is not set`);
  }

  if (!HEX_KEY.test(value)) {
    throw new Error(`${name} must be 64 hexadecimal digits`);
  }

  return Buffer.from(value, 'hex');
}

export function parseColumnKeys(settings: ColumnKeySettings): ColumnKeys {
  const encryption = parseKey('COLUMN_ENCRYPTION_KEY', settings.encryptionKey);
  const lookup = parseKey('COLUMN_LOOKUP_KEY', settings.lookupKey);

  // One key for both would let a leaked lookup key decrypt the columns.
  if (encryption.equals(lookup)) {
    throw new Error('COLUMN_ENCRYPTION_KEY and COLUMN_LOOKUP_KEY must differ');
  }

  return { encryption, lookup };
}

let cachedKeys: ColumnKeys | null = null;

export function columnKeys(): ColumnKeys {
  cachedKeys ??= parseColumnKeys({
    encryptionKey: appConfig.db.column_encryption_key,
    lookupKey: appConfig.db.column_lookup_key,
  });

  return cachedKeys;
}
