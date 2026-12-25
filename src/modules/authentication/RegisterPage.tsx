import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../services/api';

export function RegisterPage() {
  const { register, toast } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [enrollLoyalty, setEnrollLoyalty] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({ name, email, phone, password, enrollLoyalty });
      toast(
        enrollLoyalty
          ? 'Welcome to InnReservaa Club! 500 bonus points added.'
          : 'Account created successfully.',
        'success'
      );
      navigate(enrollLoyalty ? '/loyalty' : '/hotels');
    } catch (err) {
      setError(extractApiError(err, 'Registration failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-12">
      <div className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-7">
        <BrandLogo variant="light" size="lg" className="mb-3" />
        <h1 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
          Create Account
        </h1>
        <p className="mt-1.5 text-sm text-[#6E6156]">
          Book direct with InnReservaa and unlock exclusive member pricing.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-medium text-[#3A2B24] mb-1.5">
              Full name
            </label>
            <input
              id="reg-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF]"
            />
          </div>
          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-[#3A2B24] mb-1.5">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF]"
            />
          </div>
          <div>
            <label htmlFor="reg-phone" className="block text-xs font-medium text-[#3A2B24] mb-1.5">
              Mobile number
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98400 00000"
              className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm focus:bg-[#FFFFFF]"
            />
          </div>
          <div>
            <label htmlFor="reg-password" className="block text-xs font-medium text-[#3A2B24] mb-1.5">
              Password (min. 8 characters)
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                minLength={8}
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

          <label className="flex items-start gap-2.5 text-xs text-[#3A2B24] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={enrollLoyalty}
              onChange={(e) => setEnrollLoyalty(e.target.checked)}
              className="mt-0.5 accent-[#8F6D2B]"
            />
            <span>
              Enroll in <strong>InnReservaa Club</strong> (Silver tier, 500 welcome points, 12% member-only rates).
            </span>
          </label>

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
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-5 text-xs text-[#6E6156] text-center">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-[#8F6D2B] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
