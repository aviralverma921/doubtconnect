import React, { Suspense, lazy, useEffect, useState } from 'react';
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
  FileSearch,
  ClipboardCheck,
  Compass,
} from 'lucide-react';
import { apiFetch, Gamification, User, UserProfile } from './api';
import type { TourStatus, WhatsNewConfig } from './components/ProductTour';
import { DoubtConnectLoader, PageTransition, SkeletonCard, SkeletonList } from './components/MotionPrimitives';

const ForgotPasswordPage = lazy(() => import('./components/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const LoginPage = lazy(() => import('./components/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./components/AuthPages').then((m) => ({ default: m.RegisterPage })));
const CommunityPage = lazy(() => import('./components/CommunityPage').then((m) => ({ default: m.CommunityPage })));
const BrainGymPage = lazy(() => import('./components/BrainGymPage').then((m) => ({ default: m.BrainGymPage })));
const CampusIntelPage = lazy(() => import('./components/CampusIntelPage').then((m) => ({ default: m.CampusIntelPage })));
const QuizzesPage = lazy(() => import('./components/QuizzesPage').then((m) => ({ default: m.QuizzesPage })));
const AiBuddyPage = lazy(() => import('./components/DoubtConnectPages').then((m) => ({ default: m.AiBuddyPage })));
const AskDoubtPage = lazy(() => import('./components/DoubtConnectPages').then((m) => ({ default: m.AskDoubtPage })));
const DoubtsListAndDetailPage = lazy(() => import('./components/DoubtConnectPages').then((m) => ({ default: m.DoubtsListAndDetailPage })));
const AchievementsAndLeaderboardsPage = lazy(() => import('./components/GamificationPages').then((m) => ({ default: m.AchievementsAndLeaderboardsPage })));
const AboutPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.AboutPage })));
const PrivacyPolicyPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('./components/LegalPages').then((m) => ({ default: m.TermsPage })));
const MessagesPage = lazy(() => import('./components/LearningAndSettingsPages').then((m) => ({ default: m.MessagesPage })));
const MyLearningPage = lazy(() => import('./components/LearningAndSettingsPages').then((m) => ({ default: m.MyLearningPage })));
const NotificationsPage = lazy(() => import('./components/LearningAndSettingsPages').then((m) => ({ default: m.NotificationsPage })));
const ProfileAndSettingsPage = lazy(() => import('./components/LearningAndSettingsPages').then((m) => ({ default: m.ProfileAndSettingsPage })));
const LandingPage = lazy(() => import('./components/LandingPage').then((m) => ({ default: m.LandingPage })));
const ProductTour = lazy(() => import('./components/ProductTour').then((m) => ({ default: m.ProductTour })));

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
  | '/campus-intel'
  | '/quizzes'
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
  const [lastWsDirect, setLastWsDirect] = useState<any>(null);
  const [lastWsNotif, setLastWsNotif] = useState<any>(null);
  const [activeChatPeerId, setActiveChatPeerId] = useState<string | null>(null);
  const [tourStatus, setTourStatus] = useState<TourStatus | null>(null);
  const [whatsNewConfig, setWhatsNewConfig] = useState<WhatsNewConfig | null>(null);
  const [activeTour, setActiveTour] = useState<'onboarding' | 'whats_new' | null>(null);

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
      const res = await apiFetch<{
        user: User | null;
        profile?: UserProfile;
        gamification?: Gamification;
        unreadNotifications?: number;
        releaseLogout?: boolean;
        tour?: TourStatus | null;
        whatsNew?: WhatsNewConfig | null;
      }>('/api/auth/me');
      setUser(res.user);
      setProfile(res.profile || null);
      setGamification(res.gamification || null);
      setUnread(res.unreadNotifications || 0);
      setTourStatus(res.tour || null);
      setWhatsNewConfig(res.whatsNew || null);
      if (res.user && res.tour) {
        if (!res.tour.onboarding_completed && !res.tour.onboarding_skipped) {
          setActiveTour('onboarding');
        } else if (res.whatsNew?.version && res.tour.last_seen_whats_new_version !== res.whatsNew.version) {
          setActiveTour('whats_new');
        }
      } else if (!res.user) {
        setActiveTour(null);
      }
      if (res.releaseLogout && !window.location.pathname.startsWith('/login')) {
        navigate('/login?reason=release_updated');
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMe();
    const onReleaseLogout = () => {
      setUser(null);
      if (!window.location.pathname.startsWith('/login')) {
        navigate('/login?reason=release_updated');
      }
    };
    window.addEventListener('dc:release-logout', onReleaseLogout);
    return () => window.removeEventListener('dc:release-logout', onReleaseLogout);
  }, []);

  useEffect(() => {
    if (!user) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.event === 'notification') {
          setUnread(typeof msg.data?.unreadCount === 'number' ? msg.data.unreadCount : (u) => u + 1);
          setLastWsNotif(msg.data);
        }
        if (msg.event === 'notifications_updated' && typeof msg.data?.unreadCount === 'number') {
          setUnread(msg.data.unreadCount);
        }
        if (msg.event === 'badge_unlocked') {
          setUnlockedToast(msg.data.badge);
          loadMe();
        }
        if (msg.event === 'chat_message') setLastWsMessage(msg.data);
        if (msg.event === 'direct_message') setLastWsDirect(msg.data);
      } catch {}
    };
    ws.onclose = (ev) => {
      if (ev.reason === 'RELEASE_UPDATED') {
        setUser(null);
        navigate('/login?reason=release_updated');
      }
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
    return <DoubtConnectLoader label="Loading your DoubtConnect workspace..." />;
  }

  // Public auth routes
  const currentPathOnly = route.split('?')[0];
  if (currentPathOnly === '/privacy') {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <PrivacyPolicyPage navigate={navigate} />
      </Suspense>
    );
  }
  if (currentPathOnly === '/terms') {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <TermsPage navigate={navigate} />
      </Suspense>
    );
  }
  if (currentPathOnly === '/about') {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <AboutPage navigate={navigate} />
      </Suspense>
    );
  }
  if (currentPathOnly === '/login') {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <LoginPage onSuccess={() => { loadMe(); navigate('/dashboard'); }} navigate={navigate} />
      </Suspense>
    );
  }
  if (currentPathOnly === '/register') {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <RegisterPage onSuccess={() => { loadMe(); navigate('/dashboard'); }} navigate={navigate} />
      </Suspense>
    );
  }
  if (currentPathOnly === '/forgot-password' || currentPathOnly === '/reset-password') {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <ForgotPasswordPage navigate={navigate} />
      </Suspense>
    );
  }

  // Guest Landing Page
  if (!user) {
    return (
      <Suspense fallback={<DoubtConnectLoader />}>
        <LandingPage dark={dark} setDark={setDark} navigate={navigate} />
      </Suspense>
    );
  }

  // 12-item Sidebar Navigation
  const navItems: { id: Route; label: string; icon: any; badge?: number }[] = [
    { id: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: '/ask', label: 'Ask a Doubt', icon: PlusCircle },
    { id: '/helpers', label: 'Find Helpers', icon: Users },
    { id: '/community', label: 'College Community', icon: Building2 },
    { id: '/ai-buddy', label: 'AI Study Buddy', icon: Sparkles },
    { id: '/campus-intel', label: 'Campus Intel', icon: FileSearch },
    { id: '/quizzes', label: 'Quizzes & Tests', icon: ClipboardCheck },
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
                data-tour={`nav-${item.id.slice(1)}`}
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
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              setActiveTour('onboarding');
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Compass className="w-4 h-4" /> Product Tour
          </button>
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

        {!profile?.college_name && !profile?.school_name && !profile?.course && currentPath !== '/profile' && (
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-200 dark:border-indigo-800 px-6 py-2.5 flex items-center justify-between text-xs text-indigo-800 dark:text-indigo-300">
            <span>Complete your academic profile (college, course &amp; skills) to connect with classmates and peer helpers.</span>
            <button onClick={() => navigate('/profile')} className="font-semibold underline shrink-0 ml-3">Complete Profile</button>
          </div>
        )}

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          <PageTransition routeKey={currentPath}>
          <Suspense fallback={<SkeletonList count={3} />}>
          {currentPath === '/dashboard' && (
            <DashboardHome
              user={user}
              profile={profile}
              gamification={gamification}
              unreadNotifs={unread}
              navigate={navigate}
              onOpenDoubt={(id) => {
                setSelectedDoubtId(id);
                navigate('/helpers');
              }}
            />
          )}
          {currentPath === '/ask' && <AskDoubtPage onPosted={(id) => { setSelectedDoubtId(id); navigate('/helpers'); }} />}
          {currentPath === '/helpers' && (
            <DoubtsListAndDetailPage user={user} selectedDoubtId={selectedDoubtId} onSelectDoubt={setSelectedDoubtId} onBadgesUnlocked={handleBadges} lastWsMessage={lastWsMessage} />
          )}
          {currentPath === '/community' && (
            <CommunityPage
              myCollege={profile?.college_name || profile?.university_name || profile?.school_name || ''}
            />
          )}
          {currentPath === '/ai-buddy' && <AiBuddyPage onBadgesUnlocked={handleBadges} />}
          {currentPath === '/campus-intel' && <CampusIntelPage />}
          {currentPath === '/quizzes' && <QuizzesPage />}
          {currentPath === '/brain-gym' && <BrainGymPage onBadgesUnlocked={handleBadges} />}
          {currentPath === '/learning' && <MyLearningPage onBadgesUnlocked={handleBadges} />}
          {currentPath === '/messages' && (
            <MessagesPage
              user={user}
              initialPeerId={activeChatPeerId}
              lastWsDirect={lastWsDirect}
              onInboxChanged={loadMe}
            />
          )}
          {currentPath === '/notifications' && (
            <NotificationsPage
              onRead={loadMe}
              lastWsNotification={lastWsNotif}
              onOpenChat={(peerId) => {
                setActiveChatPeerId(peerId);
                navigate('/messages');
              }}
            />
          )}
          {currentPath === '/achievements' && <AchievementsAndLeaderboardsPage />}
          {currentPath === '/profile' && <ProfileAndSettingsPage mode="profile" user={user} profile={profile} gamification={gamification} onUpdated={loadMe} />}
          {currentPath === '/settings' && <ProfileAndSettingsPage mode="settings" user={user} profile={profile} gamification={gamification} onUpdated={loadMe} />}
          </Suspense>
          </PageTransition>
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

      {/* Interactive Product Tour (Onboarding or What's New) */}
      {activeTour && (
        <Suspense fallback={null}>
        <ProductTour
          mode={activeTour}
          whatsNew={whatsNewConfig}
          initialStep={activeTour === 'onboarding' ? (tourStatus?.onboarding_step || 0) : 0}
          currentPath={currentPath}
          navigate={navigate}
          onStepChange={(stepIdx) => {
            if (activeTour === 'onboarding') {
              apiFetch('/api/learning/tour', {
                method: 'POST',
                body: JSON.stringify({ action: 'step_onboarding', step: stepIdx }),
              }).catch(() => {});
            }
          }}
          onComplete={() => {
            const action = activeTour === 'onboarding' ? 'complete_onboarding' : 'complete_whats_new';
            setActiveTour(null);
            apiFetch<{ tour: TourStatus }>('/api/learning/tour', {
              method: 'POST',
              body: JSON.stringify({ action, version: whatsNewConfig?.version }),
            })
              .then((r) => setTourStatus(r.tour))
              .catch(() => {});
          }}
          onSkip={() => {
            const action = activeTour === 'onboarding' ? 'skip_onboarding' : 'skip_whats_new';
            setActiveTour(null);
            apiFetch<{ tour: TourStatus }>('/api/learning/tour', {
              method: 'POST',
              body: JSON.stringify({ action, version: whatsNewConfig?.version }),
            })
              .then((r) => setTourStatus(r.tour))
              .catch(() => {});
          }}
        />
        </Suspense>
      )}
    </div>
  );
}

