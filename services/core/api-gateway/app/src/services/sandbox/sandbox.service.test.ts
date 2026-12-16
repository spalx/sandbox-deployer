import auditLogService from '@/services/audit-log/audit-log.service';
import deployerService from '@/services/deployer/deployer.service';
import { buildCapacity, buildSandbox, buildUser, OTHER_ID } from '../../../test/support/factories';
import sandboxAccessService from './sandbox-access.service';
import sandboxTicketService from './sandbox-ticket.service';
import sandboxService from './sandbox.service';
import visibleSandboxesService from './visible-sandboxes.service';

jest.mock('@/services/audit-log/audit-log.service');
jest.mock('@/services/deployer/deployer.service');
jest.mock('./sandbox-access.service');
jest.mock('./sandbox-ticket.service');

const user = buildUser();
const sandbox = buildSandbox();
const view = { ...sandbox, is_owner: true };

describe('SandboxService', () => {
  beforeEach(() => {
    jest.mocked(deployerService.getSandbox).mockResolvedValue(sandbox);
    jest.mocked(sandboxTicketService.issue).mockResolvedValue('ticket-1');
  });

  it('should pass on the capacity, the branches, the data sets and the log', async () => {
    const branches = { default_branch: 'main', branches: [] };
    const dataSets = {
      data_sets: [{ name: 'large-shop', title: 'Large shop', description: 'A year of orders', requires: [] }],
    };
    const log = { deployment_id: 'd', parts: [] };
    jest.mocked(deployerService.getCapacity).mockResolvedValue(buildCapacity());
    jest.mocked(deployerService.getBranches).mockResolvedValue(branches);
    jest.mocked(deployerService.getDataSets).mockResolvedValue(dataSets);
    jest.mocked(deployerService.getDeploymentLog).mockResolvedValue(log);

    expect(await sandboxService.getCapacity()).toEqual(buildCapacity());
    expect(await sandboxService.getBranches()).toEqual(branches);
    expect(await sandboxService.getDataSets()).toEqual(dataSets);
    expect(await sandboxService.getLog('1', user, 4)).toEqual(log);
    expect(deployerService.getDeploymentLog).toHaveBeenCalledWith('1', user.id, 4);
  });

  it('should show each viewer which sandboxes are theirs', async () => {
    const shared = buildSandbox({ id: 'shared', owner: { id: OTHER_ID, name: 'Otto' }, is_public: true });
    jest.mocked(deployerService.getSandboxes).mockResolvedValue([sandbox, shared]);

    expect(await sandboxService.list(user)).toEqual([view, { ...shared, is_owner: false }]);
    expect(await sandboxService.get(sandbox.id, user)).toEqual(view);
    expect(visibleSandboxesService.withdraw('shared')).toBe(true);
  });

  it('should deploy in the name of the user', async () => {
    jest.mocked(deployerService.createSandbox).mockResolvedValue(sandbox);

    expect(await sandboxService.create({ is_public: false, data_sets: ['large-shop'] }, user)).toEqual(view);
    expect(deployerService.createSandbox).toHaveBeenCalledWith({
      owner: { id: user.id, name: user.name },
      branch: undefined,
      is_public: false,
      data_sets: ['large-shop'],
    });
  });

  it('should drop known access and record each change', async () => {
    jest.mocked(deployerService.deploySandbox).mockResolvedValue(sandbox);
    jest.mocked(deployerService.updateSandbox).mockResolvedValue(sandbox);
    jest.mocked(deployerService.destroySandbox).mockResolvedValue(sandbox);

    await sandboxService.deploy(sandbox.id, user, { branch: 'next', data_sets: [] });
    await sandboxService.changeVisibility(sandbox.id, user, true);
    await sandboxService.destroy(sandbox.id, user);

    expect(deployerService.deploySandbox).toHaveBeenCalledWith(sandbox.id, user.id, { branch: 'next', data_sets: [] });
    expect(sandboxAccessService.forget).toHaveBeenCalledTimes(3);
    expect(jest.mocked(auditLogService.record).mock.calls.map(([entry]) => entry.action)).toEqual([
      'sandbox.switch',
      'sandbox.share',
      'sandbox.destroy',
    ]);
  });

  it('should remember that others saw a sandbox before it is made private', async () => {
    jest.mocked(deployerService.getSandbox).mockResolvedValue(buildSandbox({ id: 'shared', is_public: true }));
    jest.mocked(deployerService.updateSandbox).mockResolvedValue(buildSandbox({ id: 'shared' }));

    await sandboxService.changeVisibility('shared', user, false);

    expect(visibleSandboxesService.withdraw('shared')).toBe(true);
  });

  it('should open a running sandbox with a ticket', async () => {
    const url = await sandboxService.open(sandbox.id, user);

    expect(url).toBe('https://sbx-abcd1234.example.com/__sandbox/enter?ticket=ticket-1');
    expect(sandboxTicketService.issue).toHaveBeenCalledWith({ userId: user.id, slug: 'abcd1234', isHttps: true });
    expect(JSON.stringify(jest.mocked(auditLogService.record).mock.calls)).not.toContain('ticket-1');
  });

  it.each(['queued', 'deploying', 'failed', 'destroying'] as const)('should not open a %s one', async (status) => {
    jest.mocked(deployerService.getSandbox).mockResolvedValue(buildSandbox({ status }));

    await expect(sandboxService.open(sandbox.id, user)).rejects.toMatchObject({ code: 409 });
    expect(sandboxTicketService.issue).not.toHaveBeenCalled();
  });
});
