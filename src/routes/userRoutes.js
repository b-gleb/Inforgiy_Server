import express from 'express';
import {
  deleteUser,
  getUser,
  getUsers,
  patchUser,
  postUsers,
  userDetail
} from '../controllers/userController.js';
import { authenticate } from '../middleware/auth.js';

const userRouter = express.Router();

userRouter.get('/users/:userId', authenticate, userDetail);

userRouter.get('/departments/:departmentId/users', authenticate, getUsers);
userRouter.post('/departments/:departmentId/users', authenticate, postUsers);

userRouter.get('/departments/:departmentId/users/:userId', authenticate, getUser);
userRouter.patch('/departments/:departmentId/users/:userId', authenticate, patchUser);
userRouter.delete('/departments/:departmentId/users/:userId', authenticate, deleteUser);

export default userRouter;
