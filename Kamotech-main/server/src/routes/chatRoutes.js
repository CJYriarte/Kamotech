import express from 'express';
import { generateChatReply } from '../services/geminiService.js';
import { getAvailablePackages, forAi } from '../services/packageCatalog.js';

const router = express.Router();

// Public on purpose — customers can talk to SkyBot without logging in.
router.post('/', async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }
    if (message.length > 1000) {
      return res.status(400).json({ error: 'Message is too long (max 1000 characters)' });
    }

    const catalog = await getAvailablePackages();
    const result = await generateChatReply(message, forAi(catalog));

    res.status(200).json(result);
  } catch (err) {
    console.error('Chat route error:', err);
    res.status(500).json({ error: 'Failed to generate reply' });
  }
});

export default router;