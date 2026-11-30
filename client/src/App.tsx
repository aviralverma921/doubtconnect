import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Users,
  Building2,
  Sparkles,
  Brain,
  BookOpen,
  MessageSquare,
  Bell,
  User as UserIcon,
  Settings,
  LogOut,
  Sun,
  Moon,
  Flame,
  Trophy,
  Award,
  Menu,
  X,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch, Gamification, User, UserProfile } from './api';
import { ForgotPasswordPage, LoginPage, RegisterPage, VerifyEmailPage } from './components/AuthPages';
import { CommunityPage } from './components/CommunityPage';
import { BrainGymPage } from './components/BrainGymPage';
import { AiBuddyPage, AskDoubtPage, DoubtsListAndDetailPage } from './components/DoubtConnectPages';
import { AchievementsAndLeaderboardsPage } from './components/GamificationPages';
import { AboutPage, PrivacyPolicyPage, TermsPage } from './components/LegalPages';
import { MessagesPage, MyLearningPage, NotificationsPage, ProfileAndSettingsPage } from './components/LearningAndSettingsPages';

type Route =
  | '/'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/reset-password'
  | '/verify-email'
  | '/privacy'
  | '/terms'
  | '/about'
  | '/dashboard'
  | '/ask'
  | '/helpers'
  | '/community'
  | '/ai-buddy'
  | '/brain-gym'
  | '/learning'
  | '/messages'
  | '/notifications'
  | '/profile'
  | '/settings'
  | '/achievements';

