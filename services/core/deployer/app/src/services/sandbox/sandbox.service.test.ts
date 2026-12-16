import { logger } from '@spalx/common-loggers-pkg';

import { SandboxStatus } from '@/constants/sandbox.constants';
import deploymentQueue from '@/queues/queues/deployment.queue';
import maintenanceQueue from '@/queues/queues/maintenance.queue';
import deploymentLogRepository from '@/repositories/deployment-log.repository';
import sandboxRepository from '@/repositories/sandbox.repository';
import capacityService from '@/services/capacity/capacity.service';
import dataSetService from '@/services/data-set/data-set.service';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import gitService from '@/services/git/git.service';
import reverseProxyService from '@/services/proxy/reverse-proxy.service';
import {
  buildDeployment,
  buildSandbox,
  COMMIT,
  DEPLOYMENT_ID,
  SANDBOX_ID,
} from '../../../test/factories/sandbox.factory';
import sandboxService from './sandbox.service';

jest.mock('@/queues/queues/deployment.queue');
jest.mock('@/queues/queues/maintenance.queue');
jest.mock('@/repositories/deployment-log.repository');
jest.mock('@/repositories/sandbox.repository');
jest.mock('@/services/capacity/capacity.service');
jest.mock('@/services/data-set/data-set.service');
jest.mock('@/services/events/event-broadcaster.service');
jest.mock('@/services/git/git.service');
jest.mock('@/services/proxy/reverse-proxy.service');

const repository = jest.mocked(sandboxRepository);
const OWNER = { id: SANDBOX_ID, viewer_id: 'owner-1' };
const OTHER = { id: SANDBOX_ID, viewer_id: 'other-1' };
const NO_DATA_SET = new Error('There is no data set named large-shop');
const CAPACITY = { total: 3, used: 1 } as Awaited<ReturnType<typeof capacityService.getCapacity>>;

function announced(): SandboxStatus[] {
  return jest.mocked(eventBroadcaster.didChangeSandbox).mock.calls.map(([{ status }]) => status);
}

