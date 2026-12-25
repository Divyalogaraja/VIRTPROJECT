import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { sendBookingEmail } from '../services/mailer.ts';
import { diffNights, enumerateDates, hoursUntil, makeId, store } from '../services/store.ts';

const router = Router();

const createBookingSchema = z.object({
  propertyId: z.string().min(1),
  roomTypeId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guestsCount: z.number().int().min(1).max(12),
  roomsCount: z.number().int().min(1).max(5).optional().default(1),
  guestName: z.string().min(2).max(100),
  guestEmail: z.string().email(),
  guestPhone: z.string().max(24).optional().default(''),
  specialRequests: z.string().max(400).optional().default(''),
  paymentMethod: z.enum(['card', 'upi', 'netbanking', 'points']).default('card'),
  cardLast4: z.string().max(4).optional().default('4242'),
  usePointsRedemption: z.boolean().optional().default(false),
});

router.post('/quote', optionalAuth, (req: AuthedRequest, res) => {
  const { propertyId, roomTypeId, ratePlanId, checkIn, checkOut, usePointsRedemption, roomsCount: rawRooms } = req.body || {};
  const roomsCount = Math.min(5, Math.max(1, Math.round(Number(rawRooms || 1))));
  const property = store.properties.find((p) => p.id === propertyId);
  const roomType = store.roomTypes.find((rt) => rt.id === roomTypeId && rt.propertyId === propertyId);
  const ratePlan = store.ratePlans.find((rp) => rp.id === ratePlanId);
  if (!property || !roomType || !ratePlan) {
    res.status(404).json({ error: 'Selected hotel, room, or rate plan not found.' });
    return;
  }

  const nights = diffNights(String(checkIn), String(checkOut));
  if (nights <= 0) {
    res.status(400).json({ error: 'Check-out must be after check-in.' });
    return;
  }

  const caller = req.user ? store.users.find((u) => u.id === req.user!.userId) : undefined;
  const member = caller ? store.getMemberByUserId(caller.id) : undefined;
  const isMember = Boolean(caller && caller.role !== 'guest');

  if (ratePlan.memberOnly && !isMember) {
    res.status(403).json({ error: 'Member-exclusive rates require a signed-in InnReservaa member account.' });
    return;
  }

  const dates = enumerateDates(String(checkIn), String(checkOut));
  const invSlice = dates
    .map((d) => store.inventory.find((i) => i.roomTypeId === roomType.id && i.date === d))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const avgBase = invSlice.length ? Math.round(invSlice.reduce((s, i) => s + i.rate, 0) / invSlice.length) : roomType.baseRate;
  const nightlyRate = Math.round(avgBase * (1 - ratePlan.discountPercent / 100) + ratePlan.nightlyAddon);
  const barSubtotal = avgBase * nights * roomsCount;
  const roomSubtotal = usePointsRedemption ? 0 : nightlyRate * nights * roomsCount;
  const taxes = usePointsRedemption ? 0 : Math.round(roomSubtotal * 0.18);
  const otaEquivalent = Math.round(barSubtotal * 1.12);
  const directSavings = usePointsRedemption ? otaEquivalent : Math.max(0, otaEquivalent - roomSubtotal);
  const multiplier = member ? store.getTier(member.tier).pointsMultiplier : 0;
  const estimatedPoints =
    usePointsRedemption || !isMember
      ? 0
      : Math.round((roomSubtotal / 100) * store.rules.basePointsPer100Inr * multiplier);
  const pointsCost = (roomType.category === 'suite' ? 28000 : 15000) * nights * roomsCount;

  const minAvailable = invSlice.length ? Math.min(...invSlice.map((i) => i.availableCount)) : 0;
  const stopSellActive = invSlice.some((i) => i.stopSell);
  const minLos = invSlice.length ? Math.max(...invSlice.map((i) => i.minLos)) : 1;
  const isPlatinum = member?.tier === 'platinum';
  const platinumOverride = stopSellActive && isPlatinum && roomType.isStandardRoom && hoursUntil(String(checkIn)) <= 72;

  res.json({
    nights,
    roomsCount,
    minAvailable,
    nightlyRate,
    roomSubtotal,
    taxes,
    totalAmount: roomSubtotal + taxes,
    otaEquivalent,
    directSavings,
    estimatedPoints,
    pointsCost,
    pointsMultiplier: multiplier,
    minLos,
    stopSellActive,
    platinumOverride,
    policy: store.cancellationPolicies.find((cp) => cp.id === ratePlan.cancellationPolicyId),
  });
});

