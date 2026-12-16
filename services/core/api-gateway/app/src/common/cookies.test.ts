import { Request } from 'express';
import { UnauthorizedError } from '@spalx/rest-pkg';

import { readCookie } from './cookies';

const requestWith = (cookie?: string): Request => ({ headers: { cookie } }) as Request;

describe('readCookie', () => {
  it.each([
    ['a=1; name=value; b=2', 'value'],
    ['name=va=lue', 'va=lue'],
    ['other-name=value', null],
    ['name=', null],
    [undefined, null],
  ])('should read %p as %p', (header, expected) => {
    expect(readCookie(requestWith(header), 'name')).toBe(expected);
  });

  it('should refuse a name sent more than once', () => {
    expect(() => readCookie(requestWith('name=1; name=2'), 'name')).toThrow(UnauthorizedError);
  });
});
