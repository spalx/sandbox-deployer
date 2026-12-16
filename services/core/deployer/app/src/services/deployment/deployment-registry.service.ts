import { RunningDeployment } from '@/interfaces/deployment.interface';

// The deployments this process is running, so one can be stopped from outside its job.
class DeploymentRegistry {
  private readonly running = new Map<string, RunningDeployment>();

  start(sandboxId: string): AbortController {
    const controller = new AbortController();
    let finish: () => void = () => undefined;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    this.running.set(sandboxId, { controller, finished, finish });
    return controller;
  }

  finish(sandboxId: string): void {
    this.running.get(sandboxId)?.finish();
    this.running.delete(sandboxId);
  }

  // Resolves once the deployment has ended, at once when there is none.
  async abort(sandboxId: string, reason: Error): Promise<void> {
    const deployment = this.running.get(sandboxId);
    deployment?.controller.abort(reason);
    await deployment?.finished;
  }

  async abortAll(reason: Error): Promise<void> {
    await Promise.all([...this.running.keys()].map((sandboxId) => this.abort(sandboxId, reason)));
  }
}

export default new DeploymentRegistry();
