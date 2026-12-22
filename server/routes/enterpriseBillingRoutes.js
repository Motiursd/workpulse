import { Router } from 'express';

const router = Router({ mergeParams: true });

const PLANS = {
  free: { name: 'Free', seatLimit: 5, monthlyPriceUsd: 0 },
  pro: { name: 'Pro', seatLimit: 25, monthlyPriceUsd: 199 },
  enterprise: { name: 'Enterprise', seatLimit: 200, monthlyPriceUsd: 699 },
};

const billingState = {
  plan: 'enterprise',
  seatsUsed: 12,
  billingCycle: 'monthly',
  invoices: [
    { id: 'INV-101', amountUsd: 699, status: 'paid', date: '2026-11-01' },
    { id: 'INV-102', amountUsd: 699, status: 'paid', date: '2026-12-01' },
  ],
};

// 48. Subscription & Billing Management - read subscription & invoices
router.get('/billing', (req, res) => {
  const planMeta = PLANS[billingState.plan] || PLANS.free;
  return res.json({
    ...billingState,
    seatLimit: planMeta.seatLimit,
    monthlyPriceUsd: planMeta.monthlyPriceUsd,
  });
});

// 48. Subscription & Billing Management - change plan / cycle
router.put('/billing/plan', (req, res) => {
  const plan = String(req.body.plan || '').toLowerCase();
  const billingCycle = String(req.body.billingCycle || billingState.billingCycle).toLowerCase();

  if (!PLANS[plan]) {
    return res.status(400).json({ error: 'Plan must be free, pro, or enterprise' });
  }
  if (!['monthly', 'yearly'].includes(billingCycle)) {
    return res.status(400).json({ error: 'billingCycle must be monthly or yearly' });
  }

  billingState.plan = plan;
  billingState.billingCycle = billingCycle;

  const planMeta = PLANS[plan];
  const amountUsd =
    billingCycle === 'yearly' ? planMeta.monthlyPriceUsd * 10 : planMeta.monthlyPriceUsd;

  billingState.invoices.unshift({
    id: `INV-${103 + billingState.invoices.length}`,
    amountUsd,
    status: amountUsd === 0 ? 'free' : 'pending',
    date: new Date().toISOString().slice(0, 10),
  });

  return res.json({
    ...billingState,
    seatLimit: planMeta.seatLimit,
    monthlyPriceUsd: planMeta.monthlyPriceUsd,
  });
});

export default router;
