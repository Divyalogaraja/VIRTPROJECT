import { Upload } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError, formatINR, isoOffset, ROLE_LABELS, type UserRole } from '../../services/api';

interface AnalyticsPayload {
  kpis: {
    totalHotels: number;
    totalRooms: number;
    totalGuests: number;
    totalBookings: number;
    totalRevenue: number;
    occupancyRate: number;
    adr: number;
    pointsLiability: number;
    pointsLiabilityValueInr: number;
    directSharePercent: number;
  };
  byProperty: Array<{ propertyId: string; name: string; city: string; bookings: number; revenue: number; occupancy: number }>;
  byChannel: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; occupancy: number; revenue: number; adr: number }>;
  pricingSuggestions: Array<{
    id: string;
    propertyName: string;
    roomTypeName: string;
    dateRange: string;
    currentRate: number;
    suggestedRate: number;
    occupancyForecast: number;
    rationale: string;
    status: string;
  }>;
  manualAdjustments: Array<{
    id: string;
    memberName: string;
    membershipNumber: string;
    points: number;
    reason: string;
    requestedByName: string;
    approvedByName?: string;
    status: string;
  }>;
  staff: Array<{ id: string; name: string; email: string; role: UserRole }>;
  properties: Array<{ id: string; name: string; city: string; startingRate: number; images: string[]; isDemo?: boolean; dataSource?: string }>;
  roomTypes: Array<{ id: string; propertyId: string; name: string; baseRate: number }>;
  rules: {
    basePointsPer100Inr: number;
    redeemableHoldHours: number;
    inactivityExpiryMonths: number;
    dualApprovalThreshold: number;
  };
  auditLogs: Array<{ id: string; actorName: string; actorRole: string; action: string; details: string; createdAt: string }>;
}

const CHART_COLORS = ['#3A2B24', '#C6A15B', '#747B55', '#C6A15B'];

