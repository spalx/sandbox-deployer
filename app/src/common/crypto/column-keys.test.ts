import { parseColumnKeys } from './column-keys';

const KEY_A = 'a'.repeat(64);
const KEY_B = '0123456789abcdef'.repeat(4);

describe('parseColumnKeys', () => {
  it('should_return_both_keys_as_32_bytes_when_both_are_64_hex_digits_and_differ', () => {
    // Arrange
    const env = { encryptionKey: KEY_A, lookupKey: KEY_B };

    // Act
    const keys = parseColumnKeys(env);

    // Assert
    expect(keys.encryption).toEqual(Buffer.from(KEY_A, 'hex'));
    expect(keys.lookup).toEqual(Buffer.from(KEY_B, 'hex'));
    expect(keys.encryption).toHaveLength(32);
  });

  it('should_name_COLUMN_LOOKUP_KEY_when_it_is_unset', () => {
    // Arrange
    const env = { encryptionKey: KEY_A, lookupKey: undefined as string | undefined };

    // Act
    const act = () => parseColumnKeys(env);

    // Assert
    expect(act).toThrow('COLUMN_LOOKUP_KEY is not set');
  });

  it('should_name_COLUMN_ENCRYPTION_KEY_when_it_is_empty', () => {
    // Arrange
    const env = { encryptionKey: '', lookupKey: KEY_B };

    // Act
    const act = () => parseColumnKeys(env);

    // Assert
    expect(act).toThrow('COLUMN_ENCRYPTION_KEY is not set');
  });

  it.each([['abc'], ['g'.repeat(64)], ['a'.repeat(63)], ['a'.repeat(65)]])(
    'should_name_COLUMN_ENCRYPTION_KEY_when_it_is_%p',
    (badKey) => {
      // Arrange
      const env = { encryptionKey: badKey, lookupKey: KEY_B };

      // Act
      const act = () => parseColumnKeys(env);

      // Assert
      expect(act).toThrow('COLUMN_ENCRYPTION_KEY must be 64 hexadecimal digits');
    }
  );

  it('should_name_COLUMN_LOOKUP_KEY_when_it_is_malformed', () => {
    // Arrange
    const env = { encryptionKey: KEY_A, lookupKey: 'xyz' };

    // Act
    const act = () => parseColumnKeys(env);

    // Assert
    expect(act).toThrow('COLUMN_LOOKUP_KEY must be 64 hexadecimal digits');
  });

  it('should_refuse_the_same_key_twice_even_in_different_letter_case', () => {
    // Arrange
    const env = { encryptionKey: KEY_B, lookupKey: KEY_B.toUpperCase() };

    // Act
    const act = () => parseColumnKeys(env);

    // Assert
    expect(act).toThrow('COLUMN_ENCRYPTION_KEY and COLUMN_LOOKUP_KEY must differ');
  });
});
