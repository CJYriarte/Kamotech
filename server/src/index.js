// =====================================================================
// index.js  --  ang PINTO ng server. Dito pinagsasama ang lahat.
//
// Ang ORDER ng app.use() ay mahalaga: nauuna ang mga guwardiya
// (helmet, cors, limit), saka ang mga route, at sa dulo ang
// salo ng error.
// =====================================================================

// DAPAT NAUUNA ito: nilo-load ang .env bago ang ibang file
// (kailangan ito ng geminiService para sa API key).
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
import chatRoutes from './routes/chatRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import polishRoutes from './routes/polishRoutes.js';

const app = express();
const PORT = process.env.PORT || 5000;


// ---------- Kapag naka-deploy sa likod ng proxy (Render, Vercel...) ----------
// Para tama ang IP address na nakikita ng rate limiter.
if (process.env.TRUST_PROXY) {
  const proxyCount = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isFinite(proxyCount) ? proxyCount : process.env.TRUST_PROXY);
}


// ---------- Mga pangkalahatang proteksyon ----------

// Security headers
app.use(helmet());

// CORS: ang mga website lang sa CLIENT_URL ang pwedeng tumawag.
// Walang "origin" = hindi galing sa browser (halimbawa curl/Postman), pinapayagan.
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

// Limit sa lahat ng request (bawat IP)
app.use(globalLimiter);


// ---------- AI para sa STAFF (Polish at Fill from Image) ----------
// Order: login -> role -> limit -> basahin ang body (10mb dito lang) -> route.
// Ang login ay UNA bago basahin ang malaking body, kaya hindi makakapagpadala
// ng 10mb ang walang karapatan.
app.use(
  '/api/v1/ai/polish',
  verifyJwt,
  requireRole(PACKAGE_EDITORS),
  staffAiLimiter,
  express.json({ limit: MAX_IMAGE_JSON_BODY }),
  polishRoutes
);


// ---------- Lahat ng iba: maliit lang ang body limit ----------
app.use(express.json({ limit: MAX_JSON_BODY }));


// ---------- Mga route ----------
// SkyBot at Find My Trip: kailangan ng login (default) o optional (guest, mas mahigpit na limit)
const aiAuth = AI_REQUIRE_LOGIN ? verifyJwt : optionalJwt;

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/staff', staffRoutes);
app.use('/api/v1/chat', aiAuth, aiLimiter, chatRoutes);
app.use('/api/v1/match', aiAuth, aiLimiter, matchRoutes);

app.get('/api/v1/health', function (req, res) {
  res.status(200).json({ status: 'ok', service: 'SkySurfers Backend API' });
});


// ---------- Dulo: 404 at error handler (DAPAT huli) ----------
app.use(notFound);
app.use(errorHandler);


app.listen(PORT, function () {
  console.log('[SkySurfers Server] Running on port ' + PORT);
});
