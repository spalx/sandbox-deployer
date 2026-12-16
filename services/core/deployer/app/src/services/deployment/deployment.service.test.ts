import { SandboxStatus } from '@/constants/sandbox.constants';
import SandboxEntity from '@/entities/sandbox.entity';
import sandboxRepository from '@/repositories/sandbox.repository';
import deploymentRegistry from '@/services/deployment/deployment-registry.service';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import repositoryCredentialService from '@/services/git/repository-credential.service';
import sandboxResourceService from '@/services/sandbox/sandbox-resource.service';
import sandboxWorkspaceService from '@/services/sandbox/sandbox-workspace.service';
import {
  buildDeployment,
  buildSandbox,
  COMMIT,
  DEPLOYMENT_ID,
  SANDBOX_ID,
} from '../../../test/factories/sandbox.factory';
import deploymentService from './deployment.service';

const mockLog: string[] = [];

jest.mock('@/repositories/sandbox.repository');
jest.mock('@/services/events/event-broadcaster.service');
jest.mock('@/services/git/repository-credential.service');
jest.mock('@/services/sandbox/sandbox-resource.service');
jest.mock('@/services/sandbox/sandbox-workspace.service');
jest.mock('@/services/log/deployment-log.writer', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({
    writeLine: (text: string) => mockLog.push(text),
    capture: (run: (onOutput: (chunk: Buffer) => void) => Promise<unknown>) =>
      run((chunk) => mockLog.push(String(chunk))),
    close: async () => mockLog.push('<closed>'),
  })),
}));

const repository = jest.mocked(sandboxRepository);
const resources = jest.mocked(sandboxResourceService);
const workspace = jest.mocked(sandboxWorkspaceService);
const credentials = jest.mocked(repositoryCredentialService);

function announced(): SandboxStatus[] {
  return jest.mocked(eventBroadcaster.didChangeSandbox).mock.calls.map(([{ status }]) => status);
}

