import { Router } from 'express';
import { getDbStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/', (req, res) => {
  sendSuccess(
    res,
    {
      status: 'ok',
      service: 'skyppy-track-api',
      environment: env.nodeEnv,
      database: getDbStatus(),
      socketInitialized: Boolean(req.app.get('io')),
      timestamp: new Date().toISOString()
    },
    'Skyppy Track API is running'
  );
});

export default router;
