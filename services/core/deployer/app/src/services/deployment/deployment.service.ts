import { logger } from '@spalx/common-loggers-pkg';

import { errorMessage } from '@/common/error-message';
import { plainText } from '@/common/plain-text';
import sandboxConfig from '@/config/sandbox.config';
import { SandboxStatus } from '@/constants/sandbox.constants';
import SandboxEntity from '@/entities/sandbox.entity';
import DeploymentFailedError from '@/errors/deployment-failed.error';
import { DeploymentResult, QueuedDeployment } from '@/interfaces/deployment.interface';
import { RepositoryCredential } from '@/interfaces/repository.interface';
import sandboxRepository from '@/repositories/sandbox.repository';
import deploymentRegistry from '@/services/deployment/deployment-registry.service';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import repositoryCredentialService from '@/services/git/repository-credential.service';
import DeploymentLogWriter from '@/services/log/deployment-log.writer';
import sandboxResourceService from '@/services/sandbox/sandbox-resource.service';
import sandboxWorkspaceService from '@/services/sandbox/sandbox-workspace.service';

class DeploymentService {
  // Runs a queued deployment to its end. A failed one is recorded on the sandbox rather than thrown.
  async run(deploymentId: string): Promise<void> {
    const started = await sandboxRepository.startDeployment(deploymentId);
    if (!started) {
      logger.info('The deployment is no longer waiting', { deployment_id: deploymentId });
      return;
    }

    const { sandbox } = started;
    const controller = deploymentRegistry.start(sandbox.id);
    const minutes = sandboxConfig.deploy_timeout_minutes;
    const timer = setTimeout(
      () => controller.abort(new DeploymentFailedError(`The deployment took longer than ${minutes} minutes`)),
      minutes * 60_000
    );
    try {
      // A removal that began before the deployment was registered found nothing to abort, so it is looked for here.
      const current = await sandboxRepository.findById(sandbox.id);
      if (current?.status !== SandboxStatus.Deploying) {
        return;
      }
      this.announce(sandbox);
      await this.deployOrFail(started, controller.signal);
    } finally {
      clearTimeout(timer);
      deploymentRegistry.finish(sandbox.id);
    }
  }

  private async deployOrFail({ sandbox, deployment }: QueuedDeployment, signal: AbortSignal): Promise<void> {
    let secrets: string[] = [];
    let log: DeploymentLogWriter | null = null;
    try {
      const credential = await repositoryCredentialService.read();
      secrets = repositoryCredentialService.secretsOf(credential);
      log = new DeploymentLogWriter({ deploymentId: deployment.id, sandboxId: sandbox.id, secrets });

      const result = await this.deploy(sandbox, deployment.id, credential, log, signal);
      signal.throwIfAborted();
      log.writeLine('The sandbox is running.');
      await log.close();
      const notes = plainText(result.notes ?? '', secrets).trim() || null;
      this.announce(await sandboxRepository.completeDeployment(sandbox.id, deployment.id, { ...result, notes }));
    } catch (error) {
      const reason = plainText(errorMessage(signal.aborted ? signal.reason : error), secrets);
      logger.warn('A deployment failed', { sandbox_id: sandbox.id, deployment_id: deployment.id, reason });
      log?.writeLine(`Failed: ${reason}`);
      await log?.close();
      await this.stop(sandbox);
      this.announce(await sandboxRepository.failDeployment(sandbox.id, reason));
    }
  }

  private async deploy(
    sandbox: SandboxEntity,
    deploymentId: string,
    credential: RepositoryCredential | null,
    log: DeploymentLogWriter,
    signal: AbortSignal
  ): Promise<DeploymentResult> {
    log.writeLine('Creating the sandbox');
    await sandboxResourceService.create(sandbox, signal);
    await sandboxWorkspaceService.waitForEngine(sandbox, signal);
    await sandboxWorkspaceService.removePrevious(sandbox, signal);

    const commit = await sandboxWorkspaceService.withCredential(sandbox, credential, signal, async () => {
      log.writeLine(`Fetching the branch ${sandbox.branch}`);
      const fetched = await log.capture((onOutput) => sandboxWorkspaceService.checkOut(sandbox, signal, onOutput));
      this.announce(await sandboxRepository.setCommit(sandbox.id, deploymentId, fetched));

      log.writeLine(`Running the recipe on commit ${fetched}`);
      await log.capture((onOutput) => sandboxWorkspaceService.runRecipe(sandbox, fetched, signal, onOutput));
      return fetched;
    });

    log.writeLine('Waiting for the sandbox to answer');
    await sandboxWorkspaceService.waitForWebPort(sandbox, signal);
    return { commit, notes: await sandboxWorkspaceService.readNotes(sandbox, signal) };
  }

  private async stop(sandbox: SandboxEntity): Promise<void> {
    try {
      await sandboxResourceService.stop(sandbox);
    } catch (error) {
      logger.error('The container of a failed deployment could not be stopped', {
        sandbox_id: sandbox.id,
        error: errorMessage(error),
      });
    }
  }

  private announce(sandbox: SandboxEntity | null): void {
    if (sandbox) {
      void eventBroadcaster.didChangeSandbox(sandbox.output());
    }
  }
}

export default new DeploymentService();
