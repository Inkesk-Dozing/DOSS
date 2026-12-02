import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/auth.js';
import { buildApiRouter } from './routes/apiRoutes.js';
import { buildS3Router } from './routes/s3Routes.js';

export function createApp(cfg) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use('/api', buildApiRouter(cfg));
  app.use('/s3', buildS3Router(cfg));
  app.use(errorHandler);

  return app;
}
