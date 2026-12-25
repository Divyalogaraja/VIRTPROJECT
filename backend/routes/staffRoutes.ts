import { Router } from 'express';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.ts';
import { isoDate, makeId, store } from '../services/store.ts';

const router = Router();

const STAFF_ROLES = ['staff', 'property_admin', 'revenue_manager', 'loyalty_admin'] as const;

router.get('/overview', requireAuth, requireRole(...STAFF_ROLES), (req: AuthedRequest, res) => {
  const today = isoDate(0);
  const query = String(req.query.q || '').trim().toLowerCase();

  const enrich = (r: (typeof store.reservations)[number]) => {
    const u = store.users.find((x) => x.id === r.userId);
    const m = store.getMemberByUserId(r.userId);
    return {
      ...r,
      memberTier: m?.tier || null,
      membershipNumber: m?.membershipNumber || null,
      preferences: u?.preferences || null,
    };
  };

  const arrivals = store.reservations
    .filter((r) => r.checkIn === today && r.status !== 'cancelled')
    .map(enrich);

  const departures = store.reservations
    .filter((r) => r.checkOut === today && r.status !== 'cancelled')
    .map(enrich);

  const lookup = store.reservations
    .filter((r) => {
      if (!query) return true;
      return `${r.confirmationNumber} ${r.guestName} ${r.guestEmail} ${r.propertyName}`.toLowerCase().includes(query);
    })
    .slice(0, 25)
    .map(enrich);

  const guestUsers = store.users
    .filter((u) => {
      if (!query) return true;
      return `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(query);
    })
    .map((u) => {
      const m = store.getMemberByUserId(u.id);
      const history = store.reservations
        .filter((r) => r.userId === u.id)
        .map((r) => ({
          id: r.id,
          confirmationNumber: r.confirmationNumber,
          propertyName: r.propertyName,
          roomTypeName: r.roomTypeName,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          status: r.status,
          totalAmount: r.totalAmount,
        }));
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        memberTier: m?.tier || null,
        membershipNumber: m?.membershipNumber || null,
        pointsBalance: m?.pointsBalance || 0,
        preferences: u.preferences,
        bookingHistory: history,
      };
    });

  const totalGuests = store.users.filter((u) => u.role === 'guest' || u.role === 'member').length;

  res.json({
    today,
    totalGuests,
    arrivals,
    departures,
    reservations: lookup,
    guests: guestUsers,
    complaints: store.complaints,
    inHouseCount: store.reservations.filter((r) => r.status === 'checked_in').length,
  });
});

router.post('/reservations/:id/checkin', requireAuth, requireRole(...STAFF_ROLES), (req: AuthedRequest, res) => {
  const r = store.reservations.find((x) => x.id === req.params.id);
  if (!r) {
    res.status(404).json({ error: 'Reservation not found.' });
    return;
  }
  if (r.status !== 'confirmed') {
    res.status(400).json({ error: `Cannot check in a ${r.status.replace('_', ' ')} reservation.` });
    return;
  }
  r.status = 'checked_in';
  r.checkedInAt = new Date().toISOString();
  if (typeof req.body?.roomNumber === 'string' && req.body.roomNumber.trim()) {
    r.assignedRoomNumber = req.body.roomNumber.trim();
  }
  store.recordAudit(req.user!, 'GUEST_CHECKED_IN', 'Reservation', r.id, `${r.guestName} checked into room ${r.assignedRoomNumber}.`);
  res.json({ reservation: r, message: `${r.guestName} checked in successfully.` });
});

router.post('/reservations/:id/checkout', requireAuth, requireRole(...STAFF_ROLES), (req: AuthedRequest, res) => {
  const r = store.reservations.find((x) => x.id === req.params.id);
  if (!r) {
    res.status(404).json({ error: 'Reservation not found.' });
    return;
  }
  if (r.status !== 'checked_in' && r.status !== 'confirmed') {
    res.status(400).json({ error: `Cannot check out a ${r.status.replace('_', ' ')} reservation.` });
    return;
  }

  r.status = 'checked_out';
  r.checkedOutAt = new Date().toISOString();

  // UC-17 rule: Points are posted ONLY after checkout & become redeemable after 24 hours; redemption stays do NOT earn points.
  let postedMessage = 'Checked out. No points earned on non-member or award stay.';
  const member = store.getMemberByUserId(r.userId);
  let upgradedTo: string | null = null;

  if (member && !r.isRedemptionBooking) {
    const prevTier = member.tier;
    member.qualifyingNightsYtd += r.nights;
    member.lastActivityAt = r.checkedOutAt;
    const newTier = store.evaluateTierUpgrade(member);
    if (newTier !== prevTier) upgradedTo = newTier;

    if (!r.pointsPosted) {
      const earned =
        r.pendingPointsEarned ||
        Math.round((r.roomSubtotal / 100) * store.rules.basePointsPer100Inr * store.getTier(member.tier).pointsMultiplier);
      r.pendingPointsEarned = earned;
      r.pointsPosted = true;

      const redeemableAt = new Date(Date.now() + store.rules.redeemableHoldHours * 3_600_000).toISOString();
      const existingPending = store.pointsTransactions.find(
        (tx) => tx.reservationId === r.id && tx.type === 'earn_pending' && tx.status === 'pending'
      );
      if (existingPending) {
        existingPending.redeemableAt = redeemableAt;
        existingPending.description = `Post-checkout points · ${r.confirmationNumber} (redeemable after 24h)`;
      } else {
        member.pendingPoints += earned;
        store.pointsTransactions.unshift({
          id: makeId('ptx'),
          memberId: member.id,
          userId: r.userId,
          reservationId: r.id,
          type: 'earn_pending',
          points: earned,
          balanceAfter: member.pointsBalance,
          status: 'pending',
          redeemableAt,
          description: `Post-checkout points · ${r.confirmationNumber} (redeemable after 24h)`,
          createdAt: r.checkedOutAt,
        });
      }
      postedMessage = `Checked out. ${earned.toLocaleString()} pts queued (redeemable in 24h).${upgradedTo ? ` Automatic upgrade to ${upgradedTo.toUpperCase()}!` : ''}`;
    }
  }

  store.recordAudit(req.user!, 'GUEST_CHECKED_OUT', 'Reservation', r.id, postedMessage);
  res.json({ reservation: r, upgradedTo, message: postedMessage });
});

router.post('/complaints', requireAuth, (req: AuthedRequest, res) => {
  const { reservationId, category, severity, description } = req.body || {};
  const r = store.reservations.find((x) => x.id === reservationId);
  if (!r || !category || !description) {
    res.status(400).json({ error: 'Reservation, category, and description are required.' });
    return;
  }
  const complaint = {
    id: makeId('cmp'),
    reservationId: r.id,
    confirmationNumber: r.confirmationNumber,
    propertyId: r.propertyId,
    propertyName: r.propertyName,
    guestName: r.guestName,
    guestUserId: r.userId,
    category: String(category).slice(0, 60),
    severity: (['low', 'medium', 'high'].includes(severity) ? severity : 'medium') as 'low' | 'medium' | 'high',
    description: String(description).slice(0, 500),
    status: 'open' as const,
    compensationPoints: 0,
    compensationVoucher: '',
    resolutionNotes: '',
    assignedTo: req.user!.name,
    createdAt: new Date().toISOString(),
  };
  store.complaints.unshift(complaint);
  store.recordAudit(req.user!, 'COMPLAINT_LOGGED', 'Complaint', complaint.id, `${complaint.category} for ${r.confirmationNumber}.`);
  res.status(201).json({ complaint });
});

router.patch('/complaints/:id/resolve', requireAuth, requireRole(...STAFF_ROLES), (req: AuthedRequest, res) => {
  const cmp = store.complaints.find((c) => c.id === req.params.id);
  if (!cmp) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }
  const { status, resolutionNotes, compensationPoints, issueVoucher } = req.body || {};
  cmp.status = ['open', 'in_progress', 'resolved'].includes(status) ? status : 'resolved';
  if (typeof resolutionNotes === 'string') cmp.resolutionNotes = resolutionNotes.slice(0, 400);

  const pts = Math.max(0, Math.round(Number(compensationPoints || 0)));
  if (pts > 0 && cmp.compensationPoints === 0) {
    cmp.compensationPoints = pts;
    const member = store.getMemberByUserId(cmp.guestUserId);
    if (member) {
      member.pointsBalance += pts;
      member.lifetimePoints += pts;
      store.pointsTransactions.unshift({
        id: makeId('ptx'),
        memberId: member.id,
        userId: cmp.guestUserId,
        type: 'compensation',
        points: pts,
        balanceAfter: member.pointsBalance,
        status: 'available',
        description: `Service recovery credit · ${cmp.confirmationNumber} (${cmp.category})`,
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (issueVoucher && !cmp.compensationVoucher) {
    cmp.compensationVoucher = `IR-CARE-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  if (cmp.status === 'resolved') cmp.resolvedAt = new Date().toISOString();
  store.recordAudit(req.user!, 'COMPLAINT_UPDATED', 'Complaint', cmp.id, `Status ${cmp.status}, compensation ${cmp.compensationPoints} pts.`);
  res.json({ complaint: cmp, message: 'Service recovery case updated.' });
});

export default router;
