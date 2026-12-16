export interface AccessTokenClaims {
  userId: string;
  expiresAt: number;
}

export interface SessionTokens {
  access_token: string;
  refresh_token: string;
}

export interface SessionRenewal {
  browser: string;
  tokens: Promise<SessionTokens>;
}
