import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError } from '../../services/api';

interface ForgotPasswordPageProps {
  initialStep?: 'request' | 'reset';
}

export function ForgotPasswordPage({ initialStep = 'request' }: ForgotPasswordPageProps) {
  const { toast } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'reset'>(initialStep);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [demoCodeHint, setDemoCodeHint] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      if (data.demoResetCode) setDemoCodeHint(data.demoResetCode);
      setStep('reset');
      toast('Reset verification code generated.', 'success');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { email, code, newPassword });
      toast('Password updated. Please sign in.', 'success');
      navigate('/login');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-12">
      <div className="bg-white rounded-xl border border-[#E6DECE] p-7 shadow-sm">
        <BrandLogo variant="light" size="lg" className="mb-3" />
        <h1 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
          {step === 'request' ? 'Forgot Password' : 'Reset Password'}
        </h1>
        <p className="mt-1.5 text-sm text-[#6E6156]">
          {step === 'request'
            ? 'Enter your account email to receive a one-time reset code.'
            : 'Enter your email, verification code, and a new password.'}
        </p>

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#3A2B24] mb-1.5">Email address</label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-white focus:border-[#C6A15B]"
              />
            </div>
            {error && <p className="text-xs text-[#991B1B]">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] cursor-pointer"
            >
              {loading ? 'Sending...' : 'Send Reset Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="mt-6 space-y-4">
            {demoCodeHint && (
              <div className="p-3 rounded-lg bg-[#F1EBDD] border border-[#E6DECE] text-xs text-[#3A2B24]">
                Demo preview reset code: <span className="font-mono font-semibold">{demoCodeHint}</span>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#3A2B24] mb-1.5">Account email</label>
              <input
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3A2B24] mb-1.5">Reset code</label>
              <input
                required
                placeholder="Reset code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm font-mono uppercase focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3A2B24] mb-1.5">New password (min. 8 chars)</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  required
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
            {error && <p className="text-xs text-[#991B1B]">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] cursor-pointer"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}

        <div className="mt-5 flex items-center justify-between text-xs text-[#6E6156]">
          <button
            type="button"
            onClick={() => setStep(step === 'request' ? 'reset' : 'request')}
            className="text-[#8F6D2B] hover:underline cursor-pointer"
          >
            {step === 'request' ? 'Already have a code?' : 'Request a new code'}
          </button>
          <Link to="/login" className="font-medium text-[#3A2B24] hover:underline">
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
