import { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { RATE_LIMITS } from '@/common/constants/rate-limit.constants';
import { RequestCodeSchema } from '@/dto/auth.dto';

// An IPv6 visitor holds a whole network of addresses, so the network is counted.
function addressKey(req: Request): string {
  return `address:${ipKeyGenerator(req.ip ?? 'unknown')}`;
}

// Counted whether or not the account exists, so the limit doesn't tell.
function accountKey(req: Request): string {
  const parsed = RequestCodeSchema.safeParse(req.body);
  return parsed.success ? `account:${parsed.data.identity}` : addressKey(req);
}

// In memory, which is enough because the gateway runs as a single instance. Every call counts, failed or not.
export function createRateLimit(
  { windowMs, limit }: { windowMs: number; limit: number },
  keyGenerator: (req: Request) => string = addressKey
): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Try again later.' },
  });
}

export const codeByAddressRateLimit: RequestHandler = createRateLimit(RATE_LIMITS.codeByAddress);
export const codeByAccountRateLimit: RequestHandler = createRateLimit(RATE_LIMITS.codeByAccount, accountKey);
export const signInRateLimit: RequestHandler = createRateLimit(RATE_LIMITS.signIn);
export const sessionRateLimit: RequestHandler = createRateLimit(RATE_LIMITS.session);
