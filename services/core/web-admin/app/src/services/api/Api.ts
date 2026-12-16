import ApiBase from './ApiBase';

// Sign-in requests. They alone carry the cookie with the refresh token.
class Api extends ApiBase {
  constructor() {
    super({ withCredentials: true });
  }
}

export default new Api();