router.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required reservation fields.', details: parsed.error.flatten() });
    return;
  }

  const input = parsed.data;
  const nights = diffNights(input.checkIn, input.checkOut);
  if (nights <= 0 || nights > 30) {
    res.status(400).json({ error: 'Stay length must be between 1 and 30 nights.' });
    return;
  }

  const result = await store.withAtomicLock(async () => {
    const user = store.users.find((u) => u.id === req.user!.userId);
    const property = store.properties.find((p) => p.id === input.propertyId);
    const roomType = store.roomTypes.find((rt) => rt.id === input.roomTypeId && rt.propertyId === input.propertyId);
    const ratePlan = store.ratePlans.find((rp) => rp.id === input.ratePlanId);
    if (!user || !property || !roomType || !ratePlan) {
      return { status: 404, error: 'Hotel, room type, or rate plan not found.' };
    }

    const roomsCount = input.roomsCount || 1;
    if (input.guestsCount > roomType.maxGuests * roomsCount) {
      return {
        status: 400,
        error: `${roomsCount} ${roomsCount === 1 ? 'room supports' : 'rooms support'} up to ${roomType.maxGuests * roomsCount} guests.`,
      };
    }

    const isMember = user.role !== 'guest';
    if (ratePlan.memberOnly && !isMember) {
      return { status: 403, error: 'Member-only rates require an active InnReservaa membership.' };
    }

    const member = store.getMemberByUserId(user.id);
    const isPlatinum = member?.tier === 'platinum';
    const dates = enumerateDates(input.checkIn, input.checkOut);

    // Check inventory + restrictions atomically inside lock
    const invRecords = dates.map((d) => store.inventory.find((i) => i.roomTypeId === roomType.id && i.date === d));
    if (invRecords.some((i) => !i)) {
      return { status: 400, error: 'Selected dates are outside our active booking window.' };
    }
    const validInv = invRecords as NonNullable<(typeof invRecords)[number]>[];

    const maxMinLos = Math.max(...validInv.map((i) => i.minLos));
    if (nights < maxMinLos) {
      return { status: 400, error: `Minimum length of stay for these dates is ${maxMinLos} nights.` };
    }

    const anyStopSell = validInv.some((i) => i.stopSell);
    const canPlatinumOverride =
      Boolean(isPlatinum && roomType.isStandardRoom && hoursUntil(input.checkIn) <= 72 && hoursUntil(input.checkIn) >= -24);

    if (anyStopSell && !canPlatinumOverride) {
      return {
        status: 409,
        error: 'Stop-sell restriction active for selected dates. Join the waitlist or sign in as Platinum for 72h standard-room guarantee.',
      };
    }

    const soldOut = validInv.some((i) => i.availableCount < roomsCount);
    if (soldOut && !canPlatinumOverride) {
      return {
        status: 409,
        error:
          roomsCount > 1
            ? `Fewer than ${roomsCount} rooms available for one or more nights. Try reducing rooms or join the waitlist.`
            : 'No rooms available for one or more nights. You may join the smart room waitlist.',
      };
    }

    // Redemption check
    const pointsCost = (roomType.category === 'suite' ? 28000 : 15000) * nights * roomsCount;
    if (input.usePointsRedemption) {
      if (!member) return { status: 403, error: 'Points redemption is available to loyalty members only.' };
      if (member.pointsBalance < pointsCost) {
        return { status: 400, error: `Insufficient points balance. Needed: ${pointsCost.toLocaleString()} pts.` };
      }
    }

    // Compute pricing
    const avgBase = Math.round(validInv.reduce((s, i) => s + i.rate, 0) / validInv.length);
    const nightlyRate = Math.round(avgBase * (1 - ratePlan.discountPercent / 100) + ratePlan.nightlyAddon);
    const otaEquivalent = Math.round(avgBase * nights * roomsCount * 1.12);
    const roomSubtotal = input.usePointsRedemption ? 0 : nightlyRate * nights * roomsCount;
    const taxes = input.usePointsRedemption ? 0 : Math.round(roomSubtotal * 0.18);
    const totalAmount = roomSubtotal + taxes;
    const directSavings = input.usePointsRedemption ? otaEquivalent : Math.max(0, otaEquivalent - roomSubtotal);

    // Atomic inventory decrement
    for (const dayInv of validInv) {
      dayInv.bookedCount += roomsCount;
      dayInv.availableCount = Math.max(0, dayInv.totalInventory - dayInv.bookedCount);
    }

    const assignedRoom = store.rooms.find(
      (r) => r.propertyId === property.id && r.roomTypeId === roomType.id && r.status === 'available'
    );
    const confirmationNumber = `IR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // UC-17 rule: Redemption bookings do NOT earn points; paid stays accrue PENDING points posted after checkout
    const multiplier = member ? store.getTier(member.tier).pointsMultiplier : 0;
    const pendingPointsEarned =
      input.usePointsRedemption || !member
        ? 0
        : Math.round((roomSubtotal / 100) * store.rules.basePointsPer100Inr * multiplier);

    const reservation = {
      id: makeId('res'),
      confirmationNumber,
      userId: user.id,
      propertyId: property.id,
      propertyName: property.name,
      propertyCity: property.city,
      roomTypeId: roomType.id,
      roomTypeName: roomType.name,
      ratePlanId: ratePlan.id,
      ratePlanName: ratePlan.name,
      ratePlanType: ratePlan.type,
      assignedRoomNumber: assignedRoom?.roomNumber || 'TBA',
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      nights,
      guestsCount: input.guestsCount,
      roomsCount,
      status: 'confirmed' as const,
      channel: 'direct_web' as const,
      isRedemptionBooking: input.usePointsRedemption,
      pointsRedeemed: input.usePointsRedemption ? pointsCost : 0,
      platinumOverrideUsed: anyStopSell && canPlatinumOverride,
      roomSubtotal,
      taxes,
      directSavings,
      totalAmount,
      cancellationPenalty: 0,
      refundAmount: 0,
      pendingPointsEarned,
      pointsPosted: false,
      guestName: input.guestName.trim(),
      guestEmail: input.guestEmail.trim(),
      guestPhone: input.guestPhone.trim(),
      specialRequests: input.specialRequests.trim(),
      createdAt: new Date().toISOString(),
    };
    store.reservations.unshift(reservation);

    store.payments.unshift({
      id: makeId('pay'),
      reservationId: reservation.id,
      userId: user.id,
      amount: totalAmount,
      currency: 'INR',
      method: input.usePointsRedemption ? 'points' : input.paymentMethod,
      status: 'captured',
      transactionRef: `TXN-${confirmationNumber}`,
      cardLast4: input.usePointsRedemption ? '' : input.cardLast4.slice(-4),
      createdAt: reservation.createdAt,
    });

    if (member) {
      member.lastActivityAt = new Date().toISOString();
      if (input.usePointsRedemption) {
        member.pointsBalance -= pointsCost;
        store.pointsTransactions.unshift({
          id: makeId('ptx'),
          memberId: member.id,
          userId: user.id,
          reservationId: reservation.id,
          type: 'redeem',
          points: -pointsCost,
          balanceAfter: member.pointsBalance,
          status: 'available',
          description: `Award night redemption · ${confirmationNumber} (${property.name})`,
          createdAt: reservation.createdAt,
        });
      } else if (pendingPointsEarned > 0) {
        member.pendingPoints += pendingPointsEarned;
        store.pointsTransactions.unshift({
          id: makeId('ptx'),
          memberId: member.id,
          userId: user.id,
          reservationId: reservation.id,
          type: 'earn_pending',
          points: pendingPointsEarned,
          balanceAfter: member.pointsBalance,
          status: 'pending',
          description: `Pending stay points · ${confirmationNumber} (posted after checkout)`,
          createdAt: reservation.createdAt,
        });
      }
    }

    store.recordAudit(
      req.user!,
      'RESERVATION_CREATED',
      'Reservation',
      reservation.id,
      `${confirmationNumber} at ${property.name} (${nights} nights${reservation.platinumOverrideUsed ? ', Platinum 72h stop-sell override' : ''}).`
    );

    const emailPreview = await sendBookingEmail({
      to: reservation.guestEmail,
      subject: `InnReservaa Confirmation ${confirmationNumber} — ${property.name}`,
      html: `<h2>Booking Confirmed: ${confirmationNumber}</h2><p>Guest: ${reservation.guestName}</p><p>Hotel: ${property.name}, ${property.city}</p><p>Dates: ${reservation.checkIn} to ${reservation.checkOut} (${nights} nights)</p><p>Total: ₹${totalAmount.toLocaleString('en-IN')}</p>`,
      summary: `Confirmation ${confirmationNumber} sent to ${reservation.guestEmail} for ${property.name} (${input.checkIn} → ${input.checkOut}).`,
    });

    return { status: 201, reservation, emailPreview };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.status(201).json({
    reservation: result.reservation,
    emailPreview: result.emailPreview,
  });
});

router.get('/my', requireAuth, (req: AuthedRequest, res) => {
  const mine = store.reservations
    .filter((r) => r.userId === req.user!.userId)
    .map((r) => ({
      ...r,
      policyEval: store.calculateCancellationPenalty(r),
    }));
  res.json({ reservations: mine });
});

router.patch('/:id/modify', requireAuth, async (req: AuthedRequest, res) => {
  const { checkIn, checkOut } = req.body || {};
  const result = await store.withAtomicLock(() => {
    const r = store.reservations.find((x) => x.id === req.params.id);
    if (!r) return { status: 404, error: 'Reservation not found.' };
    if (r.userId !== req.user!.userId && !['staff', 'property_admin'].includes(req.user!.role)) {
      return { status: 403, error: 'You cannot modify this reservation.' };
    }
    const evalPolicy = store.calculateCancellationPenalty(r);
    if (!evalPolicy.canModify) {
      return { status: 400, error: 'Non-refundable or award reservations cannot be modified.' };
    }
    const nights = diffNights(String(checkIn), String(checkOut));
    if (nights <= 0) return { status: 400, error: 'Check-out must be after check-in.' };

    const rRooms = Math.max(1, r.roomsCount || 1);
    // Release old nights
    for (const d of enumerateDates(r.checkIn, r.checkOut)) {
      const inv = store.inventory.find((i) => i.roomTypeId === r.roomTypeId && i.date === d);
      if (inv) {
        inv.bookedCount = Math.max(0, inv.bookedCount - rRooms);
        inv.availableCount = Math.min(inv.totalInventory, inv.totalInventory - inv.bookedCount);
      }
    }
    // Check new dates availability
    const newDates = enumerateDates(String(checkIn), String(checkOut));
    const newInvs = newDates.map((d) => store.inventory.find((i) => i.roomTypeId === r.roomTypeId && i.date === d));
    if (newInvs.some((i) => !i || i.availableCount < rRooms || i.stopSell)) {
      // Restore original inventory
      for (const d of enumerateDates(r.checkIn, r.checkOut)) {
        const inv = store.inventory.find((i) => i.roomTypeId === r.roomTypeId && i.date === d);
        if (inv) {
          inv.bookedCount += rRooms;
          inv.availableCount = Math.max(0, inv.totalInventory - inv.bookedCount);
        }
      }
      return { status: 409, error: 'New dates are unavailable or restricted.' };
    }

    for (const inv of newInvs as NonNullable<(typeof newInvs)[number]>[]) {
      inv.bookedCount += rRooms;
      inv.availableCount = Math.max(0, inv.totalInventory - inv.bookedCount);
    }

    const oldRatePerNight = r.roomSubtotal / Math.max(1, r.nights);
    r.checkIn = String(checkIn);
    r.checkOut = String(checkOut);
    r.nights = nights;
    r.roomSubtotal = Math.round(oldRatePerNight * nights);
    r.taxes = Math.round(r.roomSubtotal * 0.18);
    r.totalAmount = r.roomSubtotal + r.taxes;

    store.recordAudit(req.user!, 'RESERVATION_MODIFIED', 'Reservation', r.id, `${r.confirmationNumber} shifted to ${r.checkIn} → ${r.checkOut}.`);
    return { status: 200, reservation: r };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ reservation: result.reservation, message: 'Reservation updated successfully.' });
});

router.post('/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const result = await store.withAtomicLock(() => {
    const r = store.reservations.find((x) => x.id === req.params.id);
    if (!r) return { status: 404, error: 'Reservation not found.' };
    if (r.userId !== req.user!.userId && !['staff', 'property_admin'].includes(req.user!.role)) {
      return { status: 403, error: 'You cannot cancel this reservation.' };
    }

    const evalPolicy = store.calculateCancellationPenalty(r);
    if (!evalPolicy.canCancel) return { status: 400, error: evalPolicy.policySummary };

    // Restore atomic inventory & trigger waitlist notifications
    const rRooms = Math.max(1, r.roomsCount || 1);
    for (const d of enumerateDates(r.checkIn, r.checkOut)) {
      const inv = store.inventory.find((i) => i.roomTypeId === r.roomTypeId && i.date === d);
      if (inv) {
        inv.bookedCount = Math.max(0, inv.bookedCount - rRooms);
        inv.availableCount = Math.min(inv.totalInventory, inv.totalInventory - inv.bookedCount);
      }
    }

    // Notify any matching waitlist entries
    const notified = store.waitlist.filter(
      (w) => w.roomTypeId === r.roomTypeId && w.status === 'waiting' && w.checkIn <= r.checkOut && w.checkOut >= r.checkIn
    );
    notified.forEach((w) => {
      w.status = 'notified';
    });

    r.status = 'cancelled';
    r.cancellationPenalty = evalPolicy.penalty;
    r.refundAmount = evalPolicy.refund;
    r.cancelledAt = new Date().toISOString();

    const member = store.getMemberByUserId(r.userId);
    if (member) {
      if (r.isRedemptionBooking && r.pointsRedeemed > 0) {
        member.pointsBalance += r.pointsRedeemed;
        store.pointsTransactions.unshift({
          id: makeId('ptx'),
          memberId: member.id,
          userId: r.userId,
          reservationId: r.id,
          type: 'reverse',
          points: r.pointsRedeemed,
          balanceAfter: member.pointsBalance,
          status: 'available',
          description: `Award points returned · Cancelled ${r.confirmationNumber}`,
          createdAt: r.cancelledAt,
        });
      } else if (r.pendingPointsEarned > 0 && !r.pointsPosted) {
        // UC-17 rule: Cancelled stays MUST reverse pending points
        member.pendingPoints = Math.max(0, member.pendingPoints - r.pendingPointsEarned);
        store.pointsTransactions.unshift({
          id: makeId('ptx'),
          memberId: member.id,
          userId: r.userId,
          reservationId: r.id,
          type: 'reverse',
          points: -r.pendingPointsEarned,
          balanceAfter: member.pointsBalance,
          status: 'reversed',
          description: `Pending points reversed · Cancelled ${r.confirmationNumber}`,
          createdAt: r.cancelledAt,
        });
        r.pendingPointsEarned = 0;
      }
    }

    store.recordAudit(
      req.user!,
      'RESERVATION_CANCELLED',
      'Reservation',
      r.id,
      `Cancelled ${r.confirmationNumber}. Penalty ₹${r.cancellationPenalty}, refund ₹${r.refundAmount}.`
    );

    return { status: 200, reservation: r, waitlistNotified: notified.length };
  });

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({
    reservation: result.reservation,
    waitlistNotified: result.waitlistNotified,
    message: 'Reservation cancelled per rate plan policy.',
  });
});

router.post('/waitlist', requireAuth, (req: AuthedRequest, res) => {
  const { propertyId, roomTypeId, checkIn, checkOut, guestsCount } = req.body || {};
  const prop = store.properties.find((p) => p.id === propertyId);
  const rt = store.roomTypes.find((r) => r.id === roomTypeId);
  if (!prop || !rt) {
    res.status(404).json({ error: 'Property or room type not found.' });
    return;
  }
  const entry = {
    id: makeId('wl'),
    userId: req.user!.userId,
    guestName: req.user!.name,
    guestEmail: req.user!.email,
    propertyId: prop.id,
    propertyName: prop.name,
    roomTypeId: rt.id,
    roomTypeName: rt.name,
    checkIn: String(checkIn),
    checkOut: String(checkOut),
    guestsCount: Number(guestsCount || 2),
    status: 'waiting' as const,
    createdAt: new Date().toISOString(),
  };
  store.waitlist.unshift(entry);
  res.status(201).json({ entry, message: 'Added to Smart Room Waitlist. We will notify you automatically if inventory opens.' });
});

router.get('/waitlist/my', requireAuth, (req: AuthedRequest, res) => {
  res.json({ entries: store.waitlist.filter((w) => w.userId === req.user!.userId) });
});

export default router;
