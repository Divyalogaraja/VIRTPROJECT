import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, signToken, type AuthedRequest } from '../middleware/auth.ts';
import { defaultPreferences, makeId, store } from '../services/store.ts';
import type { UserRole } from '../services/types.ts';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  phone: z.string().max(24).optional().default(''),
  enrollLoyalty: z.boolean().optional().default(true),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.get('/demo-accounts', (_req, res) => {
  res.json({
    accounts: [
      { label: 'Guest', email: 'guest@innreservaa.com', role: 'guest', note: 'Standard guest without member-only rates' },
      { label: 'Platinum Member', email: 'ananya@innreservaa.com', role: 'member', note: '29 nights · 72h stop-sell override active' },
      { label: 'Gold Member', email: 'member@innreservaa.com', role: 'member', note: '14 nights · 1.25x points multiplier' },
      { label: 'Front Office Staff', email: 'sindhu.staff@innreservaa.com', role: 'staff', note: 'Arrivals, check-in/out & guest care' },
      { label: 'Revenue Manager', email: 'ezhil.revenue@innreservaa.com', role: 'revenue_manager', note: 'ADR analytics & pricing assistant' },
      { label: 'Loyalty Admin', email: 'preethi.loyalty@innreservaa.com', role: 'loyalty_admin', note: 'Tiers, rewards & dual approvals' },
      { label: 'Property Admin', email: 'divya.admin@innreservaa.com', role: 'property_admin', note: 'Full chain, staff & upload control' },
    ],
  });
});

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration details.', details: parsed.error.flatten() });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  if (store.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const role: UserRole = parsed.data.enrollLoyalty ? 'member' : 'guest';
  const now = new Date().toISOString();
  const user = {
    id: makeId('usr'),
    name: parsed.data.name.trim(),
    email,
    passwordHash: bcrypt.hashSync(parsed.data.password, 10),
    phone: parsed.data.phone.trim(),
    role,
    active: true,
    lastActivityAt: now,
    createdAt: now,
    preferences: defaultPreferences(),
  };
  store.users.push(user);

  if (parsed.data.enrollLoyalty) {
    const member = store.ensureMemberForUser(user);
    member.pointsBalance = 500;
    member.lifetimePoints = 500;
    store.pointsTransactions.unshift({
      id: makeId('ptx'),
      memberId: member.id,
      userId: user.id,
      type: 'bonus',
      points: 500,
      balanceAfter: 500,
      status: 'available',
      description: 'Welcome bonus · InnReservaa Club enrollment',
      createdAt: now,
    });
  }

  store.recordAudit(
    { userId: user.id, name: user.name, role: user.role },
    'USER_REGISTERED',
    'User',
    user.id,
    `Registered as ${role}.`
  );

  const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
  res.status(201).json({ token, user: store.publicUser(user) });
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = store.users.find((u) => u.email === email && u.active);
  if (!user || !bcrypt.compareSync(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  user.lastActivityAt = new Date().toISOString();
  const member = store.getMemberByUserId(user.id);
  if (member) member.lastActivityAt = user.lastActivityAt;

  const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ token, user: store.publicUser(user) });
});

router.post('/logout', requireAuth, (_req, res) => {
  res.json({ ok: true, message: 'Signed out successfully.' });
});

router.post('/forgot-password', (req, res) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  const user = store.users.find((u) => u.email === email);
  if (!user) {
    res.json({ ok: true, message: 'If that email exists, a reset code has been generated.' });
    return;
  }
  const resetCode = crypto.randomBytes(3).toString('hex').toUpperCase();
  user.resetTokenHash = crypto.createHash('sha256').update(resetCode).digest('hex');
  user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
  res.json({
    ok: true,
    message: 'Password reset code generated (valid 30 minutes).',
    demoResetCode: resetCode,
  });
});

router.post('/reset-password', (req, res) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  const code = String(req.body?.code || '').trim().toUpperCase();
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const user = store.users.find((u) => u.email === email);
  if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }
  const hash = crypto.createHash('sha256').update(code).digest('hex');
  if (hash !== user.resetTokenHash || Date.now() > Date.parse(user.resetTokenExpiresAt)) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }
  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  user.resetTokenHash = undefined;
  user.resetTokenExpiresAt = undefined;
  res.json({ ok: true, message: 'Password updated. You may now sign in.' });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  const user = store.users.find((u) => u.id === req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: store.publicUser(user) });
});

router.put('/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = store.users.find((u) => u.id === req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
    user.name = req.body.name.trim().slice(0, 80);
  }
  if (typeof req.body?.phone === 'string') {
    user.phone = req.body.phone.trim().slice(0, 24);
  }
  if (req.body?.preferences && typeof req.body.preferences === 'object') {
    const p = req.body.preferences;
    user.preferences = {
      ...user.preferences,
      roomFloor: ['any', 'low', 'high'].includes(p.roomFloor) ? p.roomFloor : user.preferences.roomFloor,
      bedType: ['any', 'king', 'queen', 'twin'].includes(p.bedType) ? p.bedType : user.preferences.bedType,
      pillowType: ['soft', 'firm', 'hypoallergenic', 'memory_foam'].includes(p.pillowType)
        ? p.pillowType
        : user.preferences.pillowType,
      preferredAmbience: ['coastal', 'urban', 'heritage', 'mountain', 'any'].includes(p.preferredAmbience)
        ? p.preferredAmbience
        : user.preferences.preferredAmbience,
      quietRoom: typeof p.quietRoom === 'boolean' ? p.quietRoom : user.preferences.quietRoom,
      dietaryNotes: Array.isArray(p.dietaryNotes)
        ? p.dietaryNotes.map((d: unknown) => String(d).slice(0, 40)).slice(0, 8)
        : user.preferences.dietaryNotes,
      specialRequests:
        typeof p.specialRequests === 'string' ? p.specialRequests.slice(0, 300) : user.preferences.specialRequests,
      accessibilityNeeds: {
        ...user.preferences.accessibilityNeeds,
        ...(p.accessibilityNeeds || {}),
      },
    };
  }
  res.json({ user: store.publicUser(user), message: 'Profile and preferences saved.' });
});

router.post('/enroll-loyalty', requireAuth, (req: AuthedRequest, res) => {
  const user = store.users.find((u) => u.id === req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (user.role === 'guest') {
    user.role = 'member';
  }
  const member = store.ensureMemberForUser(user);
  const token = signToken({ userId: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ token, user: store.publicUser(user), member });
});

export default router;