describe('DeploymentService - run', () => {
  beforeEach(() => {
    mockLog.length = 0;
    const at = (status: SandboxStatus, changes: Partial<SandboxEntity> = {}) => buildSandbox({ status, ...changes });
    repository.startDeployment.mockResolvedValue({
      sandbox: at(SandboxStatus.Deploying),
      deployment: buildDeployment(),
    });
    repository.findById.mockResolvedValue(at(SandboxStatus.Deploying));
    repository.setCommit.mockResolvedValue(at(SandboxStatus.Deploying));
    repository.completeDeployment.mockResolvedValue(at(SandboxStatus.Running));
    repository.failDeployment.mockResolvedValue(at(SandboxStatus.Failed));
    credentials.read.mockResolvedValue(null);
    credentials.secretsOf.mockReturnValue(['example-token-value']);
    resources.create.mockResolvedValue();
    resources.stop.mockResolvedValue();
    workspace.withCredential.mockImplementation(async (_sandbox, _credential, _signal, work) => await work());
    workspace.checkOut.mockResolvedValue(COMMIT);
    workspace.runRecipe.mockImplementation(async (_sandbox, _commit, _signal, onOutput) => {
      onOutput(Buffer.from('Building'));
    });
    workspace.readNotes.mockResolvedValue(' Sign in as demo\u0000, example-token-value \n');
  });

  it('should deploy, and store the commit and the cleaned notes', async () => {
    await deploymentService.run(DEPLOYMENT_ID);

    expect(repository.completeDeployment.mock.calls).toEqual([
      [SANDBOX_ID, DEPLOYMENT_ID, { commit: COMMIT, notes: 'Sign in as demo, [secret]' }],
    ]);
    expect(announced()).toEqual(['deploying', 'deploying', 'running']);
    expect(mockLog).toEqual([
      'Creating the sandbox',
      'Fetching the branch main',
      `Running the recipe on commit ${COMMIT}`,
      'Building',
      'Waiting for the sandbox to answer',
      'The sandbox is running.',
      '<closed>',
    ]);
    expect(resources.stop).not.toHaveBeenCalled();
  });

  it('should fetch and run the recipe while the credential is there, and wait for the port after', async () => {
    let inside = false;
    const states: [string, boolean][] = [];
    workspace.withCredential.mockImplementation(async (_sandbox, _credential, _signal, work) => {
      inside = true;
      const result = await work();
      inside = false;
      return result;
    });
    workspace.checkOut.mockImplementation(async () => {
      states.push(['fetch', inside]);
      return COMMIT;
    });
    workspace.runRecipe.mockImplementation(async () => void states.push(['recipe', inside]));
    workspace.waitForWebPort.mockImplementation(async () => void states.push(['port', inside]));

    await deploymentService.run(DEPLOYMENT_ID);

    expect(states).toEqual([
      ['fetch', true],
      ['recipe', true],
      ['port', false],
    ]);
  });

  it('should store no notes when the recipe left none', async () => {
    workspace.readNotes.mockResolvedValue('');

    await deploymentService.run(DEPLOYMENT_ID);

    expect(repository.completeDeployment.mock.calls[0][2].notes).toBeNull();
  });

  it('should do nothing for a deployment that no longer waits', async () => {
    repository.startDeployment.mockResolvedValue(null);

    await deploymentService.run(DEPLOYMENT_ID);

    expect(resources.create).not.toHaveBeenCalled();
    expect(announced()).toEqual([]);
  });

  it.each([
    ['is being destroyed', buildSandbox({ status: SandboxStatus.Destroying })],
    ['is gone', null],
  ])('should create nothing for a sandbox that %s by the time it begins', async (_name, sandbox) => {
    repository.findById.mockResolvedValue(sandbox);

    await deploymentService.run(DEPLOYMENT_ID);

    expect(resources.create).not.toHaveBeenCalled();
    await expect(deploymentRegistry.abort(SANDBOX_ID, new Error('destroyed'))).resolves.toBeUndefined();
  });

  it('should stop the container of a failed deployment, then record why, with secrets replaced', async () => {
    workspace.runRecipe.mockRejectedValue(new Error('The recipe printed example-token-value'));

    await deploymentService.run(DEPLOYMENT_ID);

    expect(repository.failDeployment.mock.calls).toEqual([[SANDBOX_ID, 'The recipe printed [secret]']]);
    expect(resources.stop.mock.invocationCallOrder[0]).toBeLessThan(
      repository.failDeployment.mock.invocationCallOrder[0]
    );
    expect(mockLog.slice(-2)).toEqual(['Failed: The recipe printed [secret]', '<closed>']);
    expect(announced().at(-1)).toBe('failed');
  });

  it('should record the failure although the container cannot be stopped', async () => {
    workspace.waitForEngine.mockRejectedValueOnce(new Error('no engine'));
    resources.stop.mockRejectedValue(new Error('timeout'));

    await deploymentService.run(DEPLOYMENT_ID);

    expect(repository.failDeployment).toHaveBeenCalledWith(SANDBOX_ID, 'no engine');
  });

  it('should fail when the credential cannot be read', async () => {
    credentials.read.mockRejectedValue(new Error('The file set in SANDBOX_REPO_KEY_FILE is empty'));

    await deploymentService.run(DEPLOYMENT_ID);

    expect(repository.failDeployment).toHaveBeenCalledWith(
      SANDBOX_ID,
      'The file set in SANDBOX_REPO_KEY_FILE is empty'
    );
  });

  it('should end a deployment that takes too long', async () => {
    jest.useFakeTimers();
    workspace.runRecipe.mockImplementation(
      (_sandbox, _commit, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('killed')));
        })
    );

    const run = deploymentService.run(DEPLOYMENT_ID);
    await jest.advanceTimersByTimeAsync(60 * 60_000);
    await run;
    jest.useRealTimers();

    expect(repository.failDeployment).toHaveBeenCalledWith(SANDBOX_ID, 'The deployment took longer than 60 minutes');
  });

  it('should announce nothing about a sandbox destroyed meanwhile, and let its removal go on', async () => {
    repository.failDeployment.mockResolvedValue(null);
    let aborted: Promise<void> | undefined;
    workspace.runRecipe.mockImplementation(async (_sandbox, _commit, signal) => {
      aborted = deploymentRegistry.abort(SANDBOX_ID, new Error('The sandbox was destroyed.'));
      signal.throwIfAborted();
    });

    await deploymentService.run(DEPLOYMENT_ID);

    await expect(aborted).resolves.toBeUndefined();
    expect(repository.failDeployment).toHaveBeenCalledWith(SANDBOX_ID, 'The sandbox was destroyed.');
    expect(announced()).toEqual(['deploying', 'deploying']);
  });
});
