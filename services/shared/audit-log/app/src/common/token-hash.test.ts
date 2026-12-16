import { lookupHash } from '@/common/crypto/column-encryption';
import { tokenHash } from './token-hash';

describe('tokenHash', () => {
  it('should_hash_the_token_trimmed_and_lowercased_and_tagged_as_a_token', () => {
    // Act
    const hash = tokenHash('  AB123456 ');

    // Assert
    expect(hash).toBe(lookupHash('token:ab123456'));
  });

  it('should_give_the_same_hash_whatever_the_case_and_outer_spaces', () => {
    // Act
    const first = tokenHash('Dana Levi');
    const second = tokenHash(' dana levi');

    // Assert
    expect(first).toBe(second);
  });

  it.each([[''], ['   '], ['[object Object]'], ['[object object]']])(
    'should_be_null_for_%p_because_it_holds_no_value',
    (token) => {
      // Act
      const hash = tokenHash(token);

      // Assert
      expect(hash).toBeNull();
    }
  );
});
