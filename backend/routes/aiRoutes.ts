import { Router } from 'express';
import { optionalAuth, type AuthedRequest } from '../middleware/auth.ts';
import { runGeminiRecommendations, runRuleBasedMatcher } from '../services/aiRecommender.ts';
import { defaultPreferences, store } from '../services/store.ts';

const router = Router();

router.post('/recommendations', optionalAuth, async (req: AuthedRequest, res) => {
  const mode = req.body?.mode === 'gemini' ? 'gemini' : 'rule_based';
  const budgetMax = req.body?.budgetMax ? Number(req.body.budgetMax) : undefined;
  const tripNote = typeof req.body?.tripNote === 'string' ? req.body.tripNote.slice(0, 240) : undefined;

  const user = req.user ? store.users.find((u) => u.id === req.user!.userId) : undefined;
  const prefs = {
    ...defaultPreferences(),
    ...(user?.preferences || {}),
    ...(req.body?.preferences || {}),
  };

  const pastCities = user
    ? Array.from(new Set(store.reservations.filter((r) => r.userId === user.id).map((r) => r.propertyCity)))
    : [];

  if (mode === 'gemini') {
    try {
      const result = await runGeminiRecommendations(store.properties, prefs, pastCities, budgetMax, tripNote);
      res.json(result);
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI service unavailable';
      res.status(503).json({
        error: message,
        fallbackAvailable: true,
      });
      return;
    }
  }

  const ruleResult = runRuleBasedMatcher(store.properties, prefs, pastCities, budgetMax);
  res.json(ruleResult);
});

export default router;
