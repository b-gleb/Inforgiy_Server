import express from 'express';
import { getDepartmentById, getDepartments } from '../controllers/departmentController.js';

const departmentRouter = express.Router();

departmentRouter.get('/departments', getDepartments);
departmentRouter.get('/departments/:departmentId', getDepartmentById);

export default departmentRouter;
