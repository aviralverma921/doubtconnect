import React, { Suspense, lazy } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import { FadeInSection } from './MotionPrimitives';

const Hero3DScene = lazy(() => import('./Hero3DScene'));

export const LandingPage: React.FC<{
  dark: boolean;
  setDark: React.Dispatch<React.SetStateAction<boolean>>;
  navigate: (path: string) => void;
}> = ({ dark, setDark, navigate }) => {
  const features = [
    {
      icon: BookOpen,
      title: 'Open Peer Doubt Solving',
      desc: 'Post academic doubts with subject tags and receive structured, peer-reviewed answers with helpful votes and star ratings.',
    },
    {
      icon: Sparkles,
      title: 'AI Study Buddy',
      desc: 'Get hints, step-by-step derivations, LaTeX equations, highlighted code, and practice MCQs in English or Hinglish.',
    },
    {
      icon: FileSearch,
      title: 'Campus Intel',
      desc: 'Upload college notices, circulars, or syllabi to automatically extract deadlines, action items, and key summaries.',
    },
    {
      icon: ClipboardCheck,
      title: 'Quizzes & Assessments',
      desc: 'Take timed subject quizzes, review instant answer explanations, and track your accuracy on live leaderboards.',
    },
    {
      icon: Brain,
      title: 'Brain Gym',
      desc: 'Sharpen focus, logic, and recall speed with quick daily cognitive drills designed for busy study schedules.',
    },
    {
      icon: Users,
      title: 'Communities & Direct Chat',
      desc: 'Join subject-focused study rooms, connect with classmates, and collaborate through real-time messaging.',
    },
  ];

  const steps = [
    {
      num: '01',
      title: 'Ask or Upload',
      desc: 'Post a doubt to the community, ask the AI Study Buddy, or upload a campus circular into Campus Intel.',
    },
    {
      num: '02',
      title: 'Learn Together',
      desc: 'Explore step-by-step explanations, compare peer solutions, and practice with timed quizzes.',
    },
    {
      num: '03',
      title: 'Track Mastery',
      desc: 'Earn XP, build daily streaks, unlock badges, and climb the campus reputation leaderboard.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-2xl font-bold tracking-tight focus:outline-none"
          >
            Doubt<span className="text-indigo-600">Connect</span>
          </button>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="px-4 py-2 rounded-xl text-sm font-medium border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="hidden sm:inline-flex px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white transition"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Section 1: Hero with Interactive 3D Visual */}
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                <Sparkles className="w-3.5 h-3.5" /> Built for Real Academic Collaboration
              </span>
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-slate-900 dark:text-white">
                Master Tough Concepts Together —{' '}
                <span className="text-indigo-600 dark:text-indigo-400">Peer Doubts, AI &amp; Campus Intel</span>
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                DoubtConnect brings peer-to-peer doubt solving, a structured Gemini AI Study Buddy, interactive quizzes,
                and AI campus notice intelligence into one focused workspace.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm transition"
                >
                  Get Started Free <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="px-6 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition"
                >
                  Sign In
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> English &amp; Hinglish AI Tutor</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> LaTeX &amp; Code Rendering</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Real-time Peer Chat</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Suspense
                fallback={
                  <div className="w-full h-[320px] sm:h-[380px] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
                }
              >
                <Hero3DScene />
              </Suspense>
            </div>
          </div>
        </section>

        {/* Section 2: Platform Features */}
        <FadeInSection className="max-w-6xl mx-auto px-6 py-14 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-2xl mb-10 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Platform Capabilities</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Everything students need in one calm workspace</h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              No clutter, no distractions — just tools designed to turn confusion into clarity.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-sm transition"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-base text-slate-900 dark:text-white">{f.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </FadeInSection>

        {/* Section 3: How DoubtConnect Works */}
        <FadeInSection className="max-w-6xl mx-auto px-6 py-14 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-2xl mb-10 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Workflow</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">How DoubtConnect works</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((s) => (
              <div
                key={s.num}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3"
              >
                <span className="inline-block text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400">
                  STEP {s.num}
                </span>
                <h3 className="font-semibold text-lg">{s.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </FadeInSection>

        {/* Section 4 & 5: Learning/Quiz Experience + Campus Intel */}
        <FadeInSection className="max-w-6xl mx-auto px-6 py-14 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                <ClipboardCheck className="w-4 h-4" /> Learning &amp; Quiz Experience
              </div>
              <h3 className="text-xl font-bold">Practice smarter with instant feedback</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Challenge yourself with subject-tagged quizzes, timed assessments, and Brain Gym drills. Review every
                answer with clear explanations and watch your accuracy improve over time.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Timed assessments with live scorecards</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> AI-generated MCQs &amp; flashcards from your notes</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Daily Brain Gym drills for sharper focus</li>
              </ul>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400 uppercase tracking-wider">
                <FileSearch className="w-4 h-4" /> Campus Intel
              </div>
              <h3 className="text-xl font-bold">Turn dense notices into clear action plans</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Never miss an exam form, scholarship deadline, or lab schedule inside a 10-page PDF. Campus Intel extracts
                dates, eligibility rules, and checklists automatically.
              </p>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Supports PDFs, images, and pasted circulars</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Extracts structured deadlines &amp; priority actions</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> Saves your document history for quick lookup</li>
              </ul>
            </div>
          </div>
        </FadeInSection>

        {/* Section 6 & 7: Student Collaboration + Achievements & Progress */}
        <FadeInSection className="max-w-6xl mx-auto px-6 py-14 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                <MessageSquare className="w-4 h-4" /> Student Collaboration
              </div>
              <h3 className="text-xl font-bold">Learn with peers across campuses</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every student can ask and answer doubts openly. Helpful votes, accepted-answer awards, and direct
                messaging make peer learning fast and rewarding.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                <Trophy className="w-4 h-4" /> Achievements &amp; Progress
              </div>
              <h3 className="text-xl font-bold">Consistent effort, visible growth</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Build your study streak, earn XP for solving doubts and completing quizzes, unlock achievement badges, and
                see your reputation grow.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {['XP & Levels', 'Study Streaks', 'Reputation Score', 'Unlockable Badges'].map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  >
                    <Award className="w-3.5 h-3.5 text-indigo-500" /> {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </FadeInSection>

        {/* Section 8: Final CTA */}
        <FadeInSection className="max-w-6xl mx-auto px-6 py-14">
          <div className="rounded-3xl bg-indigo-600 text-white p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-sm">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Ready to study with more clarity?</h2>
              <p className="text-sm sm:text-base text-indigo-100">
                Create your free DoubtConnect account in seconds and start asking, solving, and practicing today.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="px-6 py-3 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-semibold text-sm transition"
              >
                Create Free Account
              </button>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-6 py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white border border-indigo-400/40 font-semibold text-sm transition"
              >
                Sign In
              </button>
            </div>
          </div>
        </FadeInSection>
      </main>

      <footer className="max-w-6xl mx-auto px-6 py-8 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} DoubtConnect. Built for learners.</span>
        <div className="flex gap-4">
          <button type="button" onClick={() => navigate('/about')} className="hover:underline">About</button>
          <button type="button" onClick={() => navigate('/privacy')} className="hover:underline">Privacy</button>
          <button type="button" onClick={() => navigate('/terms')} className="hover:underline">Terms</button>
        </div>
      </footer>
    </div>
  );
};
