import { DeploymentJobName, QUEUE_DEPLOYMENT } from '@/constants/queue.constants';
import { DeployJobData } from '@/interfaces/deployment.interface';
import { BaseQueue } from '@/queues/queues/base.queue';

class DeploymentQueue extends BaseQueue {
  constructor() {
    super(QUEUE_DEPLOYMENT);
  }

  async deploy(deploymentId: string): Promise<void> {
    const data: DeployJobData = { deployment_id: deploymentId };
    await this.add(DeploymentJobName.Deploy, data, { jobId: deploymentId });
  }
}

export default new DeploymentQueue();