export function AdminDashboardPage() {
  const { user, toast } = useAuth();
  const [tab, setTab] = useState<'overview' | 'rates' | 'properties' | 'loyalty' | 'staff'>('overview');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Bulk rate form
  const [bulkRoomId, setBulkRoomId] = useState('rt_chennai_std');
  const [bulkStart, setBulkStart] = useState(isoOffset(1));
  const [bulkEnd, setBulkEnd] = useState(isoOffset(5));
  const [bulkRate, setBulkRate] = useState(9800);
  const [bulkStopSell, setBulkStopSell] = useState(false);
  const [bulkMinLos, setBulkMinLos] = useState(1);

  // Add property form (supports ANY city, district, state across India)
  const [newPropName, setNewPropName] = useState('');
  const [newPropCity, setNewPropCity] = useState('');
  const [newPropDistrict, setNewPropDistrict] = useState('');
  const [newPropState, setNewPropState] = useState('');
  const [newPropCountry, setNewPropCountry] = useState('India');
  const [newPropPincode, setNewPropPincode] = useState('');
  const [newPropAddress, setNewPropAddress] = useState('');
  const [newPropLat, setNewPropLat] = useState('');
  const [newPropLng, setNewPropLng] = useState('');
  const [newPropType, setNewPropType] = useState('city_hotel');
  const [newPropStyle, setNewPropStyle] = useState('urban');
  const [newPropRate, setNewPropRate] = useState(5500);
  const [newPropRooms, setNewPropRooms] = useState(6);
  const [newPropAmenities, setNewPropAmenities] = useState('High-Speed Wi-Fi, Fine Dining, Parking, Fitness Studio');
  const [newPropDesc, setNewPropDesc] = useState('');

  // Manual points adjustment form
  const [adjMemberNo, setAdjMemberNo] = useState('IR-PL-804219');
  const [adjPoints, setAdjPoints] = useState(3000);
  const [adjReason, setAdjReason] = useState('');

  // Loyalty rules form
  const [ruleBase, setRuleBase] = useState(10);
  const [ruleThreshold, setRuleThreshold] = useState(2500);

  const load = () => {
    setLoading(true);
    api
      .get('/admin/analytics')
      .then((res) => {
        setData(res.data);
        setRuleBase(res.data.rules.basePointsPer100Inr);
        setRuleThreshold(res.data.rules.dualApprovalThreshold);
      })
      .catch((err) => toast(extractApiError(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBulkUpdate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/admin/bulk-rates', {
        roomTypeId: bulkRoomId,
        startDate: bulkStart,
        endDate: bulkEnd,
        rate: bulkRate,
        stopSell: bulkStopSell,
        minLos: bulkMinLos,
      });
      toast(res.data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handlePricingDecision = async (id: string, decision: 'approve' | 'dismiss') => {
    try {
      const res = await api.post(`/admin/pricing-suggestions/${id}/decision`, { decision });
      toast(res.data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleCreateProperty = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/hotels/properties', {
        name: newPropName,
        city: newPropCity,
        district: newPropDistrict || newPropCity,
        state: newPropState || newPropCity,
        country: newPropCountry || 'India',
        pincode: newPropPincode,
        address: newPropAddress,
        coordinates: {
          lat: Number(newPropLat) || 0,
          lng: Number(newPropLng) || 0,
        },
        propertyType: newPropType,
        style: newPropStyle,
        startingRate: newPropRate,
        totalRooms: newPropRooms,
        amenities: newPropAmenities,
        description: newPropDesc,
      });
      toast(`Added ${newPropName} in ${newPropCity}, ${newPropState || newPropCity}.`, 'success');
      setNewPropName('');
      setNewPropCity('');
      setNewPropDistrict('');
      setNewPropState('');
      setNewPropPincode('');
      setNewPropAddress('');
      setNewPropLat('');
      setNewPropLng('');
      setNewPropDesc('');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleUploadImage = async (propertyId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('image', file);
    try {
      await api.post(`/hotels/properties/${propertyId}/images`, form);
      toast('Property image uploaded successfully via Multer.', 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleAdjustmentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/loyalty/adjustments', {
        membershipNumber: adjMemberNo,
        points: adjPoints,
        reason: adjReason,
      });
      toast(res.data.message, res.data.requiresDualApproval ? 'info' : 'success');
      setAdjReason('');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleDualApprove = async (adjId: string) => {
    try {
      const res = await api.post(`/loyalty/adjustments/${adjId}/approve`);
      toast(res.data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleSaveRules = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.patch('/admin/loyalty-rules', {
        basePointsPer100Inr: ruleBase,
        dualApprovalThreshold: ruleThreshold,
      });
      toast(res.data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    try {
      const res = await api.patch(`/admin/staff/${userId}/role`, { role });
      toast(res.data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-6">
        <div className="h-28 rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
        <div className="h-80 rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E6DECE]">
        <div>
          <div className="text-xs text-[#6E6156]">
            {user ? ROLE_LABELS[user.role] : 'Administration'} · Executive Control Center
          </div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#3A2B24] mt-0.5">
            Admin & Revenue Analytics
          </h1>
        </div>
        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#E6DECE]">
          {[
            ['overview', 'Analytics'],
            ['rates', 'Rates & Pricing'],
            ['properties', 'Properties'],
            ['loyalty', 'Loyalty Admin'],
            ['staff', 'Users & Guests'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k as typeof tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === k ? 'bg-[#3A2B24] text-white' : 'text-[#6E6156] hover:text-[#3A2B24]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            { label: 'Total Hotels', value: String(data.kpis.totalHotels) },
            { label: 'Total Rooms', value: String(data.kpis.totalRooms) },
            { label: 'Total Bookings', value: String(data.kpis.totalBookings) },
            { label: 'Total Revenue', value: formatINR(data.kpis.totalRevenue) },
            { label: 'Occupancy Rate', value: `${data.kpis.occupancyRate}%` },
            { label: 'Points Liability', value: `${data.kpis.pointsLiability.toLocaleString()} pts` },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-4">
              <div className="text-xs text-[#6E6156]">{kpi.label}</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-[#3A2B24] tabular-nums">
                {kpi.value}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-[#6E6156] px-1 tabular-nums">
          <span>
            Total Guests:{' '}
            <strong className="font-mono text-[#3A2B24]">{data.kpis.totalGuests}</strong>
          </span>
          <span>
            ADR:{' '}
            <strong className="font-mono text-[#3A2B24]">{formatINR(data.kpis.adr)}</strong>
          </span>
          <span>
            Direct Share:{' '}
            <strong className="font-mono text-[#747B55]">{data.kpis.directSharePercent}%</strong>
          </span>
          <span>
            Est. Liability Value:{' '}
            <strong className="font-mono text-[#8F6D2B]">
              {formatINR(data.kpis.pointsLiabilityValueInr)}
            </strong>
          </span>
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-4">
              Occupancy % & Daily Revenue Trend
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DECE" />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#6E6156' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#6E6156' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="occupancy" name="Occupancy %" stroke="#3A2B24" fill="#3A2B24" fillOpacity={0.12} strokeWidth={2} />
                  <Area type="monotone" dataKey="revenue" name="Revenue (₹k)" stroke="#747B55" fill="#747B55" fillOpacity={0.1} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-4">
              Bookings by Channel
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.byChannel} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={3}>
                    {data.byChannel.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 text-xs mt-2">
              {data.byChannel.map((c, idx) => (
                <div key={c.name} className="flex justify-between">
                  <span className="flex items-center gap-2 text-[#6E6156]">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                    {c.name}
                  </span>
                  <span className="font-mono font-medium text-[#3A2B24] tabular-nums">{c.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-12 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-4">
              Property Performance (Occupancy % & Total Revenue)
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byProperty}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DECE" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6E6156' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6E6156' }} />
                  <Tooltip />
                  <Bar dataKey="occupancy" name="Occupancy %" fill="#C6A15B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'rates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleBulkUpdate} className="lg:col-span-5 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-4">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
              Bulk Rate & Inventory Control
            </h2>
            <div>
              <label className="block text-xs text-[#6E6156] mb-1">Room type</label>
              <select
                value={bulkRoomId}
                onChange={(e) => setBulkRoomId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs"
              >
                {data.roomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.name} ({data.properties.find((p) => p.id === rt.propertyId)?.city})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">Start date</label>
                <input type="date" value={bulkStart} onChange={(e) => setBulkStart(e.target.value)} className="w-full h-10 px-2 rounded-lg border border-[#E6DECE] text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">End date</label>
                <input type="date" value={bulkEnd} onChange={(e) => setBulkEnd(e.target.value)} className="w-full h-10 px-2 rounded-lg border border-[#E6DECE] text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">Nightly rate (INR)</label>
                <input type="number" min={1000} value={bulkRate} onChange={(e) => setBulkRate(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] font-mono text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">Min length of stay</label>
                <input type="number" min={1} max={14} value={bulkMinLos} onChange={(e) => setBulkMinLos(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] font-mono text-xs" />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={bulkStopSell} onChange={(e) => setBulkStopSell(e.target.checked)} className="accent-[#991B1B]" />
              Apply stop-sell restriction (Platinum 72h guarantee still applies to standard rooms)
            </label>
            <button type="submit" className="w-full h-10 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer">
              Apply Bulk Update
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-4">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
              Smart Demand-Based Pricing Assistant
            </h2>
            <div className="divide-y divide-[#E6DECE]">
              {data.pricingSuggestions.map((ps) => (
                <div key={ps.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#6E6156]">
                      {ps.propertyName} · {ps.roomTypeName} · {ps.dateRange}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-[#3A2B24] font-mono tabular-nums">
                      {formatINR(ps.currentRate)} → <span className="text-[#747B55]">{formatINR(ps.suggestedRate)}</span>
                      <span className="font-sans text-xs font-normal text-[#6E6156] ml-2">
                        ({ps.occupancyForecast}% forecast occ.)
                      </span>
                    </div>
                    <p className="text-xs text-[#6E6156] mt-1">{ps.rationale}</p>
                  </div>
                  {ps.status === 'pending' ? (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePricingDecision(ps.id, 'approve')}
                        className="px-3 py-1.5 rounded-lg bg-[#747B55] text-white text-xs font-medium cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePricingDecision(ps.id, 'dismiss')}
                        className="px-3 py-1.5 rounded-lg border border-[#E6DECE] text-xs cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs capitalize font-medium text-[#6E6156]">{ps.status}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'properties' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateProperty} className="lg:col-span-5 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-3">
            <div>
              <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">Add Property (Any Location)</h2>
              <p className="text-xs text-[#6E6156] mt-0.5">
                Create a hotel in any city, town, district, or state. Three room types and 60-day live inventory are initialized automatically.
              </p>
            </div>
            <input required placeholder="Hotel Name (e.g. InnReservaa Valley Retreat)" value={newPropName} onChange={(e) => setNewPropName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="City / Town" value={newPropCity} onChange={(e) => setNewPropCity(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
              <input placeholder="District" value={newPropDistrict} onChange={(e) => setNewPropDistrict(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="State / UT" value={newPropState} onChange={(e) => setNewPropState(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
              <input placeholder="Pincode" value={newPropPincode} onChange={(e) => setNewPropPincode(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] font-mono text-xs" />
            </div>
            <input placeholder="Full Street Address" value={newPropAddress} onChange={(e) => setNewPropAddress(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
            <div className="grid grid-cols-3 gap-2.5">
              <input placeholder="Country" value={newPropCountry} onChange={(e) => setNewPropCountry(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
              <input placeholder="Latitude" value={newPropLat} onChange={(e) => setNewPropLat(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] font-mono text-xs" />
              <input placeholder="Longitude" value={newPropLng} onChange={(e) => setNewPropLng(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select value={newPropType} onChange={(e) => setNewPropType(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs">
                <option value="city_hotel">City Hotel</option>
                <option value="business">Business Hotel</option>
                <option value="resort">Resort</option>
                <option value="heritage">Heritage</option>
                <option value="boutique">Boutique</option>
                <option value="hill_lodge">Hill Lodge</option>
              </select>
              <select value={newPropStyle} onChange={(e) => setNewPropStyle(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs">
                <option value="urban">Urban</option>
                <option value="coastal">Coastal</option>
                <option value="heritage">Heritage</option>
                <option value="mountain">Mountain</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#6E6156] mb-1">Starting Rate (INR)</label>
                <input type="number" min={500} required value={newPropRate} onChange={(e) => setNewPropRate(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] font-mono text-xs" />
              </div>
              <div>
                <label className="block text-[11px] text-[#6E6156] mb-1">Standard Rooms</label>
                <input type="number" min={2} max={40} required value={newPropRooms} onChange={(e) => setNewPropRooms(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] font-mono text-xs" />
              </div>
            </div>
            <input placeholder="Amenities (comma-separated)" value={newPropAmenities} onChange={(e) => setNewPropAmenities(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
            <textarea rows={2} placeholder="Short property description" value={newPropDesc} onChange={(e) => setNewPropDesc(e.target.value)} className="w-full p-2.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs" />
            <button type="submit" className="w-full h-10 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer hover:bg-[#4E3B31]">
              Create Property
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-4">
              Active Portfolio ({data.properties.length}) & Image Uploads
            </h2>
            <div className="divide-y divide-[#E6DECE] max-h-[600px] overflow-y-auto pr-1">
              {data.properties.map((p) => (
                <div key={p.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm text-[#3A2B24]">{p.name}</div>
                    <div className="text-xs text-[#6E6156]">
                      {p.city} · Starting {formatINR(p.startingRate)} · {p.images.length} images ·{' '}
                      <span className={p.isDemo ? 'text-[#8F6D2B]' : 'text-[#747B55] font-medium'}>
                        {p.isDemo ? 'Demo seed' : 'Admin verified'}
                      </span>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] hover:bg-[#FFFFFF] text-xs font-medium cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" /> Upload Photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleUploadImage(p.id, e)} />
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleSaveRules} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-4">
              <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">Loyalty Rules</h2>
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">Base points per ₹100 spend</label>
                <input type="number" min={1} value={ruleBase} onChange={(e) => setRuleBase(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] font-mono text-sm" />
              </div>
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">Dual-admin approval threshold (pts)</label>
                <input type="number" min={100} value={ruleThreshold} onChange={(e) => setRuleThreshold(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] font-mono text-sm" />
              </div>
              <button type="submit" className="w-full h-10 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer">
                Update Rules
              </button>
            </form>

            <form onSubmit={handleAdjustmentSubmit} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-4">
              <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">Manual Point Adjustment</h2>
              <input required placeholder="Membership Number (e.g. IR-PL-804219)" value={adjMemberNo} onChange={(e) => setAdjMemberNo(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] font-mono text-xs" />
              <input type="number" required value={adjPoints} onChange={(e) => setAdjPoints(Number(e.target.value))} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] font-mono text-xs" />
              <input required placeholder="Audit reason" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] text-xs" />
              <button type="submit" className="w-full h-10 rounded-lg bg-[#8F6D2B] text-white text-xs font-medium cursor-pointer">
                Submit Adjustment
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-3">
              Dual-Control Approval Queue
            </h2>
            <p className="text-xs text-[#6E6156] mb-4">
              Adjustments exceeding {data.rules.dualApprovalThreshold.toLocaleString()} pts require sign-off from a second administrator.
            </p>
            <div className="divide-y divide-[#E6DECE]">
              {data.manualAdjustments.map((adj) => (
                <div key={adj.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-semibold text-[#3A2B24]">
                      {adj.memberName} ({adj.membershipNumber}) ·{' '}
                      <span className="font-mono text-[#8F6D2B]">+{adj.points.toLocaleString()} pts</span>
                    </div>
                    <div className="text-[#6E6156] mt-0.5">{adj.reason}</div>
                    <div className="text-[11px] text-[#6E6156] mt-0.5">
                      Requested by {adj.requestedByName}
                      {adj.approvedByName ? ` · Approved by ${adj.approvedByName}` : ''}
                    </div>
                  </div>
                  {adj.status === 'pending_second_approval' ? (
                    <button
                      type="button"
                      onClick={() => handleDualApprove(adj.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#747B55] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      Approve as 2nd Admin
                    </button>
                  ) : (
                    <span className="text-xs capitalize text-[#747B55] font-medium">{adj.status}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
                Users, Staff & Guests
              </h2>
              <span className="text-xs text-[#6E6156] font-mono tabular-nums">
                Guests: {data.kpis.totalGuests}
              </span>
            </div>
            <div className="divide-y divide-[#E6DECE]">
              {data.staff.map((u) => (
                <div key={u.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-semibold text-[#3A2B24]">{u.name}</div>
                    <div className="text-[#6E6156] font-mono">{u.email}</div>
                  </div>
                  <select
                    value={u.role}
                    disabled={user?.role !== 'property_admin'}
                    onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                    className="h-8 px-2 rounded border border-[#E6DECE] bg-[#FAF8F3] text-xs disabled:opacity-60"
                  >
                    {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                      <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-4">Audit Log</h2>
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {data.auditLogs.map((a) => (
                <div key={a.id} className="pb-3 border-b border-[#E6DECE] last:border-b-0 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-mono font-medium text-[#3A2B24]">{a.action}</span>
                    <span className="font-mono text-[11px] text-[#6E6156]">{a.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <div className="text-[#6E6156] mt-0.5">{a.details}</div>
                  <div className="text-[11px] text-[#8F6D2B] mt-0.5">
                    {a.actorName} ({a.actorRole})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
