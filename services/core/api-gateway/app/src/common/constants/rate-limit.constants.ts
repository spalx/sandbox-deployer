const MINUTE_MS = 60_000;

export const RATE_LIMITS = {
  codeByAddress: { windowMs: 15 * MINUTE_MS, limit: 20 },
  codeByAccount: { windowMs: 15 * MINUTE_MS, limit: 5 },
  signIn: { windowMs: 15 * MINUTE_MS, limit: 20 },
  session: { windowMs: MINUTE_MS, limit: 60 },
};
