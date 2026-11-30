import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  Building2,
  GraduationCap,
  ShieldCheck,
  Loader2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Github,
  Send,
} from 'lucide-react';
import { apiFetch } from '../api';
import { COUNTRIES, validateClientPostalCode } from '../data/locations';

interface Providers {
  google: boolean;
  github: boolean;
  telegram: boolean;
  telegramBotUsername: string;
  smtp: boolean;
}

function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const colors = ['bg-rose-500', 'bg-orange-500', 'bg-amber-500', 'bg-emerald-500', 'bg-indigo-600'];
  return { score, label: labels[score], color: colors[score] };
}

export const LoginPage: React.FC<{
  onSuccess: () => void;
  navigate: (path: string) => void;
}> = ({ onSuccess, navigate }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tgLoading, setTgLoading] = useState(false);
  const [tgVisible, setTgVisible] = useState(false);
  const [error, setError] = useState('');
  const [providers, setProviders] = useState<Providers | null>(null);

  useEffect(() => {
    apiFetch<Providers>('/api/auth/providers').then(setProviders).catch(() => {});
    const params = new URLSearchParams(window.location.search);
    const err = params.get('error');
    if (err) setError(`Authentication error: ${err.replace(/_/g, ' ')}`);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = (provider: 'google' | 'github') => {
    if (providers && !providers[provider]) {
      setError(
        `${provider === 'google' ? 'Google' : 'GitHub'} OAuth is not configured on this server yet. Add ${
          provider === 'google' ? 'GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET' : 'GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET'
        } to .env.`
      );
      return;
    }
    window.location.href = `/api/auth/${provider}`;
  };

  const handleTelegram = () => {
    if (tgLoading) return;
    if (!providers?.telegram || !providers.telegramBotUsername) {
      setError('Telegram Login is not configured on this server yet. Set TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME in .env.');
      return;
    }
    setError('');
    setTgVisible(true);
    const container = document.getElementById('tg-widget-slot');
    if (container && container.childElementCount === 0) {
      const s = document.createElement('script');
      s.src = 'https://telegram.org/js/telegram-widget.js?22';
      s.async = true;
      s.setAttribute('data-telegram-login', providers.telegramBotUsername);
      s.setAttribute('data-size', 'large');
      s.setAttribute('data-auth-url', `${window.location.origin}/api/auth/telegram/callback`);
      s.setAttribute('data-request-access', 'write');
      container.appendChild(s);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-50 via-indigo-50/40 to-violet-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/40">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-8">
        <div className="mb-6">
          <button onClick={() => navigate('/')} className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Doubt<span className="text-indigo-600 dark:text-indigo-400">Connect</span>
          </button>
          <h1 className="text-2xl font-bold mt-4 text-slate-900 dark:text-white">Welcome back</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Sign in to your student account</p>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5 text-slate-700 dark:text-slate-300">Email address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5 text-slate-700 dark:text-slate-300">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type={showPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Toggle password visibility"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Remember me
            </label>
            <button
              type="button"
              onClick={() => navigate('/forgot-password')}
              className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Sign in <ArrowRight className="w-4 h-4" /></>}
          </button>
        </form>

        {providers && (providers.google || providers.github || providers.telegram) && (
          <>
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white dark:bg-slate-900 px-3 text-slate-400">Or continue with</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {providers.google && (
                <button
                  type="button"
                  onClick={() => handleOAuth('google')}
                  className="flex-1 min-w-[100px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
                    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
                    <path fill="#FBBC05" d="M5.3 14.2A7.2 7.2 0 0 1 5 12c0-.8.1-1.5.3-2.2V6.7H1.3A12 12 0 0 0 0 12c0 1.9.5 3.8 1.3 5.3l4-3.1z" />
                    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0A12 12 0 0 0 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z" />
                  </svg>
                  Google
                </button>
              )}
              {providers.github && (
                <button
                  type="button"
                  onClick={() => handleOAuth('github')}
                  className="flex-1 min-w-[100px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition"
                >
                  <Github className="w-4 h-4" />
                  GitHub
                </button>
              )}
              {providers.telegram && (
                <button
                  type="button"
                  disabled={tgLoading}
                  onClick={handleTelegram}
                  className="flex-1 min-w-[100px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition disabled:opacity-60"
                >
                  {tgLoading ? <Loader2 className="w-4 h-4 animate-spin text-sky-500" /> : <Send className="w-4 h-4 text-sky-500" />}
                  Telegram
                </button>
              )}
            </div>
            {tgVisible && (
              <p className="mt-3 text-center text-xs text-slate-500">
                {tgLoading ? 'Authenticating with Telegram...' : 'Complete sign-in with the Telegram widget below:'}
              </p>
            )}
            <div id="tg-widget-slot" className="mt-2 w-full flex justify-center overflow-x-auto" />
          </>
        )}

        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Don&apos;t have an account?{' '}
          <button onClick={() => navigate('/register')} className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Create account
          </button>
        </p>

        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-4 text-xs text-slate-400">
          <button type="button" onClick={() => navigate('/about')} className="hover:text-indigo-600">About</button>
          <button type="button" onClick={() => navigate('/privacy')} className="hover:text-indigo-600">Privacy Policy</button>
          <button type="button" onClick={() => navigate('/terms')} className="hover:text-indigo-600">Terms</button>
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC<{
  onSuccess: () => void;
  navigate: (path: string) => void;
}> = ({ onSuccess, navigate }) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    email: '',
    mobileCountryCode: '+91',
    mobileNumber: '',
    dateOfBirth: '',
    avatarUrl: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    educationLevel: 'College Student',
    institutionId: '',
    schoolName: '',
    college: '',
    university: '',
    course: '',
    streamBranch: '',
    department: '',
    degree: 'B.Tech',
    academicYear: '2nd Year',
    semester: 'Semester 3',
    graduationYear: '',
    studentIdCard: '',
    country: 'India',
    state: 'Punjab',
    city: '',
    district: '',
    postalCode: '',
    address: '',
    preferredLanguage: 'English',
    skills: '',
    interests: '',
    bio: '',
    termsAccepted: false,
  });

  const [instQuery, setInstQuery] = useState('');
  const [instCategory, setInstCategory] = useState('all');
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [notListed, setNotListed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const strength = passwordStrength(form.password);
  const selectedCountry = COUNTRIES.find((c) => c.name === form.country) || COUNTRIES[0];

  useEffect(() => {
    const qs = new URLSearchParams({
      q: instQuery,
      category: instCategory,
      country: form.country,
      limit: '12',
    }).toString();
    apiFetch<{ institutions: any[] }>(`/api/community/institutions?${qs}`)
      .then((r) => setInstitutions(r.institutions))
      .catch(() => {});
  }, [instQuery, instCategory, form.country]);

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (form.fullName.trim().length < 2) return 'Please enter your full name (at least 2 characters).';
      if (!/^[a-zA-Z0-9_]{3,24}$/.test(form.username.trim())) {
        return 'Username must be 3-24 characters (letters, numbers, underscores).';
      }
      if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return 'Please enter a valid email address.';
      if (form.mobileNumber.trim() && !/^\d{6,15}$/.test(form.mobileNumber.trim())) {
        return 'Mobile number must be 6-15 digits.';
      }
      if (form.password.length < 8) return 'Password must be at least 8 characters.';
      if (form.password !== form.confirmPassword) return 'Passwords do not match.';
    }
    if (s === 2) {
      if (form.educationLevel === 'School Student') {
        if (!form.schoolName.trim()) return 'Please select or enter your school name.';
        if (!form.academicYear.trim()) return 'Please select your current class.';
      } else if (form.educationLevel === 'College Student' || form.educationLevel === 'University Student') {
        if (!form.college.trim() && !form.university.trim() && !form.institutionId) {
          return 'Please select or enter your college / university name.';
        }
        if (!form.course.trim()) return 'Please enter your course or degree.';
        if (!form.academicYear.trim()) return 'Please select your academic year.';
      }
    }
    if (s === 3) {
      if (!form.country.trim()) return 'Please select your country.';
      if (!form.state.trim()) return 'Please enter or select your state / province.';
      if (!form.city.trim()) return 'Please enter your city.';
      const pcErr = validateClientPostalCode(form.country, form.postalCode);
      if (pcErr) return pcErr;
    }
    return null;
  };

  const nextStep = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setStep((s) => Math.min(4, s + 1) as any);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.termsAccepted) {
      setError('You must accept the Terms and Conditions to create an account.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
          interests: form.interests.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      onSuccess();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const steps = ['Personal', 'Education', 'Location', 'Review'];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-8 bg-gradient-to-br from-slate-50 via-indigo-50/40 to-violet-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/40">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8">
        <div className="mb-6">
          <button onClick={() => navigate('/')} className="text-xl font-bold tracking-tight">
            Doubt<span className="text-indigo-600 dark:text-indigo-400">Connect</span>
          </button>
          <h1 className="text-2xl font-bold mt-2">Create your student account</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Complete the 4 steps below to join your peer learning community.</p>

          {/* Progress Indicator */}
          <div className="mt-5 grid grid-cols-4 gap-2">
            {steps.map((label, i) => {
              const num = i + 1;
              const active = step === num;
              const done = step > num;
              return (
                <div key={label} className="space-y-1.5">
                  <div className={`h-1.5 rounded-full transition-all ${done || active ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-800'}`} />
                  <p className={`text-xs font-semibold ${active ? 'text-indigo-600 dark:text-indigo-400' : done ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400'}`}>
                    {num}. {label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Full Name *</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    required
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Enter your full name"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Username *</label>
                <input
                  required
                  autoComplete="username"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="Choose a unique username"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium mb-1">Email Address *</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="Enter your academic or personal email"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium mb-1">Mobile Number (optional)</label>
                <div className="flex gap-2">
                  <select
                    value={form.mobileCountryCode}
                    onChange={(e) => setForm({ ...form, mobileCountryCode: e.target.value })}
                    className="w-32 px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.name} value={c.dial}>{c.dial} ({c.name.slice(0, 3).toUpperCase()})</option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    autoComplete="tel-national"
                    value={form.mobileNumber}
                    onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                    placeholder="Enter your mobile number"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Password *</label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Create a strong password"
                    className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-2.5 top-2.5 text-slate-400">
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {form.password && (
                  <div className="mt-1.5">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div className={`h-full transition-all ${strength.color}`} style={{ width: `${(strength.score + 1) * 20}%` }} />
                    </div>
                    <span className="text-xs text-slate-500">{strength.label}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Confirm Password *</label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                    placeholder="Re-enter your password"
                    className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                  <button type="button" onClick={() => setShowConfirmPw(!showConfirmPw)} className="absolute right-2.5 top-2.5 text-slate-400">
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-medium mb-1">Profile Picture URL (optional)</label>
                <input
                  type="url"
                  value={form.avatarUrl}
                  onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  Your email address and optional mobile number are kept private and are never shown to other students.
                </span>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Education Level *</label>
                  <select
                    value={form.educationLevel}
                    onChange={(e) => {
                      const lvl = e.target.value;
                      setForm({
                        ...form,
                        educationLevel: lvl,
                        academicYear: lvl === 'School Student' ? 'Class 12' : '2nd Year',
                      });
                      setInstCategory(lvl === 'School Student' ? 'school' : lvl === 'University Student' ? 'university' : 'all');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option>School Student</option>
                    <option>College Student</option>
                    <option>University Student</option>
                    <option>Graduate</option>
                    <option>Postgraduate</option>
                    <option>Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Platform Role *</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="student">Student (ask doubts & learn)</option>
                    <option value="helper">Peer Helper (help classmates & earn XP)</option>
                  </select>
                </div>
              </div>

              {/* Searchable Institution Directory */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-sm font-semibold flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-indigo-600" />
                    {form.educationLevel === 'School Student' ? 'Select Your School' : 'Institution Directory'}
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={notListed}
                      onChange={(e) => {
                        setNotListed(e.target.checked);
                        if (e.target.checked) setForm({ ...form, institutionId: '' });
                      }}
                    />
                    My institution is not listed
                  </label>
                </div>

                {!notListed ? (
                  <>
                    <div className="flex gap-2">
                      <input
                        value={instQuery}
                        onChange={(e) => setInstQuery(e.target.value)}
                        placeholder="Search verified schools, colleges, or universities..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                      <select
                        value={instCategory}
                        onChange={(e) => setInstCategory(e.target.value)}
                        className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="all">All Types</option>
                        <option value="school">School</option>
                        <option value="college">College</option>
                        <option value="university">University</option>
                      </select>
                    </div>
                    {institutions.length > 0 ? (
                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                        {institutions.map((inst) => (
                          <button
                            type="button"
                            key={inst.id}
                            onClick={() => {
                              setForm({
                                ...form,
                                institutionId: inst.id,
                                college: form.educationLevel === 'School Student' ? '' : inst.name,
                                schoolName: form.educationLevel === 'School Student' ? inst.name : '',
                                university: inst.university || inst.name,
                              });
                              setInstQuery(inst.name);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-indigo-50 dark:hover:bg-indigo-950/40 ${
                              form.institutionId === inst.id ? 'bg-indigo-50 dark:bg-indigo-950/60 font-semibold' : ''
                            }`}
                          >
                            <span>{inst.name}{inst.city ? ` · ${inst.city}` : ''}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] ${inst.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                              {inst.verified ? 'Verified' : 'Community'}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        No matching institution found. Tick &ldquo;My institution is not listed&rdquo; above to suggest yours.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Enter your institution name below. Suggested institutions are marked pending admin verification.
                  </p>
                )}

                {form.educationLevel === 'School Student' ? (
                  <div>
                    <label className="block text-xs font-medium mb-1">School Name *</label>
                    <input
                      value={form.schoolName}
                      onChange={(e) => setForm({ ...form, schoolName: e.target.value, institutionId: '' })}
                      placeholder="Enter your school name"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">College / University Name *</label>
                      <input
                        value={form.college}
                        onChange={(e) => setForm({ ...form, college: e.target.value, institutionId: '' })}
                        placeholder="Enter your college or university"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Affiliated University (optional)</label>
                      <input
                        value={form.university}
                        onChange={(e) => setForm({ ...form, university: e.target.value })}
                        placeholder="e.g. AKTU / Delhi University"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {form.educationLevel === 'School Student' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Current Class *</label>
                    <select
                      value={form.academicYear}
                      onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    >
                      {['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Stream</label>
                    <input
                      value={form.streamBranch}
                      onChange={(e) => setForm({ ...form, streamBranch: e.target.value })}
                      placeholder="Science / Commerce / Arts"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Graduation Year</label>
                    <input
                      value={form.graduationYear}
                      onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                      placeholder="e.g. 2027"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Course / Degree *</label>
                    <input
                      value={form.course}
                      onChange={(e) => setForm({ ...form, course: e.target.value, degree: e.target.value })}
                      placeholder="e.g. B.Tech CSE, B.Sc Physics, MBA"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Stream / Branch</label>
                    <input
                      value={form.streamBranch}
                      onChange={(e) => setForm({ ...form, streamBranch: e.target.value })}
                      placeholder="e.g. Computer Science, AI & ML"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Department</label>
                    <input
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      placeholder="e.g. School of Computer Science"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium mb-1">Academic Year *</label>
                      <select
                        value={form.academicYear}
                        onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      >
                        <option>1st Year</option>
                        <option>2nd Year</option>
                        <option>3rd Year</option>
                        <option>4th Year</option>
                        <option>Graduated</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Semester</label>
                      <select
                        value={form.semester}
                        onChange={(e) => setForm({ ...form, semester: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                          <option key={s}>Semester {s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Graduation Year</label>
                    <input
                      value={form.graduationYear}
                      onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                      placeholder="e.g. 2028"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Country *</label>
                  <select
                    value={form.country}
                    onChange={(e) => {
                      const cName = e.target.value;
                      const found = COUNTRIES.find((c) => c.name === cName);
                      setForm({
                        ...form,
                        country: cName,
                        state: found?.states[0] || '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.name} value={c.name}>{c.name}</option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">State / Province *</label>
                  {selectedCountry && form.country !== 'Other' ? (
                    <select
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    >
                      {selectedCountry.states.map((st) => (
                        <option key={st}>{st}</option>
                      ))}
                      <option value="Other">Other</option>
                    </select>
                  ) : (
                    <input
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      placeholder="Enter state or province"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">City *</label>
                  <input
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Enter your city"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">District</label>
                  <input
                    value={form.district}
                    onChange={(e) => setForm({ ...form, district: e.target.value })}
                    placeholder="Enter your district"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">{selectedCountry?.postalLabel || 'Postal / ZIP Code'} *</label>
                  <input
                    autoComplete="postal-code"
                    value={form.postalCode}
                    onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                    placeholder={selectedCountry?.postalPlaceholder || 'Enter postal code'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                We only use general city/state and institution details to match you with campus peers — no street address is collected.
              </p>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Preferred Language</label>
                  <input
                    value={form.preferredLanguage}
                    onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                    placeholder="e.g. English, Hindi"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Skills (comma-separated)</label>
                  <input
                    value={form.skills}
                    onChange={(e) => setForm({ ...form, skills: e.target.value })}
                    placeholder="e.g. C++, Python, Binary Search"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium mb-1">Areas of Interest</label>
                  <input
                    value={form.interests}
                    onChange={(e) => setForm({ ...form, interests: e.target.value })}
                    placeholder="e.g. Competitive Programming, Web Dev, Machine Learning"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium mb-1">Short Bio</label>
                  <textarea
                    rows={2}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    placeholder="Tell classmates what you are studying or can help with..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">Personal</span>
                  <button type="button" onClick={() => setStep(1)} className="text-xs text-indigo-600 hover:underline">Edit</button>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{form.fullName} (@{form.username}) · {form.email}</p>
                {form.mobileNumber && <p className="text-xs text-slate-500">{form.mobileCountryCode} {form.mobileNumber}</p>}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">Education</span>
                  <button type="button" onClick={() => setStep(2)} className="text-xs text-indigo-600 hover:underline">Edit</button>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  {form.educationLevel} · {form.educationLevel === 'School Student' ? form.schoolName : form.college || form.university}
                </p>
                <p className="text-xs text-slate-500">{form.course ? `${form.course} · ` : ''}{form.academicYear} · Role: {form.role}</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold">Location & Profile</span>
                  <button type="button" onClick={() => setStep(3)} className="text-xs text-indigo-600 hover:underline">Edit</button>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{form.city}, {form.state}, {form.country} — {form.postalCode}</p>
              </div>

              <label className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.termsAccepted}
                  onChange={(e) => setForm({ ...form, termsAccepted: e.target.checked })}
                  className="mt-1 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  I accept the{' '}
                  <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 underline">
                    Terms and Conditions
                  </a>{' '}
                  and{' '}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-indigo-600 dark:text-indigo-400 underline">
                    Privacy Policy
                  </a>
                </span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => { setError(''); setStep((s) => Math.max(1, s - 1) as any); }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                ← Back
              </button>
            ) : (
              <span />
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={nextStep}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-2"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-2 disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Account'}
              </button>
            )}
          </div>
        </form>

        <p className="mt-5 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <button onClick={() => navigate('/login')} className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
};

export const VerifyEmailPage: React.FC<{
  email: string;
  onVerified: () => void;
}> = ({ email, onVerified }) => {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [cooldown, setCooldown] = useState(60);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (token) {
      apiFetch('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) })
        .then(() => onVerified())
        .catch((e: any) => setErr(e.message));
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ email, code }) });
      onVerified();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const resend = async () => {
    if (cooldown > 0 || sending) return;
    setErr('');
    setMsg('');
    setSending(true);
    try {
      const res = await apiFetch<any>('/api/auth/resend-verification', { method: 'POST' });
      setMsg(res.mailMessage || 'Verification OTP sent.');
      setCooldown(res.cooldownSeconds || 60);
    } catch (e: any) {
      setErr(e.message);
      if (typeof e.retryAfter === 'number') setCooldown(e.retryAfter);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-8">
        <ShieldCheck className="w-10 h-10 text-indigo-600 mb-3" />
        <h1 className="text-2xl font-bold">Verify your email</h1>
        <p className="text-sm text-slate-500 mt-1">
          Enter the 6-digit OTP sent to <strong>{email}</strong> (expires in 5 minutes).
        </p>
        {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
        {msg && <p className="mt-3 text-sm text-emerald-600">{msg}</p>}
        <form onSubmit={verify} className="mt-4 space-y-3">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit OTP"
            maxLength={6}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center tracking-widest text-lg font-mono"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm">
            Verify Email
          </button>
        </form>
        <button
          type="button"
          disabled={cooldown > 0 || sending}
          onClick={resend}
          className="mt-4 w-full py-2 text-sm text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50 disabled:no-underline"
        >
          {sending ? 'Sending OTP...' : cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
        </button>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC<{ navigate: (path: string) => void }> = ({ navigate }) => {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (token) setStep('reset');
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (cooldown > 0 || sending) return;
    setErr('');
    setSending(true);
    try {
      const res = await apiFetch<any>('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
      setMsg(res.message);
      setCooldown(res.cooldownSeconds || 60);
      setStep('reset');
    } catch (e: any) {
      setErr(e.message);
      if (typeof e.retryAfter === 'number') setCooldown(e.retryAfter);
    } finally {
      setSending(false);
    }
  };

  const resetPw = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const token = new URLSearchParams(window.location.search).get('token');
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(token ? { token, newPassword } : { email, code, newPassword }),
      });
      setStep('done');
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-8">
        <h1 className="text-2xl font-bold">Account recovery</h1>
        {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
        {msg && <p className="mt-3 text-sm text-indigo-600 dark:text-indigo-400">{msg}</p>}

        {step === 'request' && (
          <form onSubmit={sendCode} className="mt-4 space-y-4">
            <p className="text-sm text-slate-500">Enter your registered email address to receive a single-use reset OTP (valid for 5 minutes).</p>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button type="submit" disabled={sending || cooldown > 0} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm disabled:opacity-50">
              {sending ? 'Sending OTP...' : cooldown > 0 ? `Send OTP in ${cooldown}s` : 'Send reset OTP'}
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={resetPw} className="mt-4 space-y-3">
            <input
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="6-digit reset OTP"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (8+ chars)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm">
              Reset password
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || sending}
              onClick={() => sendCode()}
              className="w-full text-xs text-indigo-600 hover:underline disabled:opacity-50 disabled:no-underline"
            >
              {sending ? 'Sending OTP...' : cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-2 text-emerald-600 font-medium">
              <CheckCircle2 className="w-5 h-5" /> Password reset successfully!
            </div>
            <button onClick={() => navigate('/login')} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm">
              Back to Login
            </button>
          </div>
        )}

        <button onClick={() => navigate('/login')} className="mt-5 text-sm text-slate-500 hover:underline">
          ← Back to login
        </button>
      </div>
    </div>
  );
};
