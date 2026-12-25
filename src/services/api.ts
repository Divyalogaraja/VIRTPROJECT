import axios from 'axios';

// Keep JWT token strictly in JS memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export const api = axios.create({
  baseURL: '/api',
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export function extractApiError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { error?: string } | undefined)?.error || err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function isoOffset(days = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface UserPreferences {
  roomFloor: 'any' | 'low' | 'high';
  bedType: 'any' | 'king' | 'queen' | 'twin';
  pillowType: 'soft' | 'firm' | 'hypoallergenic' | 'memory_foam';
  dietaryNotes: string[];
  accessibilityNeeds: {
    wheelchairAccessible: boolean;
    rollInShower: boolean;
    visualAlerts: boolean;
    hearingLoop: boolean;
    lowBedHeight: boolean;
    elevatorProximity: boolean;
  };
  preferredAmbience: 'coastal' | 'urban' | 'heritage' | 'mountain' | 'any';
  quietRoom: boolean;
  specialRequests: string;
}

export type UserRole =
  | 'guest'
  | 'member'
  | 'staff'
  | 'revenue_manager'
  | 'loyalty_admin'
  | 'property_admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  assignedPropertyId?: string;
  active: boolean;
  createdAt: string;
  preferences: UserPreferences;
  member: {
    membershipNumber: string;
    tier: 'silver' | 'gold' | 'platinum';
    pointsBalance: number;
    pendingPoints: number;
    qualifyingNightsYtd: number;
    calendarYear: number;
    pointsMultiplier: number;
  } | null;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  guest: 'Guest',
  member: 'Loyalty Member',
  staff: 'Front Office Staff',
  revenue_manager: 'Revenue Manager',
  loyalty_admin: 'Loyalty Admin',
  property_admin: 'Property Admin',
};
