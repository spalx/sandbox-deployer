import { Router } from 'express';

import sandboxAccessController from '@/controllers/sandbox-access.controller';

const router: Router = Router();

router.get('/check', (req, res) => sandboxAccessController.check(req, res));
router.get('/enter', (req, res) => sandboxAccessController.enter(req, res));

export default router;
