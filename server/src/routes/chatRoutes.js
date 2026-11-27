// =====================================================================
// chatRoutes.js
// SkyBot chat. POST /api/v1/chat   Body: { "message": "..." }
// Ang login at limit ay inaayos sa index.js bago makarating dito.
// =====================================================================

import express from 'express';
import { generateChatReply } from '../services/geminiService.js';
import { getAvailablePackages, forAi } from '../services/packageCatalog.js';
import { isTextWithin } from '../utils/validators.js';
import { MAX_AI_TEXT_LENGTH } from '../config/settings.js';
import { sendAiError } from '../utils/aiErrors.js';

const router = express.Router();

router.post('/', async function (req, res) {
  const message = req.body ? req.body.message : undefined;

  // Dapat text, may laman, at hindi lalampas sa limit
  if (!isTextWithin(message, MAX_AI_TEXT_LENGTH)) {
    return res.status(400).json({
      error: 'Message is required and must be at most ' + MAX_AI_TEXT_LENGTH + ' characters',
    });
  }

  try {
    const catalog = await getAvailablePackages();
    const result = await generateChatReply(message.trim(), forAi(catalog));
    return res.status(200).json(result);
  } catch (err) {
    return sendAiError(res, err, 'chat');
  }
});

export default router;
