import express from 'express';
import makeStatController from '../controllers/statController.js';

export default function makeStatRoutes(database) {
  const router = express.Router();
  const statController = makeStatController(database);

  router.post('/stats', statController.stats);
  router.post('/stats/cumulative', statController.stats_cumulative);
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