describe('SandboxService', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    const queued = { sandbox: buildSandbox({ status: SandboxStatus.Queued }), deployment: buildDeployment() };
    repository.findById.mockResolvedValue(buildSandbox());
    repository.createWithin.mockResolvedValue(queued);
    repository.queueDeployment.mockResolvedValue(queued);
    repository.setVisibility.mockResolvedValue(buildSandbox({ is_public: true }));
    repository.startDestroying.mockResolvedValue(buildSandbox({ status: SandboxStatus.Destroying }));
    jest.mocked(capacityService.getSpots).mockResolvedValue({ total: 3, limited_by: 'maximum' });
    jest.mocked(capacityService.getCapacity).mockResolvedValue(CAPACITY);
    jest.mocked(gitService.resolveBranch).mockResolvedValue({ name: 'main', commit: COMMIT });
  });

  it('should list what the viewer may see', async () => {
    repository.findVisibleTo.mockResolvedValue([buildSandbox()]);

    await expect(sandboxService.list('owner-1')).resolves.toEqual([buildSandbox().output()]);
    expect(repository.findVisibleTo).toHaveBeenCalledWith('owner-1');
  });

  describe('create', () => {
    const input = { owner: { id: 'owner-1', name: 'Example Owner' }, is_public: false, data_sets: [] };

    it('should take a spot, queue the deployment and announce both', async () => {
      const created = await sandboxService.create(input);

      expect(created.status).toBe('queued');
      expect(repository.createWithin).toHaveBeenCalledWith(3, { ...input, branch: 'main', commit: COMMIT });
      expect(deploymentQueue.deploy).toHaveBeenCalledWith(DEPLOYMENT_ID);
      expect(announced()).toEqual(['queued']);
      expect(eventBroadcaster.didChangeCapacity).toHaveBeenCalledWith(CAPACITY);
    });

    it('should refuse when no spot is free', async () => {
      repository.createWithin.mockResolvedValue(null);

      await expect(sandboxService.create(input)).rejects.toMatchObject({ code: 409, message: 'No spot is free' });
      expect(deploymentQueue.deploy).not.toHaveBeenCalled();
    });

    it('should take no spot for a branch that does not exist', async () => {
      const error = new Error('The repository has no branch named typo');
      jest.mocked(gitService.resolveBranch).mockRejectedValue(error);

      await expect(sandboxService.create({ ...input, branch: 'typo' })).rejects.toBe(error);
      expect(repository.createWithin).not.toHaveBeenCalled();
    });

    it('should start on the data set it is given', async () => {
      await sandboxService.create({ ...input, data_sets: ['large-shop'] });

      expect(dataSetService.resolve).toHaveBeenCalledWith(['large-shop']);
      expect(repository.createWithin).toHaveBeenCalledWith(3, expect.objectContaining({ data_sets: ['large-shop'] }));
    });

    it('should take no spot for a data set that does not exist', async () => {
      jest.mocked(dataSetService.resolve).mockRejectedValue(NO_DATA_SET);

      await expect(sandboxService.create({ ...input, data_sets: ['large-shop'] })).rejects.toBe(NO_DATA_SET);
      expect(repository.createWithin).not.toHaveBeenCalled();
    });

    it('should fail the sandbox when its deployment cannot be queued', async () => {
      jest.mocked(deploymentQueue.deploy).mockRejectedValue(new Error('redis is down'));
      repository.failDeployment.mockResolvedValue(buildSandbox({ status: SandboxStatus.Failed }));

      await expect(sandboxService.create(input)).rejects.toThrow('redis is down');
      expect(repository.failDeployment).toHaveBeenCalledWith(SANDBOX_ID, 'The deployment could not be queued');
      expect(announced()).toEqual(['failed']);
    });
  });

  describe('deploy', () => {
    it.each([SandboxStatus.Running, SandboxStatus.Failed])('should redeploy a %s sandbox', async (status) => {
      repository.findById.mockResolvedValue(buildSandbox({ status, branch: 'develop' }));

      await expect(sandboxService.deploy(OWNER)).resolves.toMatchObject({ status: 'queued' });
      expect(gitService.resolveBranch).toHaveBeenCalledWith('develop');
    });

    it('should switch to the branch it is given', async () => {
      jest.mocked(gitService.resolveBranch).mockResolvedValue({ name: 'next', commit: COMMIT });

      await sandboxService.deploy({ ...OWNER, branch: 'next' });

      expect(gitService.resolveBranch).toHaveBeenCalledWith('next');
      expect(repository.queueDeployment).toHaveBeenCalledWith(SANDBOX_ID, 'next', COMMIT, []);
    });

    it.each([
      ['keep its data sets', undefined, ['large-shop']],
      ['change to other data sets', ['small-shop', 'reviews'], ['small-shop', 'reviews']],
      ['change to an empty start', [], []],
    ])('should %s', async (_name, given, expected) => {
      repository.findById.mockResolvedValue(buildSandbox({ data_sets: ['large-shop'] }));

      await sandboxService.deploy({ ...OWNER, data_sets: given });

      expect(dataSetService.resolve).toHaveBeenCalledWith(expected);
      expect(repository.queueDeployment).toHaveBeenCalledWith(SANDBOX_ID, 'main', COMMIT, expected);
    });

    it('should leave the sandbox as it is when its data set was removed', async () => {
      repository.findById.mockResolvedValue(buildSandbox({ data_sets: ['large-shop'] }));
      jest.mocked(dataSetService.resolve).mockRejectedValue(NO_DATA_SET);

      await expect(sandboxService.deploy(OWNER)).rejects.toBe(NO_DATA_SET);
      expect(repository.queueDeployment).not.toHaveBeenCalled();
    });

    it.each([SandboxStatus.Queued, SandboxStatus.Deploying, SandboxStatus.Destroying])(
      'should refuse while the sandbox is %s',
      async (status) => {
        repository.findById.mockResolvedValue(buildSandbox({ status }));

        await expect(sandboxService.deploy(OWNER)).rejects.toMatchObject({
          code: 409,
          message: `The sandbox is ${status}`,
        });
        expect(repository.queueDeployment).not.toHaveBeenCalled();
      }
    );

    it('should refuse when another request was first', async () => {
      repository.queueDeployment.mockResolvedValue(null);

      await expect(sandboxService.deploy(OWNER)).rejects.toMatchObject({ code: 409 });
    });
  });

  describe('update', () => {
    it('should change the visibility and announce it', async () => {
      await expect(sandboxService.update({ ...OWNER, is_public: true })).resolves.toMatchObject({ is_public: true });
      expect(repository.setVisibility).toHaveBeenCalledWith(SANDBOX_ID, true);
      expect(announced()).toEqual(['running']);
    });

    it('should refuse while the sandbox is being destroyed', async () => {
      repository.setVisibility.mockResolvedValue(null);

      await expect(sandboxService.update({ ...OWNER, is_public: true })).rejects.toMatchObject({ code: 409 });
    });
  });

  describe('destroy', () => {
    it.each(Object.values(SandboxStatus).filter((status) => status !== SandboxStatus.Destroying))(
      'should destroy a %s sandbox',
      async (status) => {
        repository.findById.mockResolvedValue(buildSandbox({ status }));

        await expect(sandboxService.destroy(OWNER)).resolves.toMatchObject({ status: 'destroying' });
        expect(maintenanceQueue.remove).toHaveBeenCalledWith(SANDBOX_ID);
        expect(announced()).toEqual(['destroying']);
      }
    );

    it('should refuse when it is already being destroyed', async () => {
      repository.startDestroying.mockResolvedValue(null);

      await expect(sandboxService.destroy(OWNER)).rejects.toMatchObject({ code: 409 });
      expect(maintenanceQueue.remove).not.toHaveBeenCalled();
    });

    it('should leave a removal that could not be queued to the next reconciliation', async () => {
      jest.mocked(maintenanceQueue.remove).mockRejectedValue(new Error('redis is down'));

      await expect(sandboxService.destroy(OWNER)).resolves.toMatchObject({ status: 'destroying' });
      expect(logger.error).toHaveBeenCalledTimes(1);
    });
  });

  describe('closing the connections of a withdrawn access', () => {
    const closeConnections = jest.mocked(reverseProxyService.closeConnections);

    // Holds the events back, to see what waits for them.
    function holdEvents(): () => void {
      let release: () => void = () => undefined;
      jest.mocked(eventBroadcaster.sent).mockReturnValue(
        new Promise((resolve) => {
          release = resolve;
        })
      );
      return release;
    }

    it('should close them after a visible sandbox became private, once the event is sent', async () => {
      repository.findById.mockResolvedValue(buildSandbox({ is_public: true }));
      const release = holdEvents();

      await sandboxService.update({ ...OWNER, is_public: false });
      expect(eventBroadcaster.didChangeSandbox).toHaveBeenCalledTimes(1);
      expect(closeConnections).not.toHaveBeenCalled();

      release();
      await new Promise(setImmediate);
      expect(closeConnections).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a private sandbox becomes visible', false, true],
      ['a visible one stays visible', true, true],
      ['a private one stays private', false, false],
    ])('should leave them open when %s', async (_name, before, after) => {
      repository.findById.mockResolvedValue(buildSandbox({ is_public: before }));

      await sandboxService.update({ ...OWNER, is_public: after });
      await new Promise(setImmediate);

      expect(closeConnections).not.toHaveBeenCalled();
    });

    it('should close them when a user is removed, also one without sandboxes', async () => {
      repository.findDestroyableOf.mockResolvedValue([]);

      await expect(sandboxService.destroyAllOf('owner-1')).resolves.toBe(0);
      await new Promise(setImmediate);

      expect(closeConnections).toHaveBeenCalledTimes(1);
    });
  });

  it("should destroy all of a user's sandboxes and count them", async () => {
    repository.findDestroyableOf.mockResolvedValue([buildSandbox({ id: 'a' }), buildSandbox({ id: 'b' })]);
    repository.startDestroying.mockResolvedValueOnce(buildSandbox()).mockResolvedValueOnce(null);

    await expect(sandboxService.destroyAllOf('owner-1')).resolves.toBe(1);
    expect(repository.findDestroyableOf).toHaveBeenCalledWith('owner-1');
  });

  describe('getLog', () => {
    const log = { deployment_id: DEPLOYMENT_ID, parts: [{ sequence: 3, text: 'c' }] };

    it('should read from the beginning, or after the part given', async () => {
      jest.mocked(deploymentLogRepository.findLatest).mockResolvedValue(log);

      await expect(sandboxService.getLog(OWNER)).resolves.toEqual(log);
      await sandboxService.getLog({ ...OWNER, after: 2 });

      expect(jest.mocked(deploymentLogRepository.findLatest).mock.calls).toEqual([
        [SANDBOX_ID, 0],
        [SANDBOX_ID, 2],
      ]);
    });

    it('should report a sandbox without a deployment as 404', async () => {
      jest.mocked(deploymentLogRepository.findLatest).mockResolvedValue(null);

      await expect(sandboxService.getLog(OWNER)).rejects.toMatchObject({ code: 404 });
    });
  });

  describe('who may do what', () => {
    const reads = [
      ['get', () => sandboxService.get(OTHER)],
      ['getLog', () => sandboxService.getLog(OTHER)],
    ] as const;
    const changes = [
      ['deploy', () => sandboxService.deploy(OTHER)],
      ['update', () => sandboxService.update({ ...OTHER, is_public: true })],
      ['destroy', () => sandboxService.destroy(OTHER)],
    ] as const;

    it.each([...reads, ...changes])('%s should hide a private sandbox of someone else', async (_name, act) => {
      await expect(act()).rejects.toMatchObject({ code: 404, message: 'The sandbox does not exist' });
    });

    it.each([...reads, ...changes])(
      '%s should answer the same for a sandbox that does not exist',
      async (_name, act) => {
        repository.findById.mockResolvedValue(null);

        await expect(act()).rejects.toMatchObject({ code: 404, message: 'The sandbox does not exist' });
      }
    );

    it.each(changes)("%s should be refused on someone else's visible sandbox", async (_name, act) => {
      repository.findById.mockResolvedValue(buildSandbox({ is_public: true }));

      await expect(act()).rejects.toMatchObject({ code: 403 });
    });

    it("should show someone else's visible sandbox", async () => {
      repository.findById.mockResolvedValue(buildSandbox({ is_public: true }));

      await expect(sandboxService.get(OTHER)).resolves.toMatchObject({ id: SANDBOX_ID });
    });
  });

  describe('checkAccess', () => {
    it.each([
      ['the owner of a running sandbox', {}, 'owner-1', true, SANDBOX_ID],
      ['anyone, to a visible running sandbox', { is_public: true }, 'other-1', true, SANDBOX_ID],
      ['the owner of a failed sandbox', { status: SandboxStatus.Failed }, 'owner-1', false, SANDBOX_ID],
      ['others, to a private sandbox', {}, 'other-1', false, null],
    ])('should answer for %s', async (_name, changes, viewerId, allowed, id) => {
      repository.findBySlug.mockResolvedValue(buildSandbox(changes));

      await expect(sandboxService.checkAccess('abcd1234', viewerId)).resolves.toEqual({ allowed, sandbox_id: id });
    });

    it('should refuse a sandbox that does not exist', async () => {
      repository.findBySlug.mockResolvedValue(null);

      await expect(sandboxService.checkAccess('abcd1234', 'owner-1')).resolves.toEqual({
        allowed: false,
        sandbox_id: null,
      });
    });
  });
});
