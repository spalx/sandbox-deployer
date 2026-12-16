import { Queue as FakeQueue } from '../../../test/mocks/bullmq';
import deploymentQueue from './deployment.queue';
import maintenanceQueue from './maintenance.queue';

jest.mock('@spalx/telemetry-pkg', () => ({ observeQueue: jest.fn(), observeRedis: jest.fn() }));

describe('DeploymentQueue', () => {
  it('should queue each deployment once', async () => {
    deploymentQueue.initialize();

    await deploymentQueue.deploy('deployment-1');

    const queue = deploymentQueue.queue as unknown as FakeQueue;
    expect(queue.name).toBe('SandboxDeployment');
    expect(queue.add.mock.calls).toEqual([['Deploy', { deployment_id: 'deployment-1' }, { jobId: 'deployment-1' }]]);
  });
});

describe('MaintenanceQueue', () => {
  it('should queue a removal once, retried when it fails', async () => {
    maintenanceQueue.initialize();

    await maintenanceQueue.remove('sandbox-1');

    const queue = maintenanceQueue.queue as unknown as FakeQueue;
    expect(queue.name).toBe('SandboxMaintenance');
    expect(queue.add.mock.calls).toEqual([
      [
        'Remove',
        { sandbox_id: 'sandbox-1' },
        { jobId: 'remove-sandbox-1', attempts: 3, backoff: { type: 'fixed', delay: 5_000 } },
      ],
    ]);
  });

  it('should schedule the reconciliation', async () => {
    maintenanceQueue.initialize();

    await maintenanceQueue.scheduleReconcile();

    expect((maintenanceQueue.queue as unknown as FakeQueue).upsertJobScheduler.mock.calls).toEqual([
      ['reconcile-sandboxes', { every: 15_000 }, { name: 'Reconcile', data: {} }],
    ]);
  });
});
