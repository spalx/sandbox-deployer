import appDataSource from '@/common/db/app-data-source';
import { SandboxStatus } from '@/constants/sandbox.constants';
import DeploymentEntity from '@/entities/deployment.entity';
import { QueuedDeployment } from '@/interfaces/deployment.interface';
import deploymentLogRepository from '@/repositories/deployment-log.repository';
import sandboxRepository from '@/repositories/sandbox.repository';
import { COMMIT } from '../factories/sandbox.factory';

async function create(ownerId = 'owner-1', isPublic = false): Promise<QueuedDeployment> {
  const queued = await sandboxRepository.createWithin(100, {
    owner: { id: ownerId, name: 'Example Owner' },
    branch: 'main',
    commit: COMMIT,
    is_public: isPublic,
    data_sets: [],
  });
  if (!queued) {
    throw new Error('No spot was free');
  }
  return queued;
}

async function createRunning(): Promise<QueuedDeployment> {
  const queued = await create();
  await sandboxRepository.startDeployment(queued.deployment.id);
  await sandboxRepository.completeDeployment(queued.sandbox.id, queued.deployment.id, { commit: COMMIT, notes: 'Hi' });
  return queued;
}

async function deploymentsOf(sandboxId: string): Promise<DeploymentEntity[]> {
  return await appDataSource
    .getRepository(DeploymentEntity)
    .find({ where: { sandbox_id: sandboxId }, order: { created_at: 'ASC' } });
}

describe('migrations', () => {
  it('should leave a schema that matches the entities', async () => {
    const { upQueries } = await appDataSource.instance.driver.createSchemaBuilder().log();

    // The id's default is gen_random_uuid(), which needs no extension, where TypeORM would name its own.
    const differences = upQueries.map(({ query }) => query).filter((query) => !query.includes('SET DEFAULT uuid'));
    expect(differences).toEqual([]);
  });

  it('should be reversible', async () => {
    for (const _migration of appDataSource.instance.migrations) {
      await appDataSource.instance.undoLastMigration();
    }
    await expect(appDataSource.query(`SELECT to_regclass('sandboxes') AS "table"`)).resolves.toEqual([{ table: null }]);

    await appDataSource.runMigrations();
  });
});

describe('SandboxRepository - createWithin', () => {
  it('should give one spot to exactly one of many requests made at once', async () => {
    const input = {
      owner: { id: 'owner-1', name: 'Example Owner' },
      branch: 'main',
      commit: COMMIT,
      is_public: false,
      data_sets: [],
    };

    const results = await Promise.all(Array.from({ length: 8 }, () => sandboxRepository.createWithin(1, input)));

    expect(results.filter(Boolean)).toHaveLength(1);
    await expect(sandboxRepository.count()).resolves.toBe(1);
  });

  it('should fill every spot and no more', async () => {
    const input = {
      owner: { id: 'owner-1', name: 'Example Owner' },
      branch: 'main',
      commit: COMMIT,
      is_public: false,
      data_sets: [],
    };

    const results = await Promise.all(Array.from({ length: 8 }, () => sandboxRepository.createWithin(3, input)));

    expect(results.filter(Boolean)).toHaveLength(3);
    await expect(sandboxRepository.count()).resolves.toBe(3);
  });

  it('should count a sandbox that is still being destroyed', async () => {
    const { sandbox } = await create();
    await sandboxRepository.startDestroying(sandbox.id);

    await expect(
      sandboxRepository.createWithin(1, {
        owner: { id: 'b', name: 'B' },
        branch: 'main',
        commit: COMMIT,
        is_public: false,
        data_sets: [],
      })
    ).resolves.toBeNull();
  });
});

