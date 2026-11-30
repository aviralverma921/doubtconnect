import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, Info } from 'lucide-react';

interface LegalPageProps {
  navigate: (path: string) => void;
}

function LegalShell({
  title,
  subtitle,
  icon,
  navigate,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  navigate: (path: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="max-w-4xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to DoubtConnect
        </button>
        <div className="flex items-center gap-4 text-sm">
          <button type="button" onClick={() => navigate('/about')} className="hover:text-indigo-600">
            About
          </button>
          <button type="button" onClick={() => navigate('/privacy')} className="hover:text-indigo-600">
            Privacy
          </button>
          <button type="button" onClick={() => navigate('/terms')} className="hover:text-indigo-600">
            Terms
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              {icon}
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold">{title}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
            </div>
          </div>

          <div className="space-y-6 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

export function PrivacyPolicyPage({ navigate }: LegalPageProps) {
  return (
    <LegalShell
      title="Privacy Policy"
      subtitle="Last updated: November 2026 · DoubtConnect Student Peer-Learning Platform"
      icon={<ShieldCheck className="w-6 h-6" />}
      navigate={navigate}
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">1. What Information We Collect</h2>
        <p>
          DoubtConnect collects only the information needed to create your student account, verify your identity, and
          connect you with peers in your academic community:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Account Information:</strong> Full name, username, email address (or Telegram account ID if you sign
            in with Telegram), and a securely hashed password (for email/password accounts).
          </li>
          <li>
            <strong>Academic Profile (Optional / Onboarding):</strong> Education level, school or college/university
            name, course/degree, branch/department, year/semester, and general location (country, state, city) so you
            can discover peers at your institution.
          </li>
          <li>
            <strong>Platform Activity:</strong> Doubts posted, peer answers, hints, messages, Brain Gym scores, XP, and
            earned badges.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">2. How We Use Your Information</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>To authenticate your account via email verification OTP, password reset, or configured OAuth providers.</li>
          <li>To match you with classmates, helpers, and college communities relevant to your subjects.</li>
          <li>To provide AI Study Buddy, Smart Doubt Solver, and MCQ practice features when you request them.</li>
          <li>To protect accounts against spam, unauthorized access, and automated abuse.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">3. Privacy & Visibility Controls</h2>
        <p>
          Your private email address, password hash, OTP codes, and session tokens are never displayed publicly to other
          students or returned in community search results. You can update your profile visibility and account details
          anytime from your Profile and Settings pages.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">4. Cookies & Sessions</h2>
        <p>
          DoubtConnect uses strictly necessary HTTP-only session cookies to keep you signed in and short-lived OAuth
          state cookies to protect third-party sign-in callbacks against CSRF attacks. We do not sell your personal data
          or run third-party advertising trackers.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">5. Data Retention & Contact</h2>
        <p>
          You may request updates or deletion of your account data via your Settings page or by contacting the
          DoubtConnect support team through the platform feedback channel.
        </p>
      </section>
    </LegalShell>
  );
}

export function TermsPage({ navigate }: LegalPageProps) {
  return (
    <LegalShell
      title="Terms & Conditions"
      subtitle="Last updated: November 2026 · Acceptable Use & Community Guidelines"
      icon={<FileText className="w-6 h-6" />}
      navigate={navigate}
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">1. Purpose of DoubtConnect</h2>
        <p>
          DoubtConnect is an educational peer-learning platform designed to help students solve academic doubts,
          collaborate with classmates, and practice concepts using Brain Gym and AI Study Buddy tools.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">2. Account Responsibility</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Provide accurate basic registration details and keep your login credentials confidential.</li>
          <li>Do not impersonate another student, faculty member, or institution.</li>
          <li>Do not attempt to bypass verification limits, rate limits, or another user&apos;s privacy controls.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">3. Academic Integrity & Conduct</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Use hints, peer explanations, and AI Study Buddy to understand concepts rather than cheat on exams.</li>
          <li>Treat fellow students respectfully; harassment, spam, or abusive content is not permitted.</li>
          <li>Do not upload malicious files, deceptive links, or unauthorized copyrighted exam dumps.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">4. Service Availability</h2>
        <p>
          We strive to keep DoubtConnect reliable and secure, and may update features, security policies, or AI model
          integrations over time to improve student safety and learning quality.
        </p>
      </section>
    </LegalShell>
  );
}

export function AboutPage({ navigate }: LegalPageProps) {
  return (
    <LegalShell
      title="About DoubtConnect"
      subtitle="Peer-to-peer academic doubt solving, AI Study Buddy, and Brain Gym"
      icon={<Info className="w-6 h-6" />}
      navigate={navigate}
    >
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Why DoubtConnect Exists</h2>
        <p>
          Every student gets stuck at &ldquo;Question Three&rdquo; late at night when classes are over. DoubtConnect
          bridges that gap by helping students connect with classmates and peers who recently mastered the exact same
          topic.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Core Features</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Peer Doubt Solving:</strong> Ask structured academic questions and receive step-by-step hints and
            solutions from peers.
          </li>
          <li>
            <strong>College Community:</strong> Discover students from your school, college, or department without
            exposing private contact details.
          </li>
          <li>
            <strong>AI Study Buddy:</strong> Get beginner-friendly explanations in English or Hinglish, structured doubt
            breakdowns, and practice MCQs.
          </li>
          <li>
            <strong>Brain Gym & Achievements:</strong> Build daily study streaks, earn XP, and unlock learning badges.
          </li>
        </ul>
      </section>
    </LegalShell>
  );
}
