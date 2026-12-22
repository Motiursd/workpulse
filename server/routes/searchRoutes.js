import express from 'express';

const router = express.Router();

// GET /api/search?q=workpulse
router.get('/', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({ query: q, results: [] });
    }

    // TODO: DB/pool অনুযায়ী tasks, docs, users-এ parameterized ILIKE / tsvector query যুক্ত করো
    // Example shape:
    // { id, type: 'task' | 'doc' | 'member', title, subtitle, href }
    return res.json({ query: q, results: [] });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ message: 'Failed to run global search' });
  }
});

export default router;
