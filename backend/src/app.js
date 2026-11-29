import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/auth.js';
import { buildApiRouter } from './routes/apiRoutes.js';

export function createApp(cfg) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use('/api', buildApiRouter(cfg));
  app.use(errorHandler);

  return app;
}
