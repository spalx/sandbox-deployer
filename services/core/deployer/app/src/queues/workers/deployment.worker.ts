import { Job } from 'bullmq';

import sandboxConfig from '@/config/sandbox.config';
import { DeploymentJobName, QUEUE_DEPLOYMENT } from '@/constants/queue.constants';
import { DeployJobData } from '@/interfaces/deployment.interface';
import { BaseWorker } from '@/queues/workers/base.worker';
import deploymentService from '@/services/deployment/deployment.service';

class DeploymentWorker extends BaseWorker {
  constructor() {
    super(
      QUEUE_DEPLOYMENT,
      {
        [DeploymentJobName.Deploy]: async (job: Job<DeployJobData>) => {
          await deploymentService.run(job.data.deployment_id);
        },
      },
      { concurrency: sandboxConfig.deploy_concurrency }
    );
  }
}

export default new DeploymentWorker();
