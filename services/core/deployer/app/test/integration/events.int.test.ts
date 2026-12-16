import { createServer } from 'net';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { KafkaTransportAdapter } from '@spalx/kafka-transport-adapter';
import { serviceDiscoveryService } from '@spalx/service-discovery-pkg';
import { TransportAdapterName, transportService } from '@spalx/transport-pkg';

import { BROADCAST_ACTIONS } from '@/constants/deployer-action.constants';
import DeploymentLogWriter from '@/services/log/deployment-log.writer';
import eventBroadcaster from '@/services/events/event-broadcaster.service';
import sandboxRepository from '@/repositories/sandbox.repository';
import { COMMIT } from '../factories/sandbox.factory';

const KAFKA_IMAGE = 'apache/kafka:4.3.2';
const KAFKA_PORT = 9092;

jest.setTimeout(180_000);

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

describe('events on a real Kafka', () => {
  let kafka: StartedTestContainer;
  let adapter: KafkaTransportAdapter;

  beforeAll(async () => {
    // Clients are sent on to the address Kafka advertises, so the port has to be known before it starts.
    const port = await findFreePort();
    kafka = await new GenericContainer(KAFKA_IMAGE)
      .withExposedPorts({ container: KAFKA_PORT, host: port })
      .withEnvironment({
        KAFKA_NODE_ID: '1',
        KAFKA_PROCESS_ROLES: 'broker,controller',
        KAFKA_LISTENERS: `CLIENT://0.0.0.0:${KAFKA_PORT},LOCAL://localhost:9093,CONTROLLER://localhost:9091`,
        KAFKA_ADVERTISED_LISTENERS: `CLIENT://127.0.0.1:${port},LOCAL://localhost:9093`,
        KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: 'CLIENT:PLAINTEXT,LOCAL:PLAINTEXT,CONTROLLER:PLAINTEXT',
        KAFKA_INTER_BROKER_LISTENER_NAME: 'LOCAL',
        KAFKA_CONTROLLER_LISTENER_NAMES: 'CONTROLLER',
        KAFKA_CONTROLLER_QUORUM_VOTERS: '1@localhost:9091',
        KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: '1',
        KAFKA_HEAP_OPTS: '-Xmx256m -Xms256m',
      })
      .withWaitStrategy(Wait.forLogMessage(/Kafka Server started/))
      .start();

    jest
      .spyOn(serviceDiscoveryService, 'getService')
      .mockResolvedValue({ service_name: 'kafka', host: '127.0.0.1', port });
    adapter = new KafkaTransportAdapter('deployer');
    transportService.registerTransport(TransportAdapterName.Kafka, adapter);
    transportService.setActionsToBroadcast(BROADCAST_ACTIONS);
    await adapter.init();
  });

  afterAll(async () => {
    await adapter?.shutdown();
    await kafka?.stop();
  });

  async function readTopic(topic: string, count: number): Promise<{ data: Record<string, unknown> }[]> {
    const { stdout } = await kafka.exec([
      '/opt/kafka/bin/kafka-console-consumer.sh',
      ...['--bootstrap-server', 'localhost:9093', '--topic', topic, '--from-beginning'],
      ...['--max-messages', String(count), '--timeout-ms', '30000'],
    ]);
    return stdout
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }

  it('should reach a subscriber in the order they happened', async () => {
    const queued = await sandboxRepository.createWithin(1, {
      owner: { id: 'owner-1', name: 'Example Owner' },
      branch: 'main',
      commit: COMMIT,
      is_public: false,
      data_set: null,
    });
    if (!queued) {
      throw new Error('No spot was free');
    }
    const { sandbox, deployment } = queued;

    void eventBroadcaster.didChangeSandbox(sandbox.output());
    const started = await sandboxRepository.startDeployment(deployment.id);
    void eventBroadcaster.didChangeSandbox(started?.sandbox.output() ?? sandbox.output());
    const log = new DeploymentLogWriter({ deploymentId: deployment.id, sandboxId: sandbox.id, secrets: [] });
    await log.capture(async (onOutput) => onOutput(Buffer.from('x'.repeat(64_000 * 20))));
    await log.close();
    await eventBroadcaster.didRemoveSandbox({ id: sandbox.id, owner_id: 'owner-1', is_public: false });

    const changes = await readTopic('deployer.didChangeSandbox', 2);
    const parts = await readTopic('deployer.didAppendLog', 20);
    const removals = await readTopic('deployer.didRemoveSandbox', 1);
    expect(changes.map(({ data }) => (data.sandbox as { status: string }).status)).toEqual(['queued', 'deploying']);
    expect(parts.map(({ data }) => data.sequence)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
    expect(parts[0].data).toMatchObject({ sandbox_id: sandbox.id, deployment_id: deployment.id, owner_id: 'owner-1' });
    expect(removals[0].data).toEqual({ id: sandbox.id, owner_id: 'owner-1', is_public: false });
  });
});
