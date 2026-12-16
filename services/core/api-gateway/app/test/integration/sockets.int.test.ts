import { io, Socket } from 'socket.io-client';
import { CorrelatedMessage, transportService } from '@spalx/transport-pkg';

import '@/app';
import { DeployerEvent } from '@/common/constants/deployer.constants';
import { ADMIN_ID, buildCapacity, buildSandbox, OTHER_ID, OWNER_ID } from '../support/factories';
import { FakeServices } from '../support/fake-services';
import { Gateway } from '../support/gateway';
import { accessTokenFor } from '../support/iam-keys';

type Received = [event: string, payload: unknown][];

const log = { deployment_id: 'deployment-1', sequence: 1, text: 'building' };

let services: FakeServices;
let gateway: Gateway;
let sockets: Socket[];

beforeEach(async () => {
  services = new FakeServices();
  services.install();
  gateway = new Gateway();
  await gateway.start();
  sockets = [];
});

afterEach(async () => {
  sockets.forEach((socket) => socket.close());
  await gateway.stop();
});

function open(token?: string): { socket: Socket; received: Received; connected: Promise<string> } {
  const socket = io(gateway.url, {
    transports: ['websocket'],
    reconnection: false,
    ...(token ? { auth: { token } } : {}),
  });
  sockets.push(socket);
  const received: Received = [];
  socket.onAny((event: string, payload: unknown) => received.push([event, payload]));
  const connected = new Promise<string>((resolve) => {
    socket.on('connect', () => resolve('connected'));
    socket.on('connect_error', (error) => resolve(error.message));
  });
  return { socket, received, connected };
}

async function listen(userId: string): Promise<{ socket: Socket; received: Received }> {
  const opened = open(await accessTokenFor(userId));
  expect(await opened.connected).toBe('connected');
  return opened;
}

// Through the subscription the app registers for the topic, as Kafka's adapter delivers it.
async function announce(event: DeployerEvent, data: object): Promise<void> {
  const deliver = transportService.getSubscribedBroadcastableActions()[event];
  await deliver(CorrelatedMessage.create('1', event, 'Kafka', data));
  await new Promise((resolve) => setTimeout(resolve, 50));
}

describe('Who receives what', () => {
  it('should tell only the owner about a private sandbox', async () => {
    const [owner, other, admin] = [await listen(OWNER_ID), await listen(OTHER_ID), await listen(ADMIN_ID)];
    const sandbox = buildSandbox();

    await announce(DeployerEvent.DidChangeSandbox, { sandbox });
    await announce(DeployerEvent.DidAppendLog, {
      sandbox_id: sandbox.id,
      owner_id: OWNER_ID,
      is_public: false,
      ...log,
    });
    await announce(DeployerEvent.DidRemoveSandbox, { id: sandbox.id, owner_id: OWNER_ID, is_public: false });

    expect(owner.received).toEqual([
      ['sandbox.changed', { ...sandbox, is_owner: true }],
      ['sandbox.log', { sandbox_id: sandbox.id, ...log }],
      ['sandbox.removed', { id: sandbox.id }],
    ]);
    expect(other.received).toEqual([]);
    expect(admin.received).toEqual([]);
  });

  it('should tell everyone about a visible one, each with their own view', async () => {
    const [owner, other] = [await listen(OWNER_ID), await listen(OTHER_ID)];
    const sandbox = buildSandbox({ is_public: true });

    await announce(DeployerEvent.DidChangeSandbox, { sandbox });
    await announce(DeployerEvent.DidAppendLog, { sandbox_id: sandbox.id, owner_id: OWNER_ID, is_public: true, ...log });
    await announce(DeployerEvent.DidRemoveSandbox, { id: sandbox.id, owner_id: OWNER_ID, is_public: true });

    expect(owner.received[0]).toEqual(['sandbox.changed', { ...sandbox, is_owner: true }]);
    expect(other.received).toEqual([
      ['sandbox.changed', { ...sandbox, is_owner: false }],
      ['sandbox.log', { sandbox_id: sandbox.id, ...log }],
      ['sandbox.removed', { id: sandbox.id }],
    ]);
    expect(owner.received).toHaveLength(3);
  });

  it('should take a sandbox away from others when it becomes private, once', async () => {
    const [owner, other] = [await listen(OWNER_ID), await listen(OTHER_ID)];
    const shown = buildSandbox({ is_public: true });

    await announce(DeployerEvent.DidChangeSandbox, { sandbox: shown });
    await announce(DeployerEvent.DidChangeSandbox, { sandbox: { ...shown, is_public: false } });
    await announce(DeployerEvent.DidChangeSandbox, { sandbox: { ...shown, is_public: false, branch: 'secret' } });

    expect(other.received.map(([event]) => event)).toEqual(['sandbox.changed', 'sandbox.removed']);
    expect(other.received[1][1]).toEqual({ id: shown.id });
    expect(owner.received.map(([event]) => event)).toEqual(['sandbox.changed', 'sandbox.changed', 'sandbox.changed']);
  });

  it('should do so for one that became visible before this gateway started', async () => {
    services.sandboxes = [buildSandbox({ is_public: true })];
    const other = await listen(OTHER_ID);

    await gateway.call('PUT', `/api/v1/sandboxes/${services.sandboxes[0].id}`, {
      userId: OWNER_ID,
      body: { is_public: false },
    });
    await announce(DeployerEvent.DidChangeSandbox, { sandbox: services.sandboxes[0] });

    expect(other.received).toEqual([['sandbox.removed', { id: services.sandboxes[0].id }]]);
  });

  it('should tell everyone about the spots', async () => {
    const [owner, other] = [await listen(OWNER_ID), await listen(OTHER_ID)];

    await announce(DeployerEvent.DidChangeCapacity, buildCapacity());

    expect(owner.received).toEqual([['capacity.changed', buildCapacity()]]);
    expect(other.received).toEqual(owner.received);
  });

  it('should refuse an event that does not follow the contract', async () => {
    await expect(announce(DeployerEvent.DidChangeSandbox, { sandbox: { id: 'x' } })).rejects.toThrow();
  });
});

describe('Who may connect', () => {
  it('should refuse a socket without a token, with a bad one, or of an unknown user', async () => {
    const answers = await Promise.all([
      open().connected,
      open('nonsense').connected,
      open(await accessTokenFor(OWNER_ID, { expiresInSeconds: -1 })).connected,
      open(await accessTokenFor(crypto.randomUUID())).connected,
    ]);

    expect(answers).toEqual(['Unauthorized', 'Unauthorized', 'Unauthorized', 'Unauthorized']);
  });

  it('should end the connection with its token', async () => {
    const { socket, connected } = open(await accessTokenFor(OWNER_ID, { expiresInSeconds: 2 }));
    expect(await connected).toBe('connected');

    const reason = await new Promise((resolve) => socket.on('disconnect', resolve));

    expect(reason).toBe('io server disconnect');
  });

  it('should disconnect a removed user at once', async () => {
    const { socket } = await listen(OTHER_ID);
    const ended = new Promise((resolve) => socket.on('disconnect', resolve));

    await gateway.call('DELETE', `/api/v1/users/${OTHER_ID}`, { userId: ADMIN_ID });

    await ended;
    expect(socket.connected).toBe(false);
  });
});
