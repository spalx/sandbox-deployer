import { Request, Response } from 'express';
import { HttpStatus } from '@spalx/rest-pkg';

import { currentUser } from '@/common/current-user';
import { CreateUserSchema, UserIdSchema } from '@/dto/user.dto';
import userService from '@/services/user/user.service';

class UserController {
  getMe(req: Request, res: Response): void {
    res.json(currentUser(req));
  }

  async list(_req: Request, res: Response): Promise<void> {
    res.json({ results: await userService.list() });
  }

  async create(req: Request, res: Response): Promise<void> {
    const data = CreateUserSchema.parse(req.body);
    res.status(HttpStatus.CREATED).json(await userService.create(data, currentUser(req)));
  }

  async remove(req: Request, res: Response): Promise<void> {
    const { id } = UserIdSchema.parse(req.params);
    await userService.remove(id, currentUser(req));
    res.status(HttpStatus.NO_CONTENT).end();
  }
}

export default new UserController();
