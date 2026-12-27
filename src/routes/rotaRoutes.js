import express from 'express';
import {
  assign,
  bulkAssign,
  bulkUnassign,
  rota,
  rotaMultipleDays,
  unassign,
  userDuties
} from '../controllers/rotaController.js';
import { authenticate } from '../middleware/auth.js';

const rotaRouter = express.Router();

rotaRouter.get('/departments/:departmentId/rota', rotaMultipleDays);
rotaRouter.get('/departments/:departmentId/rota/:date', rota);
rotaRouter.get('/departments/:departmentId/users/:userId/rota', userDuties);
rotaRouter.put('/departments/:departmentId/rota/:date/:timeSlot/:userId', authenticate, assign);
rotaRouter.delete(
  '/departments/:departmentId/rota/:date/:timeSlot/:userId',
  authenticate,
  unassign
);
rotaRouter.post('/departments/:departmentId/rota/bulk/assign', authenticate, bulkAssign);
rotaRouter.post('/departments/:departmentId/rota/bulk/unassign', authenticate, bulkUnassign);

export default rotaRouter;
