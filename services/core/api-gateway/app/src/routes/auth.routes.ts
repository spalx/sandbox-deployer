import { Router } from 'express';

import { refuseForeignOrigin, requireDashboardOrigin } from '@/common/middlewares/dashboard-origin';
import {
  codeByAccountRateLimit,
  codeByAddressRateLimit,
  sessionRateLimit,
  signInRateLimit,
} from '@/common/middlewares/rate-limit';
import authController from '@/controllers/auth.controller';

const router: Router = Router();

router.post('/authenticate', refuseForeignOrigin, codeByAddressRateLimit, codeByAccountRateLimit, (req, res) =>
  authController.requestCode(req, res)
);
router.post('/token', refuseForeignOrigin, signInRateLimit, (req, res) => authController.signIn(req, res));
router.post('/refresh', requireDashboardOrigin, sessionRateLimit, (req, res) => authController.refresh(req, res));
router.delete('/token', requireDashboardOrigin, sessionRateLimit, (req, res) => authController.signOut(req, res));

export default router;
