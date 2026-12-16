import { logger } from '@spalx/common-loggers-pkg';
import { userService as iamUserService } from '@spalx/iam-pkg';
import { BadRequestError, NotFoundError } from '@spalx/rest-pkg';

import { AuditAction } from '@/common/constants/audit.constants';
import { RoleName } from '@/common/constants/auth.constants';
import { ConflictError } from '@/common/errors/conflict.error';
import { toUser } from '@/common/user-view';
import { NewUser, User } from '@/interfaces/user.interface';
import auditLogService from '@/services/audit-log/audit-log.service';
import deployerService from '@/services/deployer/deployer.service';
import { socketService } from '@/services/socket/socket.service';
import activeUserService from '@/services/user/active-user.service';

class UserService {
  async list(): Promise<User[]> {
    const { results } = await iamUserService.getUsers({});
    return results.map(toUser);
  }

  async create(data: NewUser, author: User): Promise<User> {
    if (await this.isEmailUsed(data.email)) {
      throw new ConflictError('A user with this email address already exists');
    }

    const user = toUser(
      await iamUserService.createUser({
        identities: [data.email],
        mfa_enabled: true,
        is_active: true,
        roles: [data.is_admin ? RoleName.Admin : RoleName.Member],
        meta: { name: data.name, email: data.email },
      })
    );

    auditLogService.record({
      action: AuditAction.CreateUser,
      author,
      targetId: user.id,
      details: { email: user.email, is_admin: user.is_admin },
    });
    return user;
  }

  async remove(id: string, author: User): Promise<void> {
    if (id === author.id) {
      throw new BadRequestError('You cannot remove yourself');
    }

    const user = toUser(await iamUserService.getUser({ id }));
    // First, so a failure here leaves a user whose removal can be tried again, not sandboxes nobody owns.
    await deployerService.destroyUserSandboxes(id);
    await iamUserService.deleteUser({ id });
    activeUserService.forget(id);
    socketService.disconnectUser(id);

    auditLogService.record({
      action: AuditAction.DeleteUser,
      author,
      targetId: id,
      details: { email: user.email },
    });
    await this.destroyLateSandboxes(id);
  }

  // The user could still deploy until their account was gone.
  private async destroyLateSandboxes(id: string): Promise<void> {
    try {
      await deployerService.destroyUserSandboxes(id);
    } catch (error) {
      logger.error('Could not look for late sandboxes of a removed user', {
        userId: id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async isEmailUsed(email: string): Promise<boolean> {
    try {
      await iamUserService.getUser({ identity: email });
      return true;
    } catch (error) {
      if (error instanceof NotFoundError) {
        return false;
      }
      throw error;
    }
  }
}

export default new UserService();
