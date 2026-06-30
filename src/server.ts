import express, { Request, Response } from 'express';
import { Server } from 'http';
import { AppConfig } from './config/appConfig';
import logger from './config/Logger';
import { MetricsService } from './services/MetricsService';

function createServer(): express.Express {
  const app = express();

  MetricsService.initialize();

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'comfort-index-service',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/metrics', async (_req: Request, res: Response) => {
    res.set('Content-Type', MetricsService.contentType());
    res.send(await MetricsService.metrics());
  });

  return app;
}

function startServer(): Server {
  const port = AppConfig.getConfig().server.port;
  const app = createServer();

  return app.listen(port, () => {
    logger.info({ port }, 'Comfort index health server started');
  });
}

export { createServer, startServer };
