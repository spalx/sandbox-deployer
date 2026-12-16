import { userService } from '@spalx/iam-pkg';
import { NotFoundError } from '@spalx/rest-pkg';

import { buildIamUser, buildUser, OWNER_ID } from '../../../test/support/factories';
import activeUserService from './active-user.service';

describe('ActiveUserService', () => {
  beforeEach(() => activeUserService.forget(OWNER_ID));

  it('should ask iam once while the answer is fresh, and again once forgotten', async () => {
    const getUser = jest.spyOn(userService, 'getUser').mockResolvedValue(buildIamUser(buildUser()));

    expect(await activeUserService.find(OWNER_ID)).toEqual(buildUser());
    await activeUserService.find(OWNER_ID);
    expect(getUser).toHaveBeenCalledTimes(1);

    activeUserService.forget(OWNER_ID);
    await activeUserService.find(OWNER_ID);
    expect(getUser).toHaveBeenCalledTimes(2);
  });

  it('should know a removed user from a failure to ask', async () => {
    const getUser = jest.spyOn(userService, 'getUser').mockRejectedValueOnce(new Error('iam is down'));
    await expect(activeUserService.find(OWNER_ID)).rejects.toThrow('iam is down');

    getUser.mockRejectedValueOnce(new NotFoundError('User not found'));
    await expect(activeUserService.find(OWNER_ID)).resolves.toBeNull();
  });
});
