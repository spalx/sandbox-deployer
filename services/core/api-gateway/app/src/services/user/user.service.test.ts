import { logger } from '@spalx/common-loggers-pkg';
import { userService as iamUserService } from '@spalx/iam-pkg';
import { NotFoundError } from '@spalx/rest-pkg';

import auditLogService from '@/services/audit-log/audit-log.service';
import deployerService from '@/services/deployer/deployer.service';
import { socketService } from '@/services/socket/socket.service';
import { ADMIN_ID, buildIamUser, buildUser, OWNER_ID } from '../../../test/support/factories';
import activeUserService from './active-user.service';
import userService from './user.service';

jest.mock('@/services/audit-log/audit-log.service');
jest.mock('@/services/deployer/deployer.service');
jest.mock('@/services/socket/socket.service');
jest.mock('./active-user.service');

const admin = buildUser({ id: ADMIN_ID, is_admin: true });
const newUser = { name: 'Nina', email: 'nina@example.com', is_admin: false };

describe('UserService', () => {
  let getUser: jest.SpyInstance;
  let createUser: jest.SpyInstance;
  let deleteUser: jest.SpyInstance;

  beforeEach(() => {
    getUser = jest.spyOn(iamUserService, 'getUser').mockResolvedValue(buildIamUser(buildUser()));
    createUser = jest.spyOn(iamUserService, 'createUser').mockResolvedValue(buildIamUser(buildUser()));
    deleteUser = jest.spyOn(iamUserService, 'deleteUser').mockResolvedValue(undefined);
    jest.mocked(deployerService.destroyUserSandboxes).mockResolvedValue({ count: 1 });
  });

  it('should list the users', async () => {
    jest.spyOn(iamUserService, 'getUsers').mockResolvedValue({ results: [buildIamUser(admin)], count: 1 });

    expect(await userService.list()).toEqual([admin]);
  });

  it.each([
    [false, 'member'],
    [true, 'admin'],
  ])('should add a user who signs in by code (administrator: %p)', async (isAdmin, role) => {
    getUser.mockRejectedValue(new NotFoundError('User not found'));

    await userService.create({ ...newUser, is_admin: isAdmin }, admin);

    expect(createUser).toHaveBeenCalledWith({
      identities: ['nina@example.com'],
      mfa_enabled: true,
      is_active: true,
      roles: [role],
      meta: { name: 'Nina', email: 'nina@example.com' },
    });
    expect(auditLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.create' }));
  });

  it('should not add an address twice, nor when iam cannot tell', async () => {
    await expect(userService.create(newUser, admin)).rejects.toMatchObject({ code: 409 });

    getUser.mockRejectedValue(new Error('iam is down'));
    await expect(userService.create(newUser, admin)).rejects.toThrow('iam is down');
    expect(createUser).not.toHaveBeenCalled();
  });

  it('should destroy the sandboxes before removing the user, then end their access', async () => {
    await userService.remove(OWNER_ID, admin);

    const [destroyed] = jest.mocked(deployerService.destroyUserSandboxes).mock.invocationCallOrder;
    expect(destroyed).toBeLessThan(deleteUser.mock.invocationCallOrder[0]);
    expect(activeUserService.forget).toHaveBeenCalledWith(OWNER_ID);
    expect(socketService.disconnectUser).toHaveBeenCalledWith(OWNER_ID);
    expect(auditLogService.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.delete' }));
  });

  it('should keep the user when their sandboxes cannot be destroyed', async () => {
    jest.mocked(deployerService.destroyUserSandboxes).mockRejectedValue(new Error('down'));

    await expect(userService.remove(OWNER_ID, admin)).rejects.toThrow('down');
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it.each([new Error('down'), 'down'])('should only log a failed second look for sandboxes (%p)', async (failure) => {
    jest
      .mocked(deployerService.destroyUserSandboxes)
      .mockResolvedValueOnce({ count: 0 })
      .mockRejectedValueOnce(failure);

    await userService.remove(OWNER_ID, admin);

    expect(logger.error).toHaveBeenCalledWith(expect.any(String), { userId: OWNER_ID, error: 'down' });
  });

  it('should not let administrators remove themselves', async () => {
    await expect(userService.remove(ADMIN_ID, admin)).rejects.toMatchObject({ code: 400 });
    expect(deployerService.destroyUserSandboxes).not.toHaveBeenCalled();
  });
});
