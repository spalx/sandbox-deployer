export interface IVerifyCode {
  challenge_id: string;
  mfa_code: string;
}

export interface IAccessToken {
  access_token: string;
}
