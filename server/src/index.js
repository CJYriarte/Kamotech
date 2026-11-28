/*
  index.js  --  the front door of the server. Everything is joined here.

  The ORDER of app.use() is important:
  first the guards (helmet, cors, limits), then the routes,
  and at the end the error catchers.
*/

/*
  This line MUST come first. It loads the .env file before any other file
  is loaded (geminiService needs it for the API key).
*/
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import {
  ALLOWED_ORIGINS,
  AI_REQUIRE_LOGIN,
  PACKAGE_EDITORS,
  MAX_JSON_BODY,
  MAX_IMAGE_JSON_BODY,
} from './config/settings.js';

import { verifyJwt, optionalJwt, requireRole } from './middleware/authMiddleware.js';
import { globalLimiter, aiLimiter, staffAiLimiter } from './middleware/rateLimiter.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import polishRoutes from './routes/polishRoutes.js';

const app = express();
const PORT = process.env.PORT || 5000;


/*
  When the server is deployed behind a proxy (Render, Vercel, and so on),
  this makes the rate limiter see the real IP address of the user.
*/
if (process.env.TRUST_PROXY) {
  const proxyCount = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isFinite(proxyCount) ? proxyCount : process.env.TRUST_PROXY);
}


/* ---------- General protections ---------- */

/* Security headers */
app.use(helmet());

/*
  CORS: only the websites listed in CLIENT_URL can call this server.
  A request with no "origin" does not come from a browser (for example
  curl or Postman), so it is allowed.
*/
app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) {
        return callback(null, true);
      }

      if (ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
  })
);

/* Limit for all requests (counted per IP address) */
app.use(globalLimiter);


/*
  ---------- AI for STAFF (Polish and Fill from Image) ----------
  Order: login -> role -> limit -> read the body (10mb only here) -> route.
  The login check comes BEFORE the big body is read, so a person who is
  not allowed cannot send 10mb to the server.
*/
app.use(
  '/api/v1/ai/polish',
  verifyJwt,
  requireRole(PACKAGE_EDITORS),
  staffAiLimiter,
  express.json({ limit: MAX_IMAGE_JSON_BODY }),
  polishRoutes
);


/* ---------- Everything else: the body limit is small ---------- */
app.use(express.json({ limit: MAX_JSON_BODY }));


/*
  ---------- Routes ----------
  SkyBot and Find My Trip need a login (default), or the login is optional
  (guest users, with a stricter limit).
*/
const aiAuth = AI_REQUIRE_LOGIN ? verifyJwt : optionalJwt;

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/staff', staffRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/chat', aiAuth, aiLimiter, chatRoutes);
app.use('/api/v1/match', aiAuth, aiLimiter, matchRoutes);

app.get('/api/v1/health', function (req, res) {
  res.status(200).json({ status: 'ok', service: 'SkySurfers Backend API' });
});


/* ---------- The end: 404 and the error handler (they MUST be last) ---------- */
app.use(notFound);
app.use(errorHandler);


app.listen(PORT, function () {
  console.log('[SkySurfers Server] Running on port ' + PORT);
});