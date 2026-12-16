import { logger } from '@spalx/common-loggers-pkg';
import { CreateRoleDTOSchema, CreateUserDTOSchema, roleService, userService } from '@spalx/iam-pkg';
import { NotFoundError } from '@spalx/rest-pkg';

import { SEED_RETRY_MS } from '@/common/constants/auth.constants';
import { buildIamUser, buildUser } from '../../../test/support/factories';
import seedService from './seed.service';

const missing = new NotFoundError('Not found');
const role = { id: 'role-1', name: 'admin', permissions: [] };

describe('SeedService - seed', () => {
  let createRole: jest.SpyInstance;
  let createUser: jest.SpyInstance;
  let updateUser: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(roleService, 'getRole').mockResolvedValue(role);
    jest.spyOn(userService, 'getUser').mockResolvedValue(buildIamUser(buildUser({ is_admin: true })));
    createRole = jest.spyOn(roleService, 'createRole').mockResolvedValue(role);
    createUser = jest.spyOn(userService, 'createUser').mockResolvedValue(buildIamUser(buildUser()));
    updateUser = jest.spyOn(userService, 'updateUser').mockResolvedValue(buildIamUser(buildUser()));
  });

  afterEach(() => {
    seedService.stop();
    jest.useRealTimers();
  });

  it('should create the roles and the first administrator of a new installation', async () => {
    jest.mocked(roleService.getRole).mockRejectedValue(missing);
    jest.mocked(userService.getUser).mockRejectedValue(missing);

    await seedService.seed();

    expect(createRole.mock.calls.map(([data]) => data.name)).toEqual(['admin', 'member']);
    createRole.mock.calls.forEach(([data]) => expect(CreateRoleDTOSchema.safeParse(data).success).toBe(true));
    expect(CreateUserDTOSchema.safeParse(createUser.mock.calls[0][0]).success).toBe(true);
    expect(createUser).toHaveBeenCalledWith({
      identities: ['admin@example.com'],
      mfa_enabled: true,
      is_active: true,
      roles: ['admin'],
      meta: { name: 'Administrator', email: 'admin@example.com' },
    });
  });

  it('should change nothing that is in place', async () => {
    await seedService.seed();

    expect(createRole).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('should make the configured address an administrator when it was a member', async () => {
    jest.mocked(userService.getUser).mockResolvedValue(buildIamUser(buildUser()));

    await seedService.seed();

    expect(updateUser).toHaveBeenCalledWith({ id: buildUser().id, roles: ['admin'] });
  });

  it('should try again after a failure, without creating anything on it', async () => {
    jest
      .mocked(roleService.getRole)
      .mockRejectedValueOnce(new Error('iam is down'))
      .mockRejectedValueOnce('iam is down');

    await seedService.seed();
    expect(createRole).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(2 * SEED_RETRY_MS);

    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should stop trying when asked to', async () => {
    jest.mocked(roleService.getRole).mockRejectedValue(new Error('iam is down'));
    await seedService.seed();

    seedService.stop();

    expect(jest.getTimerCount()).toBe(0);
  });
});
