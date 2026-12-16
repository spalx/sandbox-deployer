import { logger } from '@spalx/common-loggers-pkg';
import { roleService, userService } from '@spalx/iam-pkg';
import { NotFoundError } from '@spalx/rest-pkg';

import { ROLE_PERMISSIONS, RoleName, SEED_RETRY_MS } from '@/common/constants/auth.constants';
import { toUser } from '@/common/user-view';
import appConfig from '@/config/app.config';

class SeedService {
  private retry: NodeJS.Timeout | null = null;

  // Tries again until it succeeds: without it nobody can sign in to a new installation.
  async seed(): Promise<void> {
    this.retry = null;
    try {
      for (const name of Object.values(RoleName)) {
        await this.ensureRole(name);
      }
      await this.ensureAdmin();
      logger.info('Roles and the first administrator are in place');
    } catch (error) {
      logger.error('Could not seed the roles and the first administrator, trying again', {
        error: error instanceof Error ? error.message : String(error),
      });
      this.retry = setTimeout(() => void this.seed(), SEED_RETRY_MS);
    }
  }

  stop(): void {
    if (this.retry) {
      clearTimeout(this.retry);
      this.retry = null;
    }
  }

  private async ensureRole(name: RoleName): Promise<void> {
    if (!(await this.findOrNull(() => roleService.getRole({ name })))) {
      await roleService.createRole({ name, permissions: ROLE_PERMISSIONS[name] });
    }
  }

  private async ensureAdmin(): Promise<void> {
    const { email, name } = appConfig.defaultAdmin;
    const known = await this.findOrNull(() => userService.getUser({ identity: email }));
    if (!known) {
      await userService.createUser({
        identities: [email],
        mfa_enabled: true,
        is_active: true,
        roles: [RoleName.Admin],
        meta: { name, email },
      });
    } else if (!toUser(known).is_admin) {
      await userService.updateUser({ id: known.id, roles: [RoleName.Admin] });
    }
  }

  private async findOrNull<T>(find: () => Promise<T>): Promise<T | null> {
    try {
      return await find();
    } catch (error) {
      if (error instanceof NotFoundError) {
        return null;
      }
      throw error;
    }
  }
}

export default new SeedService();
