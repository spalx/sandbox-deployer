import deploymentService from '@/services/deployment/deployment.service';
import recoveryService from '@/services/recovery/recovery.service';
import sandboxRemovalService from '@/services/sandbox/sandbox-removal.service';
import { Worker as FakeWorker } from '../../../test/mocks/bullmq';
import { BaseWorker } from './base.worker';
import deploymentWorker from './deployment.worker';
import maintenanceWorker from './maintenance.worker';

jest.mock('@spalx/telemetry-pkg', () => ({ observeWorker: jest.fn() }));
jest.mock('@/services/deployment/deployment.service');
jest.mock('@/services/recovery/recovery.service');
jest.mock('@/services/sandbox/sandbox-removal.service');

function start(worker: BaseWorker): FakeWorker {
  worker.initialize();
  return FakeWorker.instances.at(-1) as FakeWorker;
}

describe('DeploymentWorker', () => {
  it('should run one deployment at a time', async () => {
    const worker = start(deploymentWorker);

    await worker.processor({ name: 'Deploy', data: { deployment_id: 'deployment-1' } });

    expect(worker.name).toBe('SandboxDeployment');
    expect(worker.opts).toMatchObject({ concurrency: 1 });
    expect(deploymentService.run).toHaveBeenCalledWith('deployment-1');
  });
});

describe('MaintenanceWorker', () => {
  it('should remove sandboxes and reconcile', async () => {
    const worker = start(maintenanceWorker);

    await worker.processor({ name: 'Remove', data: { sandbox_id: 'sandbox-1' } });
    await worker.processor({ name: 'Reconcile', data: {} });

    expect(worker.name).toBe('SandboxMaintenance');
    expect(sandboxRemovalService.remove).toHaveBeenCalledWith('sandbox-1');
    expect(recoveryService.reconcile).toHaveBeenCalledTimes(1);
  });
});
