import express from 'express';
import { generateTripMatches } from '../services/geminiService.js';
import { getAvailablePackages, forAi } from '../services/packageCatalog.js';

const router = express.Router();

// Public on purpose — anyone can use Find My Trip without logging in.
router.post('/', async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt || !prompt.trim()) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    if (prompt.length > 1000) {
      return res.status(400).json({ error: 'Prompt is too long (max 1000 characters)' });
    }

    const catalog = await getAvailablePackages();
    if (catalog.length === 0) {
      return res.status(200).json({ matches: [] });
    }

    const result = await generateTripMatches(prompt, forAi(catalog));

    // Only keep matches that map to a REAL package (guards against the AI
    // ever naming a trip that doesn't exist), and attach the real details.
    const byName = new Map(catalog.map((p) => [p.name.trim().toLowerCase(), p]));
    const matches = (result.matches || [])
      .map((m) => {
        const pkg = byName.get(String(m.name || '').trim().toLowerCase());
        if (!pkg) return null;
        return {
          id: pkg.id,
          name: pkg.name,
          reason: m.reason,
          destination: pkg.destination,
          duration: pkg.duration,
          price: pkg.price,
        };
      })
      .filter(Boolean);

    res.status(200).json({ matches });
  } catch (err) {
    console.error('Match route error:', err);
    res.status(500).json({ error: 'Failed to generate matches' });
  }
});

export default router;