import express from 'express';
import {
  cumulative,
  emptyDuties,
  takenDuties,
  timeSeries,
  uniqueUsers
} from '../controllers/statController.js';

const statRouter = express.Router();

statRouter.post('/departments/:departmentId/statistics/time-series', timeSeries);
statRouter.post('/departments/:departmentId/statistics/cumulative', cumulative);
statRouter.post('/departments/:departmentId/statistics/empty-duties', emptyDuties);
statRouter.post('/departments/:departmentId/statistics/taken-duties', takenDuties);
statRouter.post('/departments/:departmentId/statistics/unique-users', uniqueUsers);

export default statRouter;
