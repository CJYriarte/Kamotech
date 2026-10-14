// Must stay the FIRST import: loads .env before geminiService.js is imported
// (ES module imports all run before any other code, so dotenv.config()
// called later would be too late for the Gemini API key).
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { verifyJwt, requireRole } from './middleware/authMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import chatRoutes from './routes/ChatRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import polishRoutes from './routes/polishRoutes.js';


const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());
app.use(cors());

// AI Polish + Fill-from-Image are STAFF ONLY (senior CSR / admin — same people
// who can edit packages). Auth runs BEFORE the body is parsed, and this is the
// only place the larger 10mb limit (needed for image uploads) is allowed.
app.use(
  '/api/v1/ai/polish',
  verifyJwt,
  requireRole(['senior_csr', 'admin']),
  express.json({ limit: '10mb' }),
  polishRoutes
);

// Everywhere else keeps the small default body limit.
app.use(express.json());

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/staff', staffRoutes);
app.use('/api/v1/chat', chatRoutes);
app.use('/api/v1/match', matchRoutes);

app.get('/api/v1/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'SkySurfers Backend API' });
});

app.listen(PORT, () => {
  console.log(`[SkySurfers Server] Running on port ${PORT}`);
});