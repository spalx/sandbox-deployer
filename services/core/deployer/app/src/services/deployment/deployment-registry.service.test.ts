import deploymentRegistry from './deployment-registry.service';

describe('DeploymentRegistry', () => {
  it('should abort a running deployment and wait until it has ended', async () => {
    const reason = new Error('destroyed');
    const { signal } = deploymentRegistry.start('sandbox-1');
    let ended = false;

    const aborted = deploymentRegistry.abort('sandbox-1', reason).then(() => {
      ended = true;
    });
    await new Promise(setImmediate);

    expect(signal.reason).toBe(reason);
    expect(ended).toBe(false);
    deploymentRegistry.finish('sandbox-1');
    await aborted;
    expect(ended).toBe(true);
  });

  it('should have nothing to wait for when no deployment runs', async () => {
    await expect(deploymentRegistry.abort('sandbox-2', new Error('destroyed'))).resolves.toBeUndefined();
    expect(() => deploymentRegistry.finish('sandbox-2')).not.toThrow();
  });

  it('should abort every deployment', async () => {
    const controllers = ['a', 'b'].map((id) => deploymentRegistry.start(id));

    const aborted = deploymentRegistry.abortAll(new Error('restart'));
    ['a', 'b'].forEach((id) => deploymentRegistry.finish(id));
    await aborted;

    expect(controllers.map(({ signal }) => signal.aborted)).toEqual([true, true]);
  });
});
