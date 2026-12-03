import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Compass, Sparkles, X } from 'lucide-react';

export interface TourStatus {
  onboarding_completed: number;
  onboarding_skipped: number;
  onboarding_step: number;
  last_seen_release: string;
  last_seen_whats_new_version: string;
  whats_new_skipped: number;
}

export interface WhatsNewItem {
  id: string;
  title: string;
  description: string;
  route?: string;
  target?: string;
}

export interface WhatsNewConfig {
  version: string;
  title: string;
  subtitle: string;
  items: WhatsNewItem[];
}

interface TourStep {
  id: string;
  title: string;
  description: string;
  bullets?: string[];
  route?: string;
  target?: string;
}

const ONBOARDING_STEPS: TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to DoubtConnect!',
    description: "Your student community for learning, collaboration and personal growth. Let's explore what you can do here.",
    route: '/dashboard',
  },
  {
    id: 'dashboard',
    title: 'Your Personal Dashboard',
    description: 'Stay on top of your studies from one clean hub:',
    bullets: ['Daily learning activity & XP progress', 'Unread notifications & messages', 'Quick access to doubts, quizzes, and tools'],
    route: '/dashboard',
    target: 'nav-dashboard',
  },
  {
    id: 'doubts',
    title: 'Peer Doubts & Discussions',
    description: 'Collaborate openly with students across campuses:',
    bullets: ['Ask academic questions anytime', 'Answer peers & earn reputation', 'Discuss solutions and rate helpful answers'],
    route: '/helpers',
    target: 'nav-helpers',
  },
  {
    id: 'community',
    title: 'Discover Your Community',
    description: 'Connect with classmates and study partners:',
    bullets: ['Search by name or @username', 'Filter by college or branch', 'Send connection requests in one click'],
    route: '/community',
    target: 'nav-community',
  },
  {
    id: 'messages',
    title: 'Direct Messaging',
    description: 'Chat directly with connected peers:',
    bullets: ['Real-time 1-on-1 messaging', 'Instant message notifications', 'Manage conversations and unread counts'],
    route: '/messages',
    target: 'nav-messages',
  },
  {
    id: 'ai-buddy',
    title: 'AI Study Buddy',
    description: 'Your 24/7 Gemini-powered academic tutor:',
    bullets: ['Ask concept or coding questions', 'Get structured step-by-step explanations', 'Learn with examples, math formulas & practice MCQs'],
    route: '/ai-buddy',
    target: 'nav-ai-buddy',
  },
  {
    id: 'quizzes',
    title: 'Quizzes & Tests',
    description: 'Test your knowledge and track improvement:',
    bullets: ['Easy, Medium, and Hard difficulty levels', 'Subject and topic filters', 'Timed assessments with performance analytics'],
    route: '/quizzes',
    target: 'nav-quizzes',
  },
  {
    id: 'brain-gym',
    title: 'Brain Gym',
    description: 'Sharpen your focus, logic, and speed with quick educational games and daily cognitive challenges.',
    route: '/brain-gym',
    target: 'nav-brain-gym',
  },
  {
    id: 'campus-intel',
    title: 'Campus Intel',
    description: 'Upload college notices, PDFs, or circulars to automatically extract deadlines, key announcements, and action items.',
    route: '/campus-intel',
    target: 'nav-campus-intel',
  },
  {
    id: 'gamification',
    title: 'XP, Badges & Progress',
    description: 'Watch your consistency pay off:',
    bullets: ['Earn XP for solving doubts & quizzes', 'Unlock achievement badges', 'Track streaks and campus leaderboards'],
    route: '/achievements',
    target: 'nav-achievements',
  },
  {
    id: 'complete',
    title: "You're Ready!",
    description: 'Your learning journey starts now. Explore DoubtConnect, connect with students and keep growing.',
    route: '/dashboard',
  },
];

interface ProductTourProps {
  mode: 'onboarding' | 'whats_new';
  whatsNew?: WhatsNewConfig | null;
  initialStep?: number;
  currentPath: string;
  navigate: (path: string) => void;
  onComplete: () => void;
  onSkip: () => void;
  onStepChange?: (stepIndex: number) => void;
}

