import { Router } from 'express';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.ts';
import { enumerateDates, isoDate, store } from '../services/store.ts';
import type { UserRole } from '../services/types.ts';

const router = Router();
const ADMIN_ROLES = ['revenue_manager', 'loyalty_admin', 'property_admin'] as const;

router.get('/analytics', requireAuth, requireRole(...ADMIN_ROLES), (_req, res) => {
  const activeReservations = store.reservations.filter((r) => r.status !== 'cancelled');
  const totalBookings = activeReservations.length;
  const totalRevenue = activeReservations.reduce((s, r) => s + r.totalAmount, 0);
  const totalRoomRevenue = activeReservations.reduce((s, r) => s + r.roomSubtotal, 0);
  const totalNights = activeReservations.reduce((s, r) => s + r.nights, 0);
  const adr = totalNights > 0 ? Math.round(totalRoomRevenue / totalNights) : 0;

  const today = isoDate(0);
  const todayInv = store.inventory.filter((i) => i.date === today);
  const totalRoomsToday = todayInv.reduce((s, i) => s + i.totalInventory, 0);
  const bookedRoomsToday = todayInv.reduce((s, i) => s + i.bookedCount, 0);
  const occupancyRate = totalRoomsToday > 0 ? Math.round((bookedRoomsToday / totalRoomsToday) * 100) : 0;

  const pointsLiability = store.members.reduce((s, m) => s + m.pointsBalance + m.pendingPoints, 0);
  const pointsLiabilityValueInr = Math.round(pointsLiability * 0.25);

  const byProperty = store.properties.map((p) => {
    const pRes = activeReservations.filter((r) => r.propertyId === p.id);
    const pInv = todayInv.filter((i) => i.propertyId === p.id);
    const cap = pInv.reduce((s, i) => s + i.totalInventory, 0) || 1;
    const occ = pInv.reduce((s, i) => s + i.bookedCount, 0);
    return {
      propertyId: p.id,
      name: p.name.replace('InnReservaa ', ''),
      city: p.city,
      bookings: pRes.length,
      revenue: pRes.reduce((s, r) => s + r.totalAmount, 0),
      occupancy: Math.round((occ / cap) * 100),
      avgRate: p.startingRate,
    };
  });

  const channelMap = new Map<string, number>();
  for (const r of activeReservations) {
    channelMap.set(r.channel, (channelMap.get(r.channel) || 0) + 1);
  }
  const channelLabels: Record<string, string> = {
    direct_web: 'Direct Web',
    direct_mobile: 'Direct Mobile',
    corporate: 'Corporate',
    ota_referral: 'OTA Referral',
  };
  const byChannel = Array.from(channelMap.entries()).map(([k, v]) => ({
    name: channelLabels[k] || k,
    value: v,
  }));

  // 7-day forward occupancy & booking revenue trend
  const trend = Array.from({ length: 10 }, (_, idx) => {
    const d = isoDate(idx - 2);
    const invDay = store.inventory.filter((i) => i.date === d);
    const total = invDay.reduce((s, i) => s + i.totalInventory, 0) || 1;
    const booked = invDay.reduce((s, i) => s + i.bookedCount, 0);
    const estRev = invDay.reduce((s, i) => s + i.bookedCount * i.rate, 0);
    return {
      date: d.slice(5),
      occupancy: Math.round((booked / total) * 100),
      revenue: Math.round(estRev / 1000), // in ₹ thousands
      adr: Math.round(estRev / Math.max(1, booked)),
    };
  });

  const totalHotels = store.properties.filter((p) => p.active).length;
  const totalRooms = store.roomTypes.reduce((s, rt) => s + rt.totalRooms, 0);
  const totalGuests = store.users.filter((u) => u.role === 'guest' || u.role === 'member').length;

  res.json({
    kpis: {
      totalHotels,
      totalRooms,
      totalGuests,
      totalBookings,
      totalRevenue,
      occupancyRate,
      adr,
      pointsLiability,
      pointsLiabilityValueInr,
      directSharePercent:
        totalBookings > 0
          ? Math.round(
              (activeReservations.filter((r) => r.channel === 'direct_web' || r.channel === 'direct_mobile').length /
                totalBookings) *
                100
            )
          : 0,
    },
    byProperty,
    byChannel,
    trend,
    pricingSuggestions: store.pricingSuggestions,
    manualAdjustments: store.manualAdjustments,
    staff: store.users.map((u) => store.publicUser(u)),
    properties: store.properties,
    roomTypes: store.roomTypes,
    rules: store.rules,
    auditLogs: store.auditLogs.slice(0, 40),
  });
});

