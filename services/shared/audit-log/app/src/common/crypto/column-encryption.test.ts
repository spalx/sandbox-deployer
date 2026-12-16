import { createHmac } from 'crypto';

import { RestFilterFieldOperator } from '@spalx/rest-pkg';

import {
  decryptColumnValue,
  encryptColumnValue,
  encryptedJsonTransformer,
  encryptionTransformer,
  hashFilterValues,
  isEncryptedValue,
  lookupHash,
} from './column-encryption';
import { columnKeys } from './column-keys';

const LOOKUP_KEY = Buffer.from(process.env.COLUMN_LOOKUP_KEY as string, 'hex');

describe('encryptionTransformer', () => {
  it('should_read_back_the_value_it_wrote', () => {
    // Arrange
    const stored = encryptionTransformer.to('0541234567');

    // Act
    const value = encryptionTransformer.from(stored);

    // Assert
    expect(value).toBe('0541234567');
  });

  it('should_write_the_same_value_differently_each_time_and_never_contain_it', () => {
    // Arrange
    const plaintext = 'AB123456';

    // Act
    const first = encryptionTransformer.to(plaintext);
    const second = encryptionTransformer.to(plaintext);

    // Assert
    expect(first).not.toBe(second);
    expect(first).not.toContain(plaintext);
  });

  it('should_write_a_versioned_value_with_a_12_byte_iv_and_a_16_byte_tag', () => {
    // Act
    const [version, iv, ciphertext, tag] = (encryptionTransformer.to('0728') as string).split(':');

    // Assert
    expect(version).toBe('v2');
    expect(Buffer.from(iv, 'base64url')).toHaveLength(12);
    expect(ciphertext.length).toBeGreaterThan(0);
    expect(Buffer.from(tag, 'base64url')).toHaveLength(16);
  });

  it.each([[null], [undefined]])('should_store_null_for_%p', (empty) => {
    // Act
    const stored = encryptionTransformer.to(empty);

    // Assert
    expect(stored).toBeNull();
  });

  it('should_keep_an_empty_string_as_an_encrypted_empty_string', () => {
    // Act
    const stored = encryptionTransformer.to('');

    // Assert
    expect(isEncryptedValue(stored)).toBe(true);
    expect(encryptionTransformer.from(stored)).toBe('');
  });

  it.each([[null], [undefined], ['']])('should_read_null_from_%p', (empty) => {
    // Act
    const value = encryptionTransformer.from(empty);

    // Assert
    expect(value).toBeNull();
  });

  it('should_read_null_when_the_stored_value_was_tampered_with', () => {
    // Arrange
    const [version, iv, ciphertext, tag] = (encryptionTransformer.to('AB123456') as string).split(':');
    const flipped = Buffer.from(ciphertext, 'base64url');
    flipped[0] ^= 1;
    const tampered = [version, iv, flipped.toString('base64url'), tag].join(':');

    // Act
    const value = encryptionTransformer.from(tampered);

    // Assert
    expect(value).toBeNull();
  });

  it.each([['v3:a:b:c'], ['v2:a:b'], ['plain text']])('should_read_null_for_the_unknown_form_%p', (stored) => {
    // Act
    const value = encryptionTransformer.from(stored);

    // Assert
    expect(value).toBeNull();
  });
});

describe('encryptColumnValue and decryptColumnValue', () => {
  it('should_round_trip_under_an_explicit_key', () => {
    // Arrange
    const key = columnKeys().encryption;

    // Act
    const value = decryptColumnValue(encryptColumnValue('Dana Levi', key), key);

    // Assert
    expect(value).toBe('Dana Levi');
  });
});

describe('isEncryptedValue', () => {
  it.each([
    ['v2:a:b:c', true],
    ['{"a":1}', false],
    [null, false],
    [undefined, false],
  ])('should_tell_whether_%p_is_in_the_encrypted_form', (stored, expected) => {
    // Act
    const result = isEncryptedValue(stored);

    // Assert
    expect(result).toBe(expected);
  });
});

describe('encryptedJsonTransformer', () => {
  it.each([[{ passport: 'AB123456', nested: { phone: '0541234567' } }], [['a', 1, null]], [{}], ['text'], [0]])(
    'should_read_back_%p_unchanged',
    (value) => {
      // Arrange
      const stored = encryptedJsonTransformer.to(value);

      // Act
      const read = encryptedJsonTransformer.from(stored);

      // Assert
      expect(read).toEqual(value);
    }
  );

  it('should_never_store_a_value_from_the_object_in_plain_text', () => {
    // Act
    const stored = encryptedJsonTransformer.to({ passport: 'AB123456' }) as string;

    // Assert
    expect(isEncryptedValue(stored)).toBe(true);
    expect(stored).not.toContain('AB123456');
    expect(stored).not.toContain('passport');
  });

  it.each([[null], [undefined]])('should_store_null_for_%p', (empty) => {
    // Act
    const stored = encryptedJsonTransformer.to(empty);

    // Assert
    expect(stored).toBeNull();
  });

  it.each([[null], [undefined], ['plain text']])('should_read_null_from_%p', (stored) => {
    // Act
    const value = encryptedJsonTransformer.from(stored);

    // Assert
    expect(value).toBeNull();
  });
});

describe('lookupHash', () => {
  it('should_be_the_hex_hmac_sha256_of_the_value_under_the_lookup_key', () => {
    // Arrange
    const expected = createHmac('sha256', LOOKUP_KEY).update('phone:0541234567').digest('hex');

    // Act
    const hash = lookupHash('phone:0541234567');

    // Assert
    expect(hash).toBe(expected);
  });

  it('should_give_different_hashes_for_different_values', () => {
    // Act
    const first = lookupHash('phone:0541234567');
    const other = lookupHash('token:0541234567');

    // Assert
    expect(first).not.toBe(other);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([[null], [undefined], ['']])('should_be_null_for_%p', (empty) => {
    // Act
    const hash = lookupHash(empty);

    // Assert
    expect(hash).toBeNull();
  });
});

describe('hashFilterValues', () => {
  const tagged = (value: string) => lookupHash(`phone:${value.trim()}`);

  it.each([
    [RestFilterFieldOperator.Equal],
    [RestFilterFieldOperator.Unequal],
    [RestFilterFieldOperator.In],
    [RestFilterFieldOperator.NotIn],
  ])('should_replace_each_value_with_its_hash_for_%p', (operator) => {
    // Arrange
    const filter = { name: 'phone_number', operator, values: [' 0541234567', '0547654321'] };

    // Act
    const hashed = hashFilterValues(filter, tagged);

    // Assert
    expect(hashed).toEqual({ ...filter, values: [tagged('0541234567'), tagged('0547654321')] });
  });

  it('should_leave_an_empty_value_empty_so_the_list_ignores_it', () => {
    // Arrange
    const filter = { name: 'phone_number', operator: RestFilterFieldOperator.Equal, values: [''] };

    // Act
    const hashed = hashFilterValues(filter, tagged);

    // Assert
    expect(hashed.values).toEqual(['']);
  });

  it.each([
    [RestFilterFieldOperator.Contains],
    [RestFilterFieldOperator.NotContains],
    [RestFilterFieldOperator.StartsWith],
    [RestFilterFieldOperator.EndsWith],
  ])('should_refuse_%p_because_a_hash_only_answers_exact_matches', (operator) => {
    // Arrange
    const filter = { name: 'phone_number', operator, values: ['054'] };

    // Act
    const act = () => hashFilterValues(filter, tagged);

    // Assert
    expect(act).toThrow('phone_number can only be matched exactly');
  });
});