describe('SandboxRepository - states', () => {
  it('should take a deployment from queued to running', async () => {
    const { sandbox, deployment } = await create();
    expect(sandbox.status).toBe('queued');

    const started = await sandboxRepository.startDeployment(deployment.id);
    expect(started?.sandbox.status).toBe('deploying');
    await expect(sandboxRepository.setCommit(sandbox.id, deployment.id, 'abc')).resolves.toMatchObject({
      commit: 'abc',
    });

    await expect(
      sandboxRepository.completeDeployment(sandbox.id, deployment.id, { commit: 'abc', notes: 'Hi' })
    ).resolves.toMatchObject({ status: 'running', notes: 'Hi', commit: 'abc' });
    await expect(deploymentsOf(sandbox.id)).resolves.toMatchObject([
      { status: 'succeeded', commit: 'abc', started_at: expect.any(Date), finished_at: expect.any(Date) },
    ]);
  });

  it('should start a deployment once', async () => {
    const { deployment } = await create();

    const started = await Promise.all([1, 2].map(() => sandboxRepository.startDeployment(deployment.id)));

    expect(started.filter(Boolean)).toHaveLength(1);
  });

  it('should queue one of two switches made at once, with the old notes and reason cleared', async () => {
    const { sandbox } = await createRunning();

    const queued = await Promise.all(
      ['a', 'b'].map((name) => sandboxRepository.queueDeployment(sandbox.id, name, 'c', []))
    );

    expect(queued.filter(Boolean)).toHaveLength(1);
    expect(queued.find(Boolean)?.sandbox).toMatchObject({ status: 'queued', notes: null, status_reason: null });
    await expect(deploymentsOf(sandbox.id)).resolves.toHaveLength(2);
  });

  it('should keep the data sets it is given, and empty it again', async () => {
    const input = { owner: { id: 'owner-1', name: 'Example Owner' }, branch: 'main', commit: COMMIT, is_public: false };
    const queued = await sandboxRepository.createWithin(1, { ...input, data_sets: ['large-shop'] });
    const id = queued?.sandbox.id ?? '';
    await expect(sandboxRepository.findById(id)).resolves.toMatchObject({ data_sets: ['large-shop'] });

    await sandboxRepository.failDeployment(id, 'status 3');
    await sandboxRepository.queueDeployment(id, 'main', COMMIT, ['small-shop', 'reviews']);
    await expect(sandboxRepository.findById(id)).resolves.toMatchObject({ data_sets: ['small-shop', 'reviews'] });

    await sandboxRepository.failDeployment(id, 'status 3');
    await sandboxRepository.queueDeployment(id, 'main', COMMIT, []);
    await expect(sandboxRepository.findById(id)).resolves.toMatchObject({ data_sets: [] });
  });

  it('should record why a deployment failed, and allow another', async () => {
    const { sandbox, deployment } = await create();
    await sandboxRepository.startDeployment(deployment.id);

    await expect(sandboxRepository.failDeployment(sandbox.id, 'status 3')).resolves.toMatchObject({
      status: 'failed',
      status_reason: 'status 3',
    });
    await expect(deploymentsOf(sandbox.id)).resolves.toMatchObject([{ status: 'failed', status_reason: 'status 3' }]);
    await expect(sandboxRepository.queueDeployment(sandbox.id, 'main', COMMIT, [])).resolves.not.toBeNull();
  });

  it('should let nothing bring back a sandbox that is being destroyed', async () => {
    const { sandbox, deployment } = await create();
    await sandboxRepository.startDeployment(deployment.id);
    await expect(sandboxRepository.startDestroying(sandbox.id)).resolves.toMatchObject({ status: 'destroying' });

    await expect(sandboxRepository.startDestroying(sandbox.id)).resolves.toBeNull();
    await expect(sandboxRepository.setVisibility(sandbox.id, true)).resolves.toBeNull();
    await expect(sandboxRepository.setCommit(sandbox.id, deployment.id, 'abc')).resolves.toBeNull();
    await expect(sandboxRepository.queueDeployment(sandbox.id, 'main', COMMIT, [])).resolves.toBeNull();
    await expect(
      sandboxRepository.completeDeployment(sandbox.id, deployment.id, { commit: 'abc', notes: null })
    ).resolves.toBeNull();
    await expect(sandboxRepository.failDeployment(sandbox.id, 'late')).resolves.toBeNull();
    await expect(sandboxRepository.findById(sandbox.id)).resolves.toMatchObject({ status: 'destroying' });
  });

  it('should not start the deployment of a sandbox destroyed while it waited', async () => {
    const { sandbox, deployment } = await create();
    await sandboxRepository.startDestroying(sandbox.id);

    await expect(sandboxRepository.startDeployment(deployment.id)).resolves.toBeNull();
  });

  it('should record the time of a change', async () => {
    const { sandbox } = await createRunning();
    await appDataSource.query(`UPDATE sandboxes SET updated_at = '2026-01-01'`);

    const updated = await sandboxRepository.setVisibility(sandbox.id, true);

    expect(updated?.updated_at.getTime()).toBeGreaterThan(new Date('2026-01-01').getTime());
  });
});

