import express from 'express';
import { polishPackageDescription, extractPackageFromImage } from '../services/geminiService.js';

const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const { title, destination, category, duration_days, description } = req.body;

    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Description is required' });
    }

    const result = await polishPackageDescription({ title, destination, category, duration_days, description });
    res.status(200).json(result);

  } catch (err) {
    console.error('Polish route error:', err);
    res.status(500).json({ error: 'Failed to polish description' });
  }
});

// 🆕 NEW — powers the "Fill from Image" button on AdminPackagesPage.
// Admin uploads a flyer/photo, Gemini reads whatever it can confidently
// read/see, and returns partial (or full) package fields to auto-fill
// the form with. See extractPackageFromImage() in geminiService.js for
// how it decides what's safe to fill vs. leave null.
router.post('/extract-from-image', async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body;

    if (!imageBase64 || !mimeType) {
      return res.status(400).json({ error: 'imageBase64 and mimeType are required' });
    }

    const extracted = await extractPackageFromImage(imageBase64, mimeType);
    res.status(200).json(extracted);

  } catch (err) {
    console.error('Image extract route error:', err);
    res.status(500).json({ error: 'Failed to extract details from image' });
  }
});

export default router;