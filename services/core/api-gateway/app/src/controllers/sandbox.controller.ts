import { Request, Response } from 'express';
import { HttpStatus } from '@spalx/rest-pkg';

import { currentUser } from '@/common/current-user';
import {
  CreateSandboxSchema,
  DeploymentLogQuerySchema,
  DeploySandboxSchema,
  SandboxIdSchema,
  UpdateSandboxSchema,
} from '@/dto/sandbox.dto';
import sandboxService from '@/services/sandbox/sandbox.service';

class SandboxController {
  async getCapacity(_req: Request, res: Response): Promise<void> {
    res.json(await sandboxService.getCapacity());
  }

  async getBranches(_req: Request, res: Response): Promise<void> {
    res.json(await sandboxService.getBranches());
  }

  async getDataSets(_req: Request, res: Response): Promise<void> {
    res.json(await sandboxService.getDataSets());
  }

  async list(req: Request, res: Response): Promise<void> {
    res.json({ results: await sandboxService.list(currentUser(req)) });
  }

  async get(req: Request, res: Response): Promise<void> {
    const { id } = SandboxIdSchema.parse(req.params);
    res.json(await sandboxService.get(id, currentUser(req)));
  }

  async create(req: Request, res: Response): Promise<void> {
    const data = CreateSandboxSchema.parse(req.body ?? {});
    res.status(HttpStatus.CREATED).json(await sandboxService.create(data, currentUser(req)));
  }

  async update(req: Request, res: Response): Promise<void> {
    const { id } = SandboxIdSchema.parse(req.params);
    const { is_public } = UpdateSandboxSchema.parse(req.body);
    res.json(await sandboxService.changeVisibility(id, currentUser(req), is_public));
  }

  async deploy(req: Request, res: Response): Promise<void> {
    const { id } = SandboxIdSchema.parse(req.params);
    const data = DeploySandboxSchema.parse(req.body ?? {});
    res.status(HttpStatus.ACCEPTED).json(await sandboxService.deploy(id, currentUser(req), data));
  }

  async destroy(req: Request, res: Response): Promise<void> {
    const { id } = SandboxIdSchema.parse(req.params);
    res.status(HttpStatus.ACCEPTED).json(await sandboxService.destroy(id, currentUser(req)));
  }

  async getLog(req: Request, res: Response): Promise<void> {
    const { id } = SandboxIdSchema.parse(req.params);
    const { after } = DeploymentLogQuerySchema.parse(req.query);
    res.json(await sandboxService.getLog(id, currentUser(req), after));
  }

  async createTicket(req: Request, res: Response): Promise<void> {
    const { id } = SandboxIdSchema.parse(req.params);
    res.status(HttpStatus.CREATED).json({ url: await sandboxService.open(id, currentUser(req)) });
  }
}

export default new SandboxController();
