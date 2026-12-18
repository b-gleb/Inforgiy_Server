import express from 'express';
import makeRotaController from '../controllers/rotaController.js';
import { authenticate } from '../middleware/auth.js';

export default function makeRotaRoutes(database) {
  const router = express.Router();
  const rotaController = makeRotaController(database);

  router.get('/departments/:departmentId/rota', rotaController.rotaMultipleDays);
  router.get('/departments/:departmentId/rota/:date', rotaController.rota);
  router.get('/departments/:departmentId/users/:userId/rota', rotaController.userDuties);
  router.put(
    '/departments/:departmentId/rota/:date/:timeSlot/:userId',
    authenticate,
    rotaController.assign
  );
  router.delete(
    '/departments/:departmentId/rota/:date/:timeSlot/:userId',
    authenticate,
    rotaController.unassign
  );
  router.post(
    '/departments/:departmentId/rota/bulk/assign',
    authenticate,
    rotaController.bulkAssign
  );
  router.post(
    '/departments/:departmentId/rota/bulk/unassign',
    authenticate,
    rotaController.bulkUnassign
  );

  return router;
}