router.post(
  '/bulk-rates',
  requireAuth,
  requireRole('revenue_manager', 'property_admin'),
  (req: AuthedRequest, res) => {
    const { roomTypeId, startDate, endDate, rate, stopSell, minLos } = req.body || {};
    const rt = store.roomTypes.find((x) => x.id === roomTypeId);
    if (!rt || !startDate || !endDate) {
      res.status(400).json({ error: 'Room type, start date, and end date are required.' });
      return;
    }
    const dates = enumerateDates(String(startDate), String(endDate));
    dates.push(String(endDate));
    let updated = 0;
    for (const d of dates) {
      const inv = store.inventory.find((i) => i.roomTypeId === rt.id && i.date === d);
      if (!inv) continue;
      if (rate !== undefined && Number(rate) >= 1000) inv.rate = Math.round(Number(rate));
      if (typeof stopSell === 'boolean') inv.stopSell = stopSell;
      if (minLos !== undefined && Number(minLos) >= 1) inv.minLos = Math.min(14, Math.round(Number(minLos)));
      updated += 1;
    }
    store.recordAudit(
      req.user!,
      'BULK_RATE_UPDATED',
      'RoomType',
      rt.id,
      `Updated ${updated} days for ${rt.name} (${startDate} → ${endDate}).`
    );
    res.json({ updatedDays: updated, message: `Updated ${updated} inventory days for ${rt.name}.` });
  }
);

router.post(
  '/pricing-suggestions/:id/decision',
  requireAuth,
  requireRole('revenue_manager', 'property_admin'),
  (req: AuthedRequest, res) => {
    const ps = store.pricingSuggestions.find((x) => x.id === req.params.id);
    if (!ps) {
      res.status(404).json({ error: 'Pricing suggestion not found.' });
      return;
    }
    const decision = req.body?.decision === 'approve' ? 'approved' : 'dismissed';
    ps.status = decision;

    if (decision === 'approved') {
      const [start, end] = ps.dateRange.split(' to ').map((s) => s.trim());
      if (start && end) {
        const dates = [...enumerateDates(start, end), end];
        for (const d of dates) {
          const inv = store.inventory.find((i) => i.roomTypeId === ps.roomTypeId && i.date === d);
          if (inv) inv.rate = ps.suggestedRate;
        }
      }
    }

    store.recordAudit(
      req.user!,
      `PRICING_${decision.toUpperCase()}`,
      'PricingSuggestion',
      ps.id,
      `${decision} ₹${ps.suggestedRate} for ${ps.propertyName} (${ps.roomTypeName}).`
    );
    res.json({ suggestion: ps, message: `Pricing suggestion ${decision}.` });
  }
);

router.patch(
  '/staff/:id/role',
  requireAuth,
  requireRole('property_admin'),
  (req: AuthedRequest, res) => {
    const u = store.users.find((x) => x.id === req.params.id);
    const allowed: UserRole[] = ['guest', 'member', 'staff', 'revenue_manager', 'loyalty_admin', 'property_admin'];
    const role = req.body?.role as UserRole;
    if (!u || !allowed.includes(role)) {
      res.status(400).json({ error: 'Valid user and role are required.' });
      return;
    }
    u.role = role;
    store.recordAudit(req.user!, 'ROLE_UPDATED', 'User', u.id, `Set ${u.email} role to ${role}.`);
    res.json({ user: store.publicUser(u), message: `Updated role for ${u.name} to ${role}.` });
  }
);

router.patch(
  '/loyalty-rules',
  requireAuth,
  requireRole('loyalty_admin', 'property_admin'),
  (req: AuthedRequest, res) => {
    const b = req.body || {};
    if (Number(b.basePointsPer100Inr) >= 1) store.rules.basePointsPer100Inr = Number(b.basePointsPer100Inr);
    if (Number(b.dualApprovalThreshold) >= 100) store.rules.dualApprovalThreshold = Number(b.dualApprovalThreshold);
    if (Number(b.redeemableHoldHours) >= 0) store.rules.redeemableHoldHours = Number(b.redeemableHoldHours);
    if (Number(b.inactivityExpiryMonths) >= 6) store.rules.inactivityExpiryMonths = Number(b.inactivityExpiryMonths);
    store.recordAudit(req.user!, 'LOYALTY_RULES_UPDATED', 'Rules', 'global', JSON.stringify(store.rules));
    res.json({ rules: store.rules, message: 'Loyalty program rules updated.' });
  }
);

export default router;
