import { LogOut, Save } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError, ROLE_LABELS, type UserPreferences } from '../../services/api';

export function ProfilePage() {
  const { user, logout, setUserDirect, toast } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [prefs, setPrefs] = useState<UserPreferences>(
    user?.preferences || {
      roomFloor: 'any',
      bedType: 'king',
      pillowType: 'soft',
      dietaryNotes: [],
      accessibilityNeeds: {
        wheelchairAccessible: false,
        rollInShower: false,
        visualAlerts: false,
        hearingLoop: false,
        lowBedHeight: false,
        elevatorProximity: false,
      },
      preferredAmbience: 'any',
      quietRoom: false,
      specialRequests: '',
    }
  );
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/auth/profile', { name, phone, preferences: prefs });
      setUserDirect(data.user);
      toast('Profile and stay preferences updated.', 'success');
    } catch (err) {
      toast(extractApiError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEnroll = async () => {
    try {
      const { data } = await api.post('/auth/enroll-loyalty');
      setUserDirect(data.user, data.token);
      toast('Enrolled in InnReservaa Club! Member rates are now unlocked.', 'success');
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleLogout = async () => {
    await logout();
    toast('Signed out.', 'info');
    navigate('/');
  };

  return (
    <div className="max-w-[960px] mx-auto px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6DECE]">
        <div>
          <div className="text-xs text-[#6E6156]">
            {ROLE_LABELS[user.role]}
            {user.member ? ` · ${user.member.tier.toUpperCase()} · ${user.member.membershipNumber}` : ''}
          </div>
          <h1 className="mt-1 font-serif-display text-4xl font-semibold text-[#3A2B24]">
            My Profile & Preferences
          </h1>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E6DECE] bg-[#FFFFFF] text-sm font-medium text-[#3A2B24] hover:bg-[#FEF2F2] hover:text-[#991B1B] hover:border-[#FECACA] transition-colors cursor-pointer self-start"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      {!user.member && user.role === 'guest' && (
        <div className="bg-[#F1EBDD] border border-[#D4CCF7] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-sm text-[#3A2B24]">Upgrade to InnReservaa Club (Free)</h2>
            <p className="text-xs text-[#6E6156] mt-0.5">
              Unlock 12% member-exclusive rates and earn redeemable points on every direct stay.
            </p>
          </div>
          <button
            type="button"
            onClick={handleEnroll}
            className="px-4 py-2 rounded-lg bg-[#8F6D2B] text-white text-sm font-medium hover:bg-[#4938AD] whitespace-nowrap cursor-pointer"
          >
            Enroll Now
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#6E6156] mb-1.5">Full name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6E6156] mb-1.5">Phone number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF]"
            />
          </div>
        </div>

        <div className="pt-5 border-t border-[#E6DECE]">
          <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-4">
            Room & Stay Preferences
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1.5">Preferred floor</label>
              <select
                value={prefs.roomFloor}
                onChange={(e) => setPrefs({ ...prefs, roomFloor: e.target.value as UserPreferences['roomFloor'] })}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              >
                <option value="any">No preference</option>
                <option value="high">High floor</option>
                <option value="low">Low floor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1.5">Bed configuration</label>
              <select
                value={prefs.bedType}
                onChange={(e) => setPrefs({ ...prefs, bedType: e.target.value as UserPreferences['bedType'] })}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              >
                <option value="any">Any</option>
                <option value="king">King Bed</option>
                <option value="queen">Queen Bed</option>
                <option value="twin">Twin Beds</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1.5">Destination style</label>
              <select
                value={prefs.preferredAmbience}
                onChange={(e) =>
                  setPrefs({ ...prefs, preferredAmbience: e.target.value as UserPreferences['preferredAmbience'] })
                }
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              >
                <option value="any">Any</option>
                <option value="coastal">Coastal</option>
                <option value="urban">Urban</option>
                <option value="heritage">Heritage</option>
                <option value="mountain">Mountain</option>
              </select>
            </div>
          </div>

          <div className="mt-5">
            <div className="text-xs font-medium text-[#6E6156] mb-2">Accessibility requirements</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-sm text-[#3A2B24]">
              {[
                ['wheelchairAccessible', 'Wheelchair-accessible routes'],
                ['rollInShower', 'Roll-in shower suite'],
                ['visualAlerts', 'Visual fire & door alerts'],
                ['hearingLoop', 'Hearing loop equipment'],
                ['lowBedHeight', 'Lower bed height'],
                ['elevatorProximity', 'Near main elevator'],
              ].map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.accessibilityNeeds[key as keyof UserPreferences['accessibilityNeeds']]}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        accessibilityNeeds: {
                          ...prefs.accessibilityNeeds,
                          [key]: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#8F6D2B]"
                  />
                  <span className="text-xs">{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-[#6E6156] mb-1.5">
              Special stay requests (visible to Front Office Staff)
            </label>
            <textarea
              rows={3}
              value={prefs.specialRequests}
              onChange={(e) => setPrefs({ ...prefs, specialRequests: e.target.value })}
              className="w-full p-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF]"
              placeholder="Pillow preference, tea setup, quiet wing notes..."
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
