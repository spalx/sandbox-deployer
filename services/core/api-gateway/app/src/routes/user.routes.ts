import { Router } from 'express';

import { requireAdmin } from '@/common/middlewares/auth';
import userController from '@/controllers/user.controller';

const router: Router = Router();

router.use(requireAdmin);
router.get('/', (req, res) => userController.list(req, res));
router.post('/', (req, res) => userController.create(req, res));
router.delete('/:id', (req, res) => userController.remove(req, res));

export default router;
