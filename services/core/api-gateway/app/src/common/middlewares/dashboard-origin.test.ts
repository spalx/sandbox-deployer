import { Request, Response } from 'express';
import { ForbiddenError } from '@spalx/rest-pkg';

import { refuseForeignOrigin, requireDashboardOrigin } from './dashboard-origin';

const DASHBOARD = 'https://sandboxes.example.com';
const FOREIGN = ['https://sbx-abcd1234.example.com', 'https://sandboxes.example.com.evil.test', 'null', ''];
const requestFrom = (origin?: string): Request => ({ headers: { origin } }) as Request;

describe.each([
  ['requireDashboardOrigin', requireDashboardOrigin],
  ['refuseForeignOrigin', refuseForeignOrigin],
])('%s', (_name, middleware) => {
  it('should let the dashboard through', () => {
    const next = jest.fn();
    middleware(requestFrom(DASHBOARD), {} as Response, next);
    expect(next).toHaveBeenCalledWith();
  });

  it.each(FOREIGN)('should refuse the origin %p', (origin) => {
    expect(() => middleware(requestFrom(origin), {} as Response, jest.fn())).toThrow(ForbiddenError);
  });
});

describe('A request without an origin', () => {
  it('should pass only where no cookie is at stake', () => {
    const next = jest.fn();

    refuseForeignOrigin(requestFrom(), {} as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(() => requireDashboardOrigin(requestFrom(), {} as Response, next)).toThrow(ForbiddenError);
  });
});
