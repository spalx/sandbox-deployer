import { Job } from 'bullmq';

import { MAINTENANCE_CONCURRENCY, MaintenanceJobName, QUEUE_MAINTENANCE } from '@/constants/queue.constants';
import { RemoveJobData } from '@/interfaces/deployment.interface';
import { BaseWorker } from '@/queues/workers/base.worker';
import recoveryService from '@/services/recovery/recovery.service';
import sandboxRemovalService from '@/services/sandbox/sandbox-removal.service';

class MaintenanceWorker extends BaseWorker {
  constructor() {
    super(
      QUEUE_MAINTENANCE,
      {
        [MaintenanceJobName.Remove]: async (job: Job<RemoveJobData>) => {
          await sandboxRemovalService.remove(job.data.sandbox_id);
        },
        [MaintenanceJobName.Reconcile]: async () => {
          await recoveryService.reconcile();
        },
      },
      { concurrency: MAINTENANCE_CONCURRENCY }
    );
  }
}

export default new MaintenanceWorker();
