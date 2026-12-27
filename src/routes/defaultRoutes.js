import express from 'express';
import { ping, telegramWebappAuth } from '../controllers/defaultController.js';

const defaultRouter = express.Router();

defaultRouter.get('/ping', ping);
defaultRouter.post('/auth/telegram-webapp', telegramWebappAuth);

export default defaultRouter;
