import { LessThan, MoreThan } from 'typeorm';

import appDataSource from '@/common/db/app-data-source';
import { LOG_TRIMMED_TEXT } from '@/constants/log.constants';
import { DeploymentLogDTO, DeploymentLogPartDTO } from '@/dto/deployment-log.dto';
import DeploymentEntity from '@/entities/deployment.entity';
import DeploymentLogPartEntity from '@/entities/deployment-log-part.entity';

class DeploymentLogRepository {
  async append(deploymentId: string, parts: DeploymentLogPartDTO[]): Promise<void> {
    await appDataSource
      .getRepository(DeploymentLogPartEntity)
      .insert(parts.map((part) => ({ ...part, deployment_id: deploymentId })));
  }

  // Replaces every part up to the given one with a note that they were removed.
  async trim(deploymentId: string, sequence: number): Promise<void> {
    await appDataSource.transaction(async (manager) => {
      const parts = manager.getRepository(DeploymentLogPartEntity);
      await parts.delete({ deployment_id: deploymentId, sequence: LessThan(sequence) });
      await parts.update({ deployment_id: deploymentId, sequence }, { text: LOG_TRIMMED_TEXT });
    });
  }

  // The log of the sandbox's latest deployment, from the part after the given one.
  async findLatest(sandboxId: string, after: number): Promise<DeploymentLogDTO | null> {
    const deployment = await appDataSource.getRepository(DeploymentEntity).findOne({
      select: { id: true },
      where: { sandbox_id: sandboxId },
      order: { created_at: 'DESC' },
    });
    if (!deployment) {
      return null;
    }

    const parts = await appDataSource.getRepository(DeploymentLogPartEntity).find({
      select: { sequence: true, text: true },
      where: { deployment_id: deployment.id, sequence: MoreThan(after) },
      order: { sequence: 'ASC' },
    });
    return { deployment_id: deployment.id, parts: parts.map(({ sequence, text }) => ({ sequence, text })) };
  }
}

export default new DeploymentLogRepository();