const DashboardHome: React.FC<{
  user: User;
  profile: UserProfile | null;
  gamification: Gamification | null;
  unreadNotifs: number;
  navigate: (p: string) => void;
  onOpenDoubt: (id: string) => void;
}> = ({ user, profile, gamification, unreadNotifs, navigate, onOpenDoubt }) => {
  const [loadingData, setLoadingData] = useState(true);
  const [recentDoubts, setRecentDoubts] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [badges, setBadges] = useState<any[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setLoadingData(true);
      const [doubtsRes, quizzesRes, notifsRes, badgesRes, inboxRes] = await Promise.allSettled([
        apiFetch<{ doubts: any[] }>('/api/doubts'),
        apiFetch<{ quizzes: any[] }>('/api/quizzes'),
        apiFetch<{ notifications: any[] }>('/api/learning/notifications?limit=4'),
        apiFetch<{ badges?: any[]; unlocked?: any[] }>('/api/gamification/badges'),
        apiFetch<{ conversations?: any[] }>('/api/doubts/direct/inbox'),
      ]);
      if (!active) return;
      if (doubtsRes.status === 'fulfilled') setRecentDoubts(doubtsRes.value.doubts || []);
      if (quizzesRes.status === 'fulfilled') setQuizzes(quizzesRes.value.quizzes || []);
      if (notifsRes.status === 'fulfilled') setNotifications(notifsRes.value.notifications || []);
      if (badgesRes.status === 'fulfilled') {
        const list = badgesRes.value.unlocked || (badgesRes.value.badges || []).filter((b: any) => b.unlocked);
        setBadges(list.slice(0, 3));
      }
      if (inboxRes.status === 'fulfilled') {
        const convos = inboxRes.value.conversations || [];
        const totalUnread = convos.reduce((sum: number, c: any) => sum + Number(c.unread_count || 0), 0);
        setUnreadMessages(totalUnread);
      }
      setLoadingData(false);
    };
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const xp = gamification?.xp || 0;
  const level = gamification?.level || 1;
  const levelProgress = Math.min(100, xp % 100);
  const openDoubts = recentDoubts.filter((d) => d.status !== 'resolved');

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 text-white p-7 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <p className="text-xs uppercase tracking-wider opacity-85 font-semibold">
            Level {level} · {gamification?.title || 'Curious Learner'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Welcome back, {user.full_name.split(' ')[0]}!</h1>
          <p className="text-sm opacity-90 mt-1">
            {profile?.college_name || 'Set your college in Profile'} · {profile?.course || 'Student'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/ask')}
            className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-semibold text-sm transition"
          >
            + Ask a Doubt
          </button>
          <button
            type="button"
            onClick={() => navigate('/ai-buddy')}
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
          >
            AI Study Buddy
          </button>
          <button
            type="button"
            onClick={() => navigate('/campus-intel')}
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
          >
            Campus Intel
          </button>
        </div>
      </div>

      {/* Key Metrics & Learning Activity */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
          <p className="text-xs text-slate-500">XP &amp; Level Progress</p>
          <p className="text-2xl font-bold">{xp} XP</p>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${levelProgress}%` }} />
          </div>
          <p className="text-[11px] text-slate-400">{100 - levelProgress} XP to Level {level + 1}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Reputation &amp; Solved</p>
          <p className="text-2xl font-bold mt-1">{gamification?.reputation || 0}</p>
          <p className="text-[11px] text-slate-400 mt-1">{gamification?.doubts_solved || 0} doubts solved</p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/messages')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 rounded-2xl p-4 transition"
        >
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5 text-indigo-500" /> Unread Messages
          </p>
          <p className="text-2xl font-bold mt-1">{unreadMessages}</p>
          <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-1">Open direct inbox →</p>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-orange-500" /> Daily Streak
          </p>
          <p className="text-2xl font-bold mt-1">{gamification?.streak_days || 0} days</p>
          <p className="text-[11px] text-slate-400 mt-1">{unreadNotifs} unread notifications</p>
        </div>
      </div>

      {/* Real-Data Grid: Pending Doubts, Quizzes, Notifications */}
      {loadingData ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Open / Pending Doubts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600" /> Open Doubts ({openDoubts.length})
                </h2>
                <button type="button" onClick={() => navigate('/helpers')} className="text-xs text-indigo-600 hover:underline font-medium">
                  View all
                </button>
              </div>
              {openDoubts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No open doubts right now. Ask a question or check back soon!
                </p>
              ) : (
                <div className="space-y-2">
                  {openDoubts.slice(0, 3).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onOpenDoubt(d.id)}
                      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 border border-slate-200/70 dark:border-slate-700/70 transition"
                    >
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">{d.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{d.subject} · {d.answer_count || 0} answers</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate('/ask')}
              className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              + Post a New Doubt
            </button>
          </div>

          {/* Upcoming / Available Quizzes */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-violet-600" /> Quizzes ({quizzes.length})
                </h2>
                <button type="button" onClick={() => navigate('/quizzes')} className="text-xs text-indigo-600 hover:underline font-medium">
                  Open Quizzes
                </button>
              </div>
              {quizzes.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No quizzes available yet. Create one or check back later.
                </p>
              ) : (
                <div className="space-y-2">
                  {quizzes.slice(0, 3).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => navigate('/quizzes')}
                      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 border border-slate-200/70 dark:border-slate-700/70 transition"
                    >
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">{q.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{q.subject || 'General'} · {q.question_count || q.questions?.length || 0} questions</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate('/brain-gym')}
              className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              Play Brain Gym Drill
            </button>
          </div>

          {/* Notifications & Achievements */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-500" /> Recent Activity
                </h2>
                <button type="button" onClick={() => navigate('/notifications')} className="text-xs text-indigo-600 hover:underline font-medium">
                  Notification Centre
                </button>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  You&apos;re all caught up! No recent notifications.
                </p>
              ) : (
                <div className="space-y-2">
                  {notifications.slice(0, 3).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => navigate('/notifications')}
                      className="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 border border-slate-200/70 dark:border-slate-700/70 transition"
                    >
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-1">{n.title || n.message}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{n.is_read ? 'Read' : 'Unread'}</p>
                    </button>
                  ))}
                </div>
              )}
              {badges.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {badges.map((b: any) => (
                    <span key={b.id || b.name} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                      <Award className="w-3 h-3" /> {b.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate('/achievements')}
              className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              View Badges &amp; Leaderboard
            </button>
          </div>
        </div>
      )}

      {/* Recommended Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button type="button" onClick={() => navigate('/community')} className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 transition">
          <Building2 className="w-6 h-6 text-indigo-600 mb-2" />
          <h3 className="font-bold">College Community</h3>
          <p className="text-xs text-slate-500 mt-1">Discover classmates and subject helpers from your campus.</p>
        </button>
        <button type="button" onClick={() => navigate('/ai-buddy')} className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 transition">
          <Sparkles className="w-6 h-6 text-violet-600 mb-2" />
          <h3 className="font-bold">AI Study Buddy</h3>
          <p className="text-xs text-slate-500 mt-1">Get structured hints, formulas, code examples, and exam prep.</p>
        </button>
        <button type="button" onClick={() => navigate('/campus-intel')} className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-indigo-400 transition">
          <FileSearch className="w-6 h-6 text-emerald-600 mb-2" />
          <h3 className="font-bold">Campus Intel</h3>
          <p className="text-xs text-slate-500 mt-1">Analyze college notices, circulars, and deadlines with AI.</p>
        </button>
      </div>
    </div>
  );
};

export default App;
