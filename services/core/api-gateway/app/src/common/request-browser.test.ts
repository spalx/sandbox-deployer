import { Request } from 'express';

import { requestBrowser } from './request-browser';

const requestFrom = (userAgent?: string): Request => ({ headers: { 'user-agent': userAgent } }) as unknown as Request;

describe('requestBrowser', () => {
  it('should stay the same after the browser updates', () => {
    const before = requestBrowser(requestFrom('Mozilla/5.0 Chrome/131.0.0.0'));

    expect(requestBrowser(requestFrom('Mozilla/5.0 Chrome/132.1.0.0'))).toBe(before);
    expect(requestBrowser(requestFrom('Mozilla/5.0 Firefox/131.0'))).not.toBe(before);
  });

  it('should name a caller that sends nothing', () => {
    expect(requestBrowser(requestFrom())).toBe('unknown');
  });
});
