import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError } from '../../services/api';

interface DemoAccount {
  label: string;
  email: string;
  role: string;
  note: string;
}

export function LoginPage() {
  const { login, toast } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('ananya@innreservaa.com');
  const [password, setPassword] = useState('InnDemo!2026');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [demos, setDemos] = useState<DemoAccount[]>([]);

  useEffect(() => {
    api
      .get('/auth/demo-accounts')
      .then((res) => setDemos(res.data.accounts || []))
      .catch(() => {});
  }, []);

  const submitLogin = async (targetEmail: string, targetPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const user = await login(targetEmail, targetPassword);
      toast(`Welcome back, ${user.name}.`, 'success');
      if (from && from !== '/') {
        navigate(from, { replace: true });
      } else if (user.role === 'staff') {
        navigate('/staff', { replace: true });
      } else if (['revenue_manager', 'loyalty_admin', 'property_admin'].includes(user.role)) {
        navigate('/admin', { replace: true });
      } else {
        navigate('/loyalty', { replace: true });
      }
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      {/* Login Form */}
      <div className="lg:col-span-5 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-7">
        <BrandLogo variant="light" size="lg" className="mb-3" />
        <h1 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
          Sign in to InnReservaa
        </h1>
        <p className="mt-1.5 text-sm text-[#6E6156]">
          Access member-only rates, bookings, loyalty points, or operations dashboards.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-[#3A2B24] mb-1.5">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF] focus:border-[#C6A15B]"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-[#3A2B24]">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs text-[#8F6D2B] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 pl-3 pr-10 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-white focus:border-[#C6A15B]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6156] hover:text-[#3A2B24] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-xs text-[#6E6156] text-center">
          New to InnReservaa?{' '}
          <Link to="/register" className="font-medium text-[#8F6D2B] hover:underline">
            Create an account
          </Link>
        </p>
      </div>

      {/* Transparent Demo Role Switcher */}
      <div className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-7">
        <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
          Demonstration Role Accounts
        </h2>
        <p className="mt-1 text-xs text-[#6E6156]">
          Select any seeded role below to explore its permissions, rate visibility, and dedicated workspace immediately. Shared demo password: <span className="font-mono text-[#3A2B24]">InnDemo!2026</span>
        </p>

        <div className="mt-5 divide-y divide-[#E6DECE] border-t border-[#E6DECE]">
          {demos.map((acc) => (
            <div key={acc.email} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#3A2B24]">{acc.label}</div>
                <div className="text-xs text-[#6E6156]">
                  <span className="font-mono">{acc.email}</span> · {acc.note}
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('InnDemo!2026');
                  submitLogin(acc.email, 'InnDemo!2026');
                }}
                className="px-3.5 py-2 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] hover:bg-[#3A2B24] hover:text-white hover:border-[#3A2B24] text-xs font-medium text-[#3A2B24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in as {acc.label}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
