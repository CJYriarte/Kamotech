// =====================================================================
// matchRoutes.js
// Find My Trip. POST /api/v1/match   Body: { "prompt": "..." }
// =====================================================================

import express from 'express';
import { generateTripMatches } from '../services/geminiService.js';
import { getAvailablePackages, forAi } from '../services/packageCatalog.js';
import { isTextWithin } from '../utils/validators.js';
import { MAX_AI_TEXT_LENGTH } from '../config/settings.js';
import { sendAiError } from '../utils/aiErrors.js';

const router = express.Router();

router.post('/', async function (req, res) {
  const prompt = req.body ? req.body.prompt : undefined;

  if (!isTextWithin(prompt, MAX_AI_TEXT_LENGTH)) {
    return res.status(400).json({
      error: 'Prompt is required and must be at most ' + MAX_AI_TEXT_LENGTH + ' characters',
    });
  }

  try {
    const catalog = await getAvailablePackages();

    if (catalog.length === 0) {
      return res.status(200).json({ matches: [] });
    }

    const result = await generateTripMatches(prompt.trim(), forAi(catalog));

    // Ang mga package lang na TOTOONG nasa database ang ibabalik
    // (para hindi makapag-imbento ng biyahe ang AI).
    const packageByName = new Map();

    for (const pkg of catalog) {
      packageByName.set(pkg.name.trim().toLowerCase(), pkg);
    }

    const aiMatches = Array.isArray(result.matches) ? result.matches : [];
    const matches = [];

    for (const aiMatch of aiMatches) {
      const key = String(aiMatch && aiMatch.name ? aiMatch.name : '').trim().toLowerCase();
      const pkg = packageByName.get(key);

      if (pkg) {
        matches.push({
          id: pkg.id,
          name: pkg.name,
          reason: aiMatch.reason,
          destination: pkg.destination,
          duration: pkg.duration,
          price: pkg.price,
        });
      }
    }

    return res.status(200).json({ matches: matches });
  } catch (err) {
    return sendAiError(res, err, 'match');
  }
});

export default router;
