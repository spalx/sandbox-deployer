// Browsers refuse the prefixed name for a cookie set with a Domain, so a sandbox on a sibling address can't plant one.
export const SECURE_REFRESH_COOKIE = '__Host-refresh_token';
export const PLAIN_REFRESH_COOKIE = 'refresh_token';

// iam's challenge ids are this many random bytes, written in base64url.
export const CHALLENGE_ID_BYTES = 32;

// A request for a code is answered at a multiple of this, so its duration doesn't tell whether the address is known.
export const CODE_REQUEST_STEP_MS = 500;

// Tabs of one browser share the cookie, and iam takes a second use of a renewed token as theft. For this long, the
// second tab is given what the first one got.
export const RENEWAL_REUSE_MS = 10_000;

export const ACTIVE_USER_TTL_MS = 30_000;

export const WRONG_CODE_MESSAGE = 'The code is wrong or has expired';

export enum RoleName {
  Admin = 'admin',
  Member = 'member',
}

// iam takes no role without one. The gateway itself goes by the role's name.
export const ROLE_PERMISSIONS: Record<RoleName, string[]> = {
  [RoleName.Admin]: ['sandboxes.use', 'users.manage'],
  [RoleName.Member]: ['sandboxes.use'],
};

export const SEED_RETRY_MS = 5_000;
