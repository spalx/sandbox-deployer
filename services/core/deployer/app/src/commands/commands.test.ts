import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import branchController from '@/controllers/branch.controller';
import capacityController from '@/controllers/capacity.controller';
import sandboxController from '@/controllers/sandbox.controller';
import capacityService from '@/services/capacity/capacity.service';
import dataSetService from '@/services/data-set/data-set.service';
import gitService from '@/services/git/git.service';
import BaseCommand from './base.command';
import GetBranchesCommand from './branch/get-branches.command';
import GetCapacityCommand from './capacity/get-capacity.command';
import GetDataSetsCommand from './data-set/get-data-sets.command';
import CheckAccessCommand from './sandbox/check-access.command';
import CreateSandboxCommand from './sandbox/create-sandbox.command';
import DeploySandboxCommand from './sandbox/deploy-sandbox.command';
import DestroySandboxCommand from './sandbox/destroy-sandbox.command';
import DestroyUserSandboxesCommand from './sandbox/destroy-user-sandboxes.command';
import GetDeploymentLogCommand from './sandbox/get-deployment-log.command';
import GetSandboxCommand from './sandbox/get-sandbox.command';
import GetSandboxesCommand from './sandbox/get-sandboxes.command';
import UpdateSandboxCommand from './sandbox/update-sandbox.command';

const REQUEST = CorrelatedMessage.create('c0ffee00-0000-4000-8000-000000000001', 'action', TransportAdapterName.HTTP);

describe('sandbox commands', () => {
  it.each<[keyof typeof sandboxController, BaseCommand]>([
    ['getSandboxes', new GetSandboxesCommand()],
    ['getSandbox', new GetSandboxCommand()],
    ['createSandbox', new CreateSandboxCommand()],
    ['deploySandbox', new DeploySandboxCommand()],
    ['updateSandbox', new UpdateSandboxCommand()],
    ['destroySandbox', new DestroySandboxCommand()],
    ['destroyUserSandboxes', new DestroyUserSandboxesCommand()],
    ['getDeploymentLog', new GetDeploymentLogCommand()],
    ['checkAccess', new CheckAccessCommand()],
  ])('should hand the request to %s and return its answer', async (method, command) => {
    const answer = {};
    const handle = jest.spyOn(sandboxController, method).mockResolvedValue(answer as never);

    await expect(command.execute(REQUEST)).resolves.toBe(answer);
    expect(handle).toHaveBeenCalledWith(REQUEST);
  });
});

describe('commands without a request', () => {
  it('should answer with the capacity', async () => {
    const answer = {} as Awaited<ReturnType<typeof capacityController.getCapacity>>;
    jest.spyOn(capacityService, 'getCapacity').mockResolvedValue(answer);

    await expect(new GetCapacityCommand().execute()).resolves.toBe(answer);
  });

  it('should answer with the branches', async () => {
    const answer = {} as Awaited<ReturnType<typeof branchController.getBranches>>;
    jest.spyOn(gitService, 'getBranches').mockResolvedValue(answer);

    await expect(new GetBranchesCommand().execute()).resolves.toBe(answer);
  });

  it('should answer with the data sets', async () => {
    const dataSets = [{ name: 'large-shop', title: 'Large shop', description: 'A year of orders', requires: [] }];
    jest.spyOn(dataSetService, 'getDataSets').mockResolvedValue(dataSets);

    await expect(new GetDataSetsCommand().execute()).resolves.toEqual({ data_sets: dataSets });
  });
});
