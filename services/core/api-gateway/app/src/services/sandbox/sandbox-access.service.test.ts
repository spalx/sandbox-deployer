import { logger } from '@spalx/common-loggers-pkg';

import { ServiceUnavailableError } from '@/common/errors/service-unavailable.error';
import deployerService from '@/services/deployer/deployer.service';
import activeUserService from '@/services/user/active-user.service';
import { buildUser, OWNER_ID } from '../../../test/support/factories';
import sandboxAccessService from './sandbox-access.service';
import sandboxPassService from './sandbox-pass.service';
import sandboxTicketService from './sandbox-ticket.service';

jest.mock('@/services/deployer/deployer.service');
jest.mock('@/services/user/active-user.service');
jest.mock('./sandbox-ticket.service');

const SLUG = 'abcd1234';
const ID = 'sandbox-1';

describe('SandboxAccessService', () => {
  let pass: string;

  beforeEach(async () => {
    sandboxAccessService.forget({ id: ID, slug: SLUG });
    pass = await sandboxPassService.issue({ sub: OWNER_ID, slug: SLUG });
    jest.mocked(activeUserService.find).mockResolvedValue(buildUser());
    jest.mocked(deployerService.checkAccess).mockResolvedValue({ allowed: true, sandbox_id: ID });
  });

  it('should exchange a ticket at its own address only', async () => {
    const take = jest
      .mocked(sandboxTicketService.take)
      .mockResolvedValue({ userId: OWNER_ID, slug: SLUG, isHttps: true });

    expect(await sandboxAccessService.enter('ticket', SLUG)).toEqual({ pass: expect.any(String), isHttps: true });
    expect(await sandboxAccessService.enter('ticket', 'other123')).toBeNull();
    take.mockResolvedValue(null);
    expect(await sandboxAccessService.enter('ticket', SLUG)).toBeNull();
  });

  it('should keep the answer of the deployer until the sandbox changes', async () => {
    expect(await sandboxAccessService.isAllowed(pass, SLUG)).toBe(true);
    expect(await sandboxAccessService.isAllowed(pass, SLUG)).toBe(true);
    expect(deployerService.checkAccess).toHaveBeenCalledTimes(1);

    sandboxAccessService.forget({ id: 'another', slug: 'other123' });
    await sandboxAccessService.isAllowed(pass, SLUG);
    expect(deployerService.checkAccess).toHaveBeenCalledTimes(1);

    sandboxAccessService.forget({ id: ID });
    await sandboxAccessService.isAllowed(pass, SLUG);
    expect(deployerService.checkAccess).toHaveBeenCalledTimes(2);
  });

  it('should drop an answer that was on the way while the sandbox changed', async () => {
    let answer: (access: { allowed: boolean; sandbox_id: string }) => void = () => undefined;
    jest.mocked(deployerService.checkAccess).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const asked = sandboxAccessService.isAllowed(pass, SLUG);
    while (!jest.mocked(deployerService.checkAccess).mock.calls.length) {
      await new Promise(setImmediate);
    }

    sandboxAccessService.forget({ id: ID, slug: SLUG });
    answer({ allowed: true, sandbox_id: ID });
    await asked;
    jest.mocked(deployerService.checkAccess).mockResolvedValue({ allowed: false, sandbox_id: ID });

    expect(await sandboxAccessService.isAllowed(pass, SLUG)).toBe(false);
  });

  it('should refuse the pass of another sandbox and a removed user', async () => {
    expect(await sandboxAccessService.isAllowed(pass, 'other123')).toBe(false);
    expect(deployerService.checkAccess).not.toHaveBeenCalled();

    jest.mocked(activeUserService.find).mockResolvedValue(null);
    expect(await sandboxAccessService.isAllowed(pass, SLUG)).toBe(false);
  });

  it.each([new ServiceUnavailableError(new Error('down')), new Error('down'), 'down'])(
    'should refuse, and log, when it cannot tell (%p)',
    async (failure) => {
      jest.mocked(deployerService.checkAccess).mockRejectedValue(failure);

      expect(await sandboxAccessService.isAllowed(pass, SLUG)).toBe(false);
      expect(logger.error).toHaveBeenCalledWith(expect.any(String), { slug: SLUG, error: 'down' });
    }
  );
});