export const ProductTour: React.FC<ProductTourProps> = ({
  mode,
  whatsNew,
  initialStep = 0,
  currentPath,
  navigate,
  onComplete,
  onSkip,
  onStepChange,
}) => {
  const reducedMotion = useReducedMotion();

  const steps: TourStep[] = useMemo(() => {
    if (mode === 'onboarding') return ONBOARDING_STEPS;
    if (!whatsNew) return [];
    const intro: TourStep = {
      id: `whats-new-intro-${whatsNew.version}`,
      title: whatsNew.title || "What's New in DoubtConnect!",
      description: whatsNew.subtitle || 'Here are the latest improvements in this release:',
      bullets: whatsNew.items.map((item) => item.title),
      route: '/dashboard',
    };
    const featureSteps: TourStep[] = whatsNew.items.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      route: item.route,
      target: item.target,
    }));
    return [intro, ...featureSteps];
  }, [mode, whatsNew]);

  const [stepIdx, setStepIdx] = useState(() => Math.max(0, Math.min(steps.length - 1, initialStep)));
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    setStepIdx((prev) => Math.max(0, Math.min(Math.max(0, steps.length - 1), prev)));
  }, [steps.length]);

  const step = steps[stepIdx];

  // Navigate to target route if needed and measure highlighted element safely
  useEffect(() => {
    if (!step) return;
    if (step.route && currentPath !== step.route) {
      navigate(step.route);
    }

    let cancelled = false;
    let attempts = 0;

    const findTarget = () => {
      if (cancelled) return;
      if (!step.target) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          el.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
          setTargetRect(el.getBoundingClientRect());
          return;
        }
      }
      attempts += 1;
      if (attempts < 10) {
        setTimeout(findTarget, 60);
      } else {
        setTargetRect(null);
      }
    };

    const timer = setTimeout(findTarget, 50);
    const onResize = () => findTarget();
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [step, currentPath, navigate, reducedMotion]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIdx >= steps.length - 1) onComplete();
        else goToStep(stepIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIdx > 0) goToStep(stepIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!step || steps.length === 0) return null;

  const goToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(steps.length - 1, next));
    setStepIdx(clamped);
    onStepChange?.(clamped);
  };

  const progressPct = Math.round(((stepIdx + 1) / steps.length) * 100);
  const isLast = stepIdx === steps.length - 1;

  // Position popover next to target on desktop if visible, otherwise centered
  const hasSpotlight = Boolean(targetRect && typeof window !== 'undefined' && window.innerWidth >= 1024);
  const popoverStyle: React.CSSProperties = hasSpotlight && targetRect
    ? {
        position: 'fixed',
        top: Math.max(16, Math.min(window.innerHeight - 320, targetRect.top - 12)),
        left: Math.min(window.innerWidth - 400, targetRect.right + 18),
      }
    : {};

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={step.title}
    >
      {/* Subtle backdrop */}
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={onSkip} />

      {/* Highlight ring around target element */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-xl border-2 border-indigo-400 shadow-[0_0_0_4px_rgba(99,102,241,0.28)] bg-indigo-500/10 transition-all duration-200 z-50"
          style={{
            top: targetRect.top - 4,
            left: targetRect.left - 4,
            width: targetRect.width + 8,
            height: targetRect.height + 8,
          }}
        />
      )}

      {/* Tour Card */}
      <motion.div
        key={step.id}
        initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2 }}
        style={popoverStyle}
        className="relative z-50 w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-5 space-y-4 text-slate-900 dark:text-slate-100"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70">
            {mode === 'whats_new' ? (
              <>
                <Sparkles className="w-3 h-3" /> What&apos;s New {whatsNew?.version ? `v${whatsNew.version}` : ''}
              </>
            ) : (
              <>
                <Compass className="w-3 h-3" /> Guided Tour
              </>
            )}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {stepIdx + 1} of {steps.length}
            </span>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Close tour"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Progress indicator */}
        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-indigo-600 rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Content */}
        <div className="space-y-2">
          <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">{step.title}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.description}</p>
          {step.bullets && step.bullets.length > 0 && (
            <ul className="space-y-1.5 pt-1 text-xs text-slate-600 dark:text-slate-300">
              {step.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Controls */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1.5 rounded-lg transition"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => goToStep(stepIdx - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Previous
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onComplete() : goToStep(stepIdx + 1))}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
            >
              {isLast ? 'Finish' : 'Next'} {!isLast && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
