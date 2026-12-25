import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

dotenv.config();

// ROUTES
import makeDefaultRoutes from './routes/defaultRoutes.js';
import makeDepartmentRoutes from './routes/departmentRoutes.js';
import makeRotaRoutes from './routes/rotaRoutes.js';
import makeStatRoutes from './routes/statRoutes.js';
import makeUserRoutes from './routes/userRoutes.js';

export default function makeApp(database) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const limiterConfig = {
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: req => {
      const ip = req.get('fly-client-ip') || req.socket.remoteAddress;
      console.log(ip, req.get('fly-client-ip'));
      return ipKeyGenerator(ip);
    }
  };

  const perMinuteLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 100,
    ...limiterConfig
  });

  const perHourLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 1000,
    ...limiterConfig
  });

  app.use('/api', perMinuteLimiter, perHourLimiter);
  app.use('/api', makeDefaultRoutes(database));
  app.use('/api', makeDepartmentRoutes(database));
  app.use('/api', makeRotaRoutes(database));
  app.use('/api', makeUserRoutes(database));
  app.use('/api', makeStatRoutes(database));

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
