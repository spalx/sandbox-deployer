import { describe, expect, it } from 'vitest';

import { internalPath, isHttpUrl } from './url';

describe('isHttpUrl', () => {
  it.each(['https://sbx-1.sandboxes.test/__sandbox/enter?ticket=a', 'http://localhost:80/'])('accepts %s', (url) => {
    expect(isHttpUrl(url)).toBe(true);
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', '/relative', '', null, undefined])('refuses %s', (url) => {
    expect(isHttpUrl(url)).toBe(false);
  });
});

describe('internalPath', () => {
  it('keeps a path of this app', () => {
    expect(internalPath('/sandboxes/1?tab=log')).toBe('/sandboxes/1?tab=log');
  });

  it.each(['//elsewhere.test', '/\\elsewhere.test', 'https://elsewhere.test', undefined, ['/a']])(
    'replaces %s with the dashboard',
    (value) => {
      expect(internalPath(value)).toBe('/');
    }
  );
});