export function App() {
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [gamification, setGamification] = useState<Gamification | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [dark, setDark] = useState(() => localStorage.getItem('dc_theme') === 'dark');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedDoubtId, setSelectedDoubtId] = useState<string | null>(null);
  const [unlockedToast, setUnlockedToast] = useState<any | null>(null);
  const [lastWsMessage, setLastWsMessage] = useState<any>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('dc_theme', dark ? 'dark' : 'light');
  }, [dark]);

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
    setRoute(path);
    setMobileOpen(false);
  };

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadMe = async () => {
    try {
      const res = await apiFetch<{ user: User | null; profile?: UserProfile; gamification?: Gamification; unreadNotifications?: number }>('/api/auth/me');
      setUser(res.user);
      setProfile(res.profile || null);
      setGamification(res.gamification || null);
      setUnread(res.unreadNotifications || 0);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.event === 'notification') setUnread((u) => u + 1);
        if (msg.event === 'badge_unlocked') {
          setUnlockedToast(msg.data.badge);
          loadMe();
        }
        if (msg.event === 'chat_message') setLastWsMessage(msg.data);
      } catch {}
    };
    return () => ws.close();
  }, [user?.id]);

  const handleBadges = (badges: any[]) => {
    if (badges.length > 0) {
      setUnlockedToast(badges[0]);
      loadMe();
    }
  };

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    navigate('/');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Public legal & info routes
  if (route === '/privacy') {
    return <PrivacyPolicyPage navigate={navigate} />;
  }
  if (route === '/terms') {
    return <TermsPage navigate={navigate} />;
  }
  if (route === '/about') {
    return <AboutPage navigate={navigate} />;
  }

  // Public auth routes
  if (route === '/login') {
    return <LoginPage onSuccess={() => { loadMe(); navigate('/dashboard'); }} navigate={navigate} />;
  }
  if (route === '/register') {
    return <RegisterPage onSuccess={() => { loadMe(); navigate('/verify-email'); }} navigate={navigate} />;
  }
  if (route === '/forgot-password' || route === '/reset-password') {
    return <ForgotPasswordPage navigate={navigate} />;
  }
  if (route === '/verify-email' && user) {
    return <VerifyEmailPage email={user.email || ''} onVerified={() => { loadMe(); navigate('/dashboard'); }} />;
  }

  // Guest Landing Page
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <header className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <span className="text-2xl font-bold tracking-tight">Doubt<span className="text-indigo-600">Connect</span></span>
          <div className="flex items-center gap-3">
            <button onClick={() => setDark(!dark)} className="p-2 rounded-xl border border-slate-200 dark:border-slate-800">
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button onClick={() => window.location.assign('/login')} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold">
              Log in
            </button>
            <button onClick={() => navigate('/register')} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
              Get Started
            </button>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="inline-block px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-semibold uppercase tracking-wider">
              P23 · Stuck at Question Three
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight">
              Solve doubts with <span className="text-indigo-600 dark:text-indigo-400">your college peers</span>, AI Study Buddy & Brain Gym.
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-400">
              Connect with classmates who master the exact topic, get guided hints without spoilers, and earn XP, reputation, and rare badges.
            </p>
            <div className="flex flex-wrap gap-3">
              <button onClick={() => navigate('/register')} className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-2">
                Create Student Account <ArrowRight className="w-4 h-4" />
              </button>
              <button onClick={() => window.location.assign('/login')} className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
                Sign in
              </button>
            </div>
          </div>
          <div className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl bg-white dark:bg-slate-900 p-4">
            <img src="/why-it-exists.jpg" alt="Students collaborating on DoubtConnect" className="w-full rounded-2xl object-cover" />
          </div>
        </main>

        <footer className="max-w-6xl mx-auto px-6 py-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <span>© {new Date().getFullYear()} DoubtConnect · Student Peer-Learning Platform</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('/about')} className="hover:text-indigo-600 dark:hover:text-indigo-400">
              About
            </button>
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Terms & Conditions
            </button>
          </div>
        </footer>
      </div>
    );
  }

  // 12-item Sidebar Navigation
  const navItems: { id: Route; label: string; icon: any; badge?: number }[] = [
    { id: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: '/ask', label: 'Ask a Doubt', icon: PlusCircle },
    { id: '/helpers', label: 'Find Helpers', icon: Users },
    { id: '/community', label: 'College Community', icon: Building2 },
    { id: '/ai-buddy', label: 'AI Study Buddy', icon: Sparkles },
    { id: '/brain-gym', label: 'Brain Gym', icon: Brain },
    { id: '/learning', label: 'My Learning', icon: BookOpen },
    { id: '/messages', label: 'Messages', icon: MessageSquare },
    { id: '/notifications', label: 'Notifications', icon: Bell, badge: unread },
    { id: '/achievements', label: 'Achievements', icon: Trophy },
    { id: '/profile', label: 'Profile', icon: UserIcon },
    { id: '/settings', label: 'Settings', icon: Settings },
  ];

  const currentPath = (route === '/' ? '/dashboard' : route) as Route;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform lg:static lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <span className="text-xl font-bold tracking-tight">Doubt<span className="text-indigo-600">Connect</span></span>
          <button onClick={() => setMobileOpen(false)} className="lg:hidden p-1"><X className="w-5 h-5" /></button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { setSelectedDoubtId(null); navigate(item.id); }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                  active ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5"><Icon className="w-4 h-4" /> {item.label}</span>
                {item.badge ? <span className="px-2 py-0.5 text-xs rounded-full bg-rose-500 text-white">{item.badge}</span> : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
          <button onClick={() => setDark(!dark)} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />} {dark ? 'Light Mode' : 'Dark Mode'}
          </button>
          <button onClick={logout} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <button onClick={() => setMobileOpen(true)} className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold">DoubtConnect</span>
          <span className="text-xs font-semibold text-indigo-600">{gamification?.xp || 0} XP</span>
        </header>

        {!user.email_verified && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 px-6 py-2.5 flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
            <span className="flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> Please verify your email address to unlock full platform features.</span>
            <button onClick={() => navigate('/verify-email')} className="font-semibold underline">Verify Now</button>
          </div>
        )}

        {user.email_verified === 1 && !profile?.college_name && !profile?.school_name && !profile?.course && currentPath !== '/profile' && (
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-200 dark:border-indigo-800 px-6 py-2.5 flex items-center justify-between text-xs text-indigo-800 dark:text-indigo-300">
            <span>Complete your academic profile (college, course &amp; skills) to connect with classmates and peer helpers.</span>
            <button onClick={() => navigate('/profile')} className="font-semibold underline shrink-0 ml-3">Complete Profile</button>
          </div>
        )}

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {currentPath === '/dashboard' && (
            <DashboardHome user={user} profile={profile} gamification={gamification} navigate={navigate} />
          )}
          {currentPath === '/ask' && <AskDoubtPage onPosted={(id) => { setSelectedDoubtId(id); navigate('/helpers'); }} />}
          {currentPath === '/helpers' && (
            <DoubtsListAndDetailPage user={user} selectedDoubtId={selectedDoubtId} onSelectDoubt={setSelectedDoubtId} onBadgesUnlocked={handleBadges} lastWsMessage={lastWsMessage} />
          )}
          {currentPath === '/community' && <CommunityPage />}
          {currentPath === '/ai-buddy' && <AiBuddyPage onBadgesUnlocked={handleBadges} />}
          {currentPath === '/brain-gym' && <BrainGymPage onBadgesUnlocked={handleBadges} />}
          {currentPath === '/learning' && <MyLearningPage onBadgesUnlocked={handleBadges} />}
          {currentPath === '/messages' && <MessagesPage user={user} />}
          {currentPath === '/notifications' && <NotificationsPage onRead={() => setUnread(0)} />}
          {currentPath === '/achievements' && <AchievementsAndLeaderboardsPage />}
          {currentPath === '/profile' && <ProfileAndSettingsPage mode="profile" user={user} profile={profile} gamification={gamification} onUpdated={loadMe} />}
          {currentPath === '/settings' && <ProfileAndSettingsPage mode="settings" user={user} profile={profile} gamification={gamification} onUpdated={loadMe} />}
        </main>
      </div>

      {/* Animated Achievement Notification Toast */}
      {unlockedToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-white dark:bg-slate-900 border-2 border-amber-400 rounded-2xl shadow-2xl p-4 animate-badge-pop flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600">
            <Award className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600">Achievement Unlocked!</p>
            <p className="font-bold text-sm">{unlockedToast.name}</p>
            <p className="text-xs text-slate-500 mt-0.5">{unlockedToast.description} (+{unlockedToast.xp_reward} XP)</p>
          </div>
          <button onClick={() => setUnlockedToast(null)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}

const DashboardHome: React.FC<{
  user: User;
  profile: UserProfile | null;
  gamification: Gamification | null;
  navigate: (p: string) => void;
}> = ({ user, profile, gamification, navigate }) => {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 text-white p-7 flex flex-wrap items-center justify-between gap-4 shadow-lg">
        <div>
          <p className="text-xs uppercase tracking-wider opacity-80">Level {gamification?.level || 1} · {gamification?.title || 'Curious Learner'}</p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Welcome back, {user.full_name.split(' ')[0]}!</h1>
          <p className="text-sm opacity-85 mt-1">{profile?.college_name || 'Set your college in Profile'} · {profile?.course || 'Student'}</p>
        </div>
        <div className="flex gap-2.5">
          <button onClick={() => navigate('/ask')} className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-semibold text-sm">
            + Ask a Doubt
          </button>
          <button onClick={() => navigate('/brain-gym')} className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm">
            Play Brain Gym
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">XP Points</p>
          <p className="text-2xl font-bold mt-1">{gamification?.xp || 0}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Reputation</p>
          <p className="text-2xl font-bold mt-1">{gamification?.reputation || 0}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1"><Flame className="w-3.5 h-3.5 text-orange-500" /> Daily Streak</p>
          <p className="text-2xl font-bold mt-1">{gamification?.streak_days || 0} days</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Doubts Solved</p>
          <p className="text-2xl font-bold mt-1">{gamification?.doubts_solved || 0}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button onClick={() => navigate('/community')} className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 transition">
          <Building2 className="w-6 h-6 text-indigo-600 mb-2" />
          <h3 className="font-bold">College Community</h3>
          <p className="text-xs text-slate-500 mt-1">Discover classmates and subject helpers from your campus.</p>
        </button>
        <button onClick={() => navigate('/ai-buddy')} className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 transition">
          <Sparkles className="w-6 h-6 text-violet-600 mb-2" />
          <h3 className="font-bold">AI Study Buddy</h3>
          <p className="text-xs text-slate-500 mt-1">Get hints, step-by-step guidance, and exam prep.</p>
        </button>
        <button onClick={() => navigate('/achievements')} className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 transition">
          <Trophy className="w-6 h-6 text-amber-500 mb-2" />
          <h3 className="font-bold">Badges & Leaderboards</h3>
          <p className="text-xs text-slate-500 mt-1">Track achievements, Student of the Week, and College Cup.</p>
        </button>
      </div>
    </div>
  );
};

export default App;
