import express from 'express';
import makeStatController from '../controllers/statController.js';

export default function makeStatRoutes(database) {
  const router = express.Router();
  const statController = makeStatController(database);

  router.post(
    '/departments/:departmentId/statistics/time-series',
    statController.timeSeries
  );
  router.post(
    '/departments/:departmentId/statistics/cumulative',
    statController.cumulative
  );
  router.post(
    '/departments/:departmentId/statistics/empty-duties',
    statController.emptyDuties
  );
  router.post(
    '/departments/:departmentId/statistics/taken-duties',
    statController.takenDuties
  );
  router.post(
    '/departments/:departmentId/statistics/unique-users',
    statController.uniqueUsers
  );

  return router;
}
