import { Router } from 'express';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.ts';
import { makeId, store } from '../services/store.ts';

const router = Router();

router.get('/tiers', (_req, res) => {
  res.json({ tiers: store.tiers, rules: store.rules, promotions: store.promotions });
});

router.get('/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = store.users.find((u) => u.id === req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const member = store.ensureMemberForUser(user);
  if (user.role === 'guest') user.role = 'member';

  // Auto-release any pending points past their 24-hour redeemable window
  const nowMs = Date.now();
  for (const tx of store.pointsTransactions) {
    if (
      tx.memberId === member.id &&
      tx.type === 'earn_pending' &&
      tx.status === 'pending' &&
      tx.redeemableAt &&
      Date.parse(tx.redeemableAt) <= nowMs
    ) {
      tx.status = 'available';
      tx.type = 'earn_posted';
      member.pendingPoints = Math.max(0, member.pendingPoints - tx.points);
      member.pointsBalance += tx.points;
      member.lifetimePoints += tx.points;
      tx.balanceAfter = member.pointsBalance;
    }
  }

  // Check 24-month inactivity expiry rule
  const lastMs = Date.parse(member.lastActivityAt);
  const monthsInactive = (nowMs - lastMs) / (30 * 86_400_000);
  const expirationWarning =
    monthsInactive >= store.rules.inactivityExpiryMonths - 2
      ? `Points expire after ${store.rules.inactivityExpiryMonths} months of inactivity.`
      : null;

  const currentTier = store.getTier(member.tier);
  const nextTier =
    member.tier === 'silver' ? store.getTier('gold') : member.tier === 'gold' ? store.getTier('platinum') : null;

  res.json({
    member,
    currentTier,
    nextTier,
    nightsToNextTier: nextTier ? Math.max(0, nextTier.minQualifyingNights - member.qualifyingNightsYtd) : 0,
    transactions: store.pointsTransactions.filter((t) => t.memberId === member.id),
    redemptions: store.redemptions.filter((r) => r.memberId === member.id),
    rewards: store.rewards,
    promotions: store.promotions.filter((p) => p.active),
    rules: store.rules,
    expirationWarning,
  });
});

