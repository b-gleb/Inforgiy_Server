import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import makeDefaultController from '../controllers/defaultController.js';

const specPath = path.join(import.meta.dirname, '../../docs/api.yaml');
const swaggerDocument = YAML.parse(await fs.readFile(specPath, 'utf8'));

export default function makeDefaultRoutes(database) {
  const router = express.Router();
  const defaultController = makeDefaultController(database);

  router.get('/ping', defaultController.ping);
  router.post('/auth/telegram-webapp', defaultController.telegramWebappAuth);

  router.get('/docs/raw', (_req, res) => res.sendFile(specPath));
  // TODO: put specPath and swaggerDocument into the controller
  router.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerDocument, {
      swaggerOptions: { validatorUrl: null }
    })
  );

  return router;
}
