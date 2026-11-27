// =====================================================================
// polishRoutes.js
// AI para sa STAFF (CSR / Admin) sa Manage Packages:
//   POST /api/v1/ai/polish                  -> ayusin ang description
//   POST /api/v1/ai/polish/extract-from-image -> "Fill from Image"
// Ang login, role, limit at laki ng body ay inaayos sa index.js.
// =====================================================================

import express from 'express';
import { polishPackageDescription, extractPackageFromImage } from '../services/geminiService.js';
import { isTextWithin, isOptionalTextWithin, isText } from '../utils/validators.js';
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
} from '../config/settings.js';
import { sendAiError } from '../utils/aiErrors.js';

const router = express.Router();


// ---------------------------------------------------------------------
// POST /  -> polish description
// ---------------------------------------------------------------------
router.post('/', async function (req, res) {
  const body = req.body || {};

  if (!isTextWithin(body.description, MAX_DESCRIPTION_LENGTH)) {
    return res.status(400).json({ error: 'Description is required (max ' + MAX_DESCRIPTION_LENGTH + ' characters)' });
  }

  if (!isOptionalTextWithin(body.title, MAX_SHORT_TEXT_LENGTH)
    || !isOptionalTextWithin(body.destination, MAX_SHORT_TEXT_LENGTH)
    || !isOptionalTextWithin(body.category, MAX_SHORT_TEXT_LENGTH)) {
    return res.status(400).json({ error: 'Title, destination or category is invalid' });
  }

  // duration_days: number lang, o wala
  let durationDays = body.duration_days;

  if (durationDays !== undefined && durationDays !== null && durationDays !== '') {
    durationDays = Number(durationDays);

    if (!Number.isFinite(durationDays) || durationDays < 0 || durationDays > 365) {
      return res.status(400).json({ error: 'duration_days is invalid' });
    }
  }

  try {
    const result = await polishPackageDescription({
      title: body.title,
      destination: body.destination,
      category: body.category,
      duration_days: durationDays,
      description: body.description.trim(),
    });

    return res.status(200).json(result);
  } catch (err) {
    return sendAiError(res, err, 'polish');
  }
});


// ---------------------------------------------------------------------
// POST /extract-from-image  -> basahin ang flyer / larawan
// Body: { imageBase64, mimeType }
// ---------------------------------------------------------------------
router.post('/extract-from-image', async function (req, res) {
  const body = req.body || {};

  if (!isText(body.imageBase64) || !isText(body.mimeType)) {
    return res.status(400).json({ error: 'imageBase64 and mimeType are required' });
  }

  // Mga larawan lang na pareho sa pinapayagan ng package-images bucket
  if (!ALLOWED_IMAGE_TYPES.includes(body.mimeType)) {
    return res.status(400).json({ error: 'Only JPEG, PNG or WebP images are allowed' });
  }

  // Dapat base64 lang ang laman (walang kakaibang character)
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body.imageBase64)) {
    return res.status(400).json({ error: 'The image data is not valid' });
  }

  // Tantyahin ang totoong laki ng larawan (ang base64 ay ~4/3 ng laki)
  const approximateBytes = Math.floor((body.imageBase64.length * 3) / 4);

  if (approximateBytes > MAX_IMAGE_BYTES) {
    return res.status(413).json({ error: 'The image is too large (max 5 MB)' });
  }

  try {
    const extracted = await extractPackageFromImage(body.imageBase64, body.mimeType);
    return res.status(200).json(extracted);
  } catch (err) {
    return sendAiError(res, err, 'extract-from-image');
  }
});

export default router;