router.post('/redeem', requireAuth, async (req: AuthedRequest, res) => {
  const rewardId = String(req.body?.rewardId || '');
  const result = await store.withAtomicLock(() => {
    const user = store.users.find((u) => u.id === req.user!.userId);
    const reward = store.rewards.find((r) => r.id === rewardId);
    if (!user || !reward) return { status: 404, error: 'Reward item not found.' };

    const member = store.ensureMemberForUser(user);
    const tierOrder = { silver: 1, gold: 2, platinum: 3 };
    if (tierOrder[member.tier] < tierOrder[reward.minTier]) {
      return { status: 403, error: `Requires ${reward.minTier.toUpperCase()} tier or higher.` };
    }
    if (reward.stock <= 0) return { status: 409, error: 'Reward currently out of stock.' };
    if (member.pointsBalance < reward.pointsCost) {
      return { status: 400, error: `Insufficient redeemable points. Needed: ${reward.pointsCost.toLocaleString()} pts.` };
    }

    reward.stock -= 1;
    member.pointsBalance -= reward.pointsCost;
    member.lastActivityAt = new Date().toISOString();

    const voucherCode = `IR-RW-${Math.floor(100000 + Math.random() * 899999)}`;
    const redemption = {
      id: makeId('rdm'),
      memberId: member.id,
      userId: user.id,
      rewardItemId: reward.id,
      rewardName: reward.name,
      pointsCost: reward.pointsCost,
      voucherCode,
      status: 'issued' as const,
      createdAt: new Date().toISOString(),
    };
    store.redemptions.unshift(redemption);

    store.pointsTransactions.unshift({
      id: makeId('ptx'),
      memberId: member.id,
      userId: user.id,
      type: 'redeem',
      points: -reward.pointsCost,
      balanceAfter: member.pointsBalance,
      status: 'available',
      description: `Redeemed · ${reward.name} (${voucherCode})`,
      createdAt: redemption.createdAt,
    });

    store.recordAudit(req.user!, 'REWARD_REDEEMED', 'Redemption', redemption.id, `${reward.name} (${reward.pointsCost} pts).`);
    return { status: 201, redemption, member };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

router.post(
  '/adjustments',
  requireAuth,
  requireRole('loyalty_admin', 'property_admin'),
  (req: AuthedRequest, res) => {
    const { membershipNumber, points, reason } = req.body || {};
    const member = store.members.find((m) => m.membershipNumber === String(membershipNumber || '').trim());
    const delta = Math.round(Number(points));
    if (!member || !Number.isFinite(delta) || delta === 0 || !reason) {
      res.status(400).json({ error: 'Valid membership number, non-zero points, and reason are required.' });
      return;
    }

    const memberUser = store.users.find((u) => u.id === member.userId);
    // UC-17 rule: Manual adjustments above configured threshold require second administrator approval!
    if (Math.abs(delta) > store.rules.dualApprovalThreshold) {
      const request = {
        id: makeId('adj'),
        memberId: member.id,
        memberName: memberUser?.name || member.membershipNumber,
        membershipNumber: member.membershipNumber,
        points: delta,
        reason: String(reason).slice(0, 240),
        requestedByUserId: req.user!.userId,
        requestedByName: req.user!.name,
        status: 'pending_second_approval' as const,
        createdAt: new Date().toISOString(),
      };
      store.manualAdjustments.unshift(request);
      store.recordAudit(
        req.user!,
        'ADJUSTMENT_REQUESTED',
        'ManualAdjustment',
        request.id,
        `Requested ${delta > 0 ? '+' : ''}${delta} pts for ${member.membershipNumber} (threshold ${store.rules.dualApprovalThreshold}).`
      );
      res.status(202).json({
        requiresDualApproval: true,
        adjustment: request,
        message: `Adjustment exceeds ${store.rules.dualApprovalThreshold} pts threshold. Queued for second administrator approval.`,
      });
      return;
    }

    member.pointsBalance = Math.max(0, member.pointsBalance + delta);
    if (delta > 0) member.lifetimePoints += delta;
    store.pointsTransactions.unshift({
      id: makeId('ptx'),
      memberId: member.id,
      userId: member.userId,
      type: 'adjustment',
      points: delta,
      balanceAfter: member.pointsBalance,
      status: 'available',
      description: `Admin adjustment · ${String(reason).slice(0, 140)}`,
      createdAt: new Date().toISOString(),
    });
    store.recordAudit(req.user!, 'POINTS_ADJUSTED', 'Member', member.id, `Adjusted ${delta} pts for ${member.membershipNumber}.`);
    res.json({ requiresDualApproval: false, member, message: 'Points adjustment applied immediately.' });
  }
);

router.post(
  '/adjustments/:id/approve',
  requireAuth,
  requireRole('loyalty_admin', 'property_admin'),
  (req: AuthedRequest, res) => {
    const adj = store.manualAdjustments.find((a) => a.id === req.params.id);
    if (!adj) {
      res.status(404).json({ error: 'Adjustment request not found.' });
      return;
    }
    if (adj.status !== 'pending_second_approval') {
      res.status(400).json({ error: 'Adjustment is already processed.' });
      return;
    }
    if (adj.requestedByUserId === req.user!.userId) {
      res.status(403).json({
        error: 'Dual-control rule: a different administrator must approve this adjustment.',
      });
      return;
    }
    const member = store.members.find((m) => m.id === adj.memberId);
    if (!member) {
      res.status(404).json({ error: 'Member record not found.' });
      return;
    }

    adj.status = 'approved';
    adj.approvedByUserId = req.user!.userId;
    adj.approvedByName = req.user!.name;
    member.pointsBalance = Math.max(0, member.pointsBalance + adj.points);
    if (adj.points > 0) member.lifetimePoints += adj.points;

    store.pointsTransactions.unshift({
      id: makeId('ptx'),
      memberId: member.id,
      userId: member.userId,
      type: 'adjustment',
      points: adj.points,
      balanceAfter: member.pointsBalance,
      status: 'available',
      description: `Dual-approved adjustment · ${adj.reason}`,
      createdAt: new Date().toISOString(),
    });
    store.recordAudit(req.user!, 'ADJUSTMENT_APPROVED', 'ManualAdjustment', adj.id, `Approved ${adj.points} pts for ${adj.membershipNumber}.`);
    res.json({ adjustment: adj, member, message: 'Dual approval complete. Points posted.' });
  }
);

export default router;
