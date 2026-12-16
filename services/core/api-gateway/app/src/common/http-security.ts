import cors from 'cors';
import express from 'express';

import appConfig from '@/config/app.config';

// Only the dashboard may call the API from a browser. Answers hold tokens and private data, so nothing may store them.
export function applyHttpSecurity(app: express.Application): void {
  app.disable('x-powered-by');
  // The reverse proxy is the only hop in front, and it names the visitor.
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  app.use(cors({ origin: [appConfig.dashboard.origin], credentials: true }));
}