describe('SandboxRepository - reading', () => {
  it("should find the viewer's own sandboxes and the visible ones, newest first", async () => {
    const { sandbox: first } = await create('owner-1');
    await create('owner-2');
    const { sandbox: last } = await create('owner-2', true);

    const visible = await sandboxRepository.findVisibleTo('owner-1');

    expect(visible.map(({ id }) => id)).toEqual([last.id, first.id]);
  });

  it('should find by slug, by status and by owner', async () => {
    const { sandbox } = await create();
    const { sandbox: destroying } = await create();
    await sandboxRepository.startDestroying(destroying.id);

    await expect(sandboxRepository.findBySlug(sandbox.slug)).resolves.toMatchObject({ id: sandbox.id });
    await expect(sandboxRepository.findByStatus([SandboxStatus.Destroying])).resolves.toMatchObject([
      { id: destroying.id },
    ]);
    await expect(sandboxRepository.findDestroyableOf('owner-1')).resolves.toMatchObject([{ id: sandbox.id }]);
  });

  it('should delete a sandbox with its deployments and log', async () => {
    const { sandbox, deployment } = await create();
    await deploymentLogRepository.append(deployment.id, [{ sequence: 1, text: 'a' }]);

    await sandboxRepository.delete(sandbox.id);

    await expect(deploymentsOf(sandbox.id)).resolves.toEqual([]);
    await expect(appDataSource.query('SELECT * FROM deployment_log_parts')).resolves.toEqual([]);
  });
});

describe('DeploymentLogRepository', () => {
  it('should read the latest deployment, from the part after the given one', async () => {
    const { sandbox, deployment } = await createRunning();
    await deploymentLogRepository.append(deployment.id, [{ sequence: 1, text: 'old' }]);
    const next = await sandboxRepository.queueDeployment(sandbox.id, 'next', COMMIT, []);
    const id = next?.deployment.id ?? '';
    await deploymentLogRepository.append(id, [
      { sequence: 1, text: 'a' },
      { sequence: 2, text: 'b' },
    ]);

    await expect(deploymentLogRepository.findLatest(sandbox.id, 0)).resolves.toEqual({
      deployment_id: id,
      parts: [
        { sequence: 1, text: 'a' },
        { sequence: 2, text: 'b' },
      ],
    });
    await expect(deploymentLogRepository.findLatest(sandbox.id, 1)).resolves.toMatchObject({
      parts: [{ sequence: 2, text: 'b' }],
    });
  });

  it('should replace the parts it trims with a note', async () => {
    const { sandbox, deployment } = await create();
    await deploymentLogRepository.append(
      deployment.id,
      [1, 2, 3].map((sequence) => ({ sequence, text: String(sequence) }))
    );

    await deploymentLogRepository.trim(deployment.id, 2);

    await expect(deploymentLogRepository.findLatest(sandbox.id, 0)).resolves.toMatchObject({
      parts: [
        { sequence: 2, text: '[earlier output was removed]\n' },
        { sequence: 3, text: '3' },
      ],
    });
  });

  it('should find no log without a deployment', async () => {
    await expect(deploymentLogRepository.findLatest('a3f1c2d4-5b6e-4f70-8a91-b2c3d4e5f601', 0)).resolves.toBeNull();
  });
});
