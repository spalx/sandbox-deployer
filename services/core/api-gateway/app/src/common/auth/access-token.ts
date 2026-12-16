import { createLocalJWKSet, errors, jwtVerify, JWTPayload } from 'jose';
import { authService, JWT_KEY_ALGORITHM } from '@spalx/iam-pkg';
import { UnauthorizedError } from '@spalx/rest-pkg';
import { logger } from '@spalx/common-loggers-pkg';
import { z } from 'zod';

import { AccessTokenClaims } from '@/interfaces/session.interface';

type KeySet = ReturnType<typeof createLocalJWKSet>;

const KEY_SET_TTL_MS = 10 * 60 * 1000;
const KEY_SET_REFETCH_COOLDOWN_MS = 30 * 1000;

const payloadSchema = z.object({ user: z.object({ id: z.string().min(1) }), exp: z.number() });

// iam's public keys change only when iam is deployed, so they are fetched once per process, not once per request.
let cachedKeySet: { keySet: KeySet; fetchedAt: number } | null = null;
let pendingFetch: Promise<KeySet> | null = null;

async function loadKeySet(): Promise<KeySet> {
  try {
    const keySet = createLocalJWKSet(await authService.getJWKS());
    cachedKeySet = { keySet, fetchedAt: Date.now() };
    return keySet;
  } finally {
    pendingFetch = null;
  }
}

function fetchKeySet(): Promise<KeySet> {
  pendingFetch ??= loadKeySet();
  return pendingFetch;
}

async function refreshInBackground(): Promise<void> {
  try {
    await fetchKeySet();
  } catch (error) {
    logger.warn('Could not refresh the keys of iam, keeping the known ones', { error: String(error) });
  }
}

async function getKeySet(): Promise<KeySet> {
  if (!cachedKeySet) {
    return fetchKeySet();
  }
  if (Date.now() - cachedKeySet.fetchedAt > KEY_SET_TTL_MS) {
    void refreshInBackground();
  }
  return cachedKeySet.keySet;
}

async function verify(token: string): Promise<JWTPayload> {
  const options = { algorithms: [JWT_KEY_ALGORITHM] };

  try {
    const { payload } = await jwtVerify(token, await getKeySet(), options);
    return payload;
  } catch (error) {
    const fetchedRecently = !!cachedKeySet && Date.now() - cachedKeySet.fetchedAt < KEY_SET_REFETCH_COOLDOWN_MS;
    if (!(error instanceof errors.JWKSNoMatchingKey) || fetchedRecently) {
      throw error;
    }

    // Signed with a key newer than the cached set. The cooldown stops made-up key ids from turning every request into
    // a call to iam.
    const { payload } = await jwtVerify(token, await fetchKeySet(), options);
    return payload;
  }
}

// Throws UnauthorizedError for any token that is not valid. A failure to fetch iam's keys propagates as it is.
export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  let payload: JWTPayload;
  try {
    payload = await verify(token);
  } catch (error) {
    if (error instanceof errors.JOSEError) {
      throw new UnauthorizedError(error instanceof errors.JWTExpired ? 'Token expired' : 'Invalid token');
    }
    throw error;
  }

  const claims = payloadSchema.safeParse(payload);
  if (!claims.success) {
    throw new UnauthorizedError('Invalid token');
  }
  return { userId: claims.data.user.id, expiresAt: claims.data.exp * 1000 };
}
