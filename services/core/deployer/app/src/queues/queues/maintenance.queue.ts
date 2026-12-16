import {
  MaintenanceJobName,
  QUEUE_MAINTENANCE,
  RECONCILE_INTERVAL_MS,
  RECONCILE_SCHEDULER_ID,
  REMOVE_ATTEMPTS,
  REMOVE_RETRY_DELAY_MS,
} from '@/constants/queue.constants';
import { RemoveJobData } from '@/interfaces/deployment.interface';
import { BaseQueue } from '@/queues/queues/base.queue';

class MaintenanceQueue extends BaseQueue {
  constructor() {
    super(QUEUE_MAINTENANCE);
  }

  // Adds nothing while the sandbox's removal is still waiting or running.
  async remove(sandboxId: string): Promise<void> {
    const data: RemoveJobData = { sandbox_id: sandboxId };
    await this.add(MaintenanceJobName.Remove, data, {
      jobId: `remove-${sandboxId}`,
      attempts: REMOVE_ATTEMPTS,
      backoff: { type: 'fixed', delay: REMOVE_RETRY_DELAY_MS },
    });
  }

  async scheduleReconcile(): Promise<void> {
    await this.upsertJobScheduler(
      RECONCILE_SCHEDULER_ID,
      { every: RECONCILE_INTERVAL_MS },
      { name: MaintenanceJobName.Reconcile, data: {} }
    );
  }
}

export default new MaintenanceQueue();
