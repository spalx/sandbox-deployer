import Api from './api/Api';
import ApiWithAuth from './api/ApiWithAuth';
import { resultOf } from '@/common/api-error';
import type Result from '@/common/Result';
import type { IAccessToken, IVerifyCode } from '@/types/auth';
import type { IUser } from '@/types/user';

class AuthService {
  // Answers with the id of the challenge the emailed code belongs to.
  requestCode(email: string): Promise<Result<string>> {
    return resultOf(Api.post<string>('/auth/authenticate', { identity: email }));
  }

  verifyCode(payload: IVerifyCode): Promise<Result<IAccessToken>> {
    return resultOf(Api.post<IAccessToken>('/auth/token', payload));
  }

  async refresh(): Promise<Result<IAccessToken>> {
    const request = () => resultOf(Api.post<IAccessToken>('/auth/refresh'));
    // A refresh replaces the cookie every tab shares, so two tabs take turns. Browsers offer locks over HTTPS only.
    return navigator.locks ? navigator.locks.request('session-refresh', request) : request();
  }

  signOut(): Promise<Result<null>> {
    return resultOf(Api.delete<null>('/auth/token'));
  }

  getMe(): Promise<Result<IUser>> {
    return resultOf(ApiWithAuth.get<IUser>('/me'));
  }
}

export default new AuthService();
