import express from 'express';
import makeUserController from '../controllers/userController.js';
import { authenticate } from '../middleware/auth.js';

export default function makeUserRoutes(database) {
  const router = express.Router();
  const userController = makeUserController(database);

  router.get('/users/:userId', authenticate, userController.userDetail);

  router.get('/departments/:departmentId/users', authenticate, userController.getUsers);
  router.post('/departments/:departmentId/users', authenticate, userController.postUsers);

  router.get('/departments/:departmentId/users/:userId', authenticate, userController.getUser);
  router.patch('/departments/:departmentId/users/:userId', authenticate, userController.patchUser);
  router.delete(
    '/departments/:departmentId/users/:userId',
    authenticate,
    userController.deleteUser
  );

  return router;
}
