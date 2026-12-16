import { userService as iamUserService } from '@spalx/iam-pkg';
import { NotFoundError } from '@spalx/rest-pkg';

import { ACTIVE_USER_TTL_MS } from '@/common/constants/auth.constants';
import { ExpiringCache } from '@/common/expiring-cache';
import { toUser } from '@/common/user-view';
import { User } from '@/interfaces/user.interface';

// Tokens and passes outlive the user they were given to, so each use of one asks here whether the user still exists.
class ActiveUserService {
  private readonly users = new ExpiringCache<User | null>(ACTIVE_USER_TTL_MS);

  find(id: string): Promise<User | null> {
    return this.users.get(id, () => this.load(id));
  }

  forget(id: string): void {
    this.users.forget(id);
  }

  private async load(id: string): Promise<User | null> {
    try {
      return toUser(await iamUserService.getUser({ id }));
    } catch (error) {
      if (error instanceof NotFoundError) {
        return null;
      }
      throw error;
    }
  }
}

export default new ActiveUserService();
