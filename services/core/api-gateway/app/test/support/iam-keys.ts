import { generateKeyPairSync, KeyObject } from 'crypto';
import { exportJWK, SignJWT } from 'jose';
import { DidGetJWKSDTO, JWT_KEY_ALGORITHM } from '@spalx/iam-pkg';

export const IAM_KEY_ID = 'test-key';

const iamKeys = generateKeyPairSync('ec', { namedCurve: 'P-256' });

export async function iamKeySet(publicKey: KeyObject = iamKeys.publicKey, kid = IAM_KEY_ID): Promise<DidGetJWKSDTO> {
  return { keys: [{ ...(await exportJWK(publicKey)), kid, alg: JWT_KEY_ALGORITHM, use: 'sig' }] };
}

export function accessTokenFor(
  userId: string,
  { expiresInSeconds = 900, privateKey = iamKeys.privateKey, kid = IAM_KEY_ID } = {}
): Promise<string> {
  return new SignJWT({ user: { id: userId, roles: [], meta: {} } })
    .setProtectedHeader({ alg: JWT_KEY_ALGORITHM, kid })
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(privateKey);
}
