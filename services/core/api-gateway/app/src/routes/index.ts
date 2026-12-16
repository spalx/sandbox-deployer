import { Router } from 'express';

import { requireAuth } from '@/common/middlewares/auth';
import sandboxController from '@/controllers/sandbox.controller';
import userController from '@/controllers/user.controller';
import authRoutes from './auth.routes';
import sandboxRoutes from './sandbox.routes';
import userRoutes from './user.routes';

const router: Router = Router();

router.use('/auth', authRoutes);

// Everything after this needs a signed-in user, a route added later included.
router.use(requireAuth);
router.get('/me', (req, res) => userController.getMe(req, res));
router.get('/capacity', (req, res) => sandboxController.getCapacity(req, res));
router.get('/branches', (req, res) => sandboxController.getBranches(req, res));
router.get('/data-sets', (req, res) => sandboxController.getDataSets(req, res));
router.use('/sandboxes', sandboxRoutes);
router.use('/users', userRoutes);

export default router;
