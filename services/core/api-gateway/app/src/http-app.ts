import express from 'express';

import { API_PATH, MAX_BODY_SIZE, SANDBOX_ACCESS_PATH } from '@/common/constants/route.constants';
import { applyHttpSecurity } from '@/common/http-security';
import { handleError, handleNotFound } from '@/common/middlewares/error-handler';
import routes from '@/routes';
import sandboxAccessRoutes from '@/routes/sandbox-access.routes';

export function createHttpApp(): express.Application {
  const httpApp = express();

  applyHttpSecurity(httpApp);
  httpApp.use(express.json({ limit: MAX_BODY_SIZE }));
  httpApp.use(SANDBOX_ACCESS_PATH, sandboxAccessRoutes);
  httpApp.use(API_PATH, routes);
  httpApp.use(handleNotFound);
  httpApp.use(handleError);

  return httpApp;
}
