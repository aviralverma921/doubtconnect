import React, { useEffect, useState } from 'react';
import { SkeletonList } from './MotionPrimitives';
import {
  ClipboardCheck,
  PlusCircle,
  Play,
  Clock,
  CheckCircle2,
  XCircle,
  Flag,
  Sparkles,
  Trophy,
  Search,
  BarChart3,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Users,
} from 'lucide-react';
import { apiFetch } from '../api';

const EDUCATION_LEVELS = [
  'All',
  'Primary School',
  'Middle School',
  'Secondary School',
  'Higher Secondary School',
  'Diploma',
  'Undergraduate',
  'Postgraduate',
  'Other',
];

const DIFFICULTIES = ['All', 'Easy', 'Medium', 'Hard', 'Mixed'];

export const QuizzesPage: React.FC = () => {
  const [dashTab, setDashTab] = useState<'available' | 'mine' | 'attempts' | 'in_progress' | 'completed'>('available');
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  // Academic & Quiz Filters
  const [q, setQ] = useState('');
  const [educationLevel, setEducationLevel] = useState('All');
  const [classGrade, setClassGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('All');
  const [modeFilter, setModeFilter] = useState('all');
  const [quickCount, setQuickCount] = useState(5);
  const [quickMode, setQuickMode] = useState<'practice' | 'timed'>('practice');
  const [prevMistakes, setPrevMistakes] = useState(false);

  // Active Attempt Runner State
  const [activeRun, setActiveRun] = useState<{
    attempt: any;
    quiz: any;
    questions: any[];
    answers: Record<string, number>;
    reviewFlags: string[];
    currentIdx: number;
    feedbackMap: Record<string, any>;
  } | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Review / Results State
  const [reviewData, setReviewData] = useState<{ attempt: any; quiz: any; review: any[]; leaderboard?: any } | null>(null);

  // Create Quiz State
  const [creating, setCreating] = useState(false);
  const [newQuiz, setNewQuiz] = useState({
    title: '',
    description: '',
    educationLevel: 'Secondary School',
    classGrade: 'Class 10',
    course: '',
    subject: 'Mathematics',
    chapter: '',
    topic: '',
    difficulty: 'Medium',
    timeLimitSec: 600,
    mode: 'practice',
    visibility: 'public',
    minParticipants: 1,
    shuffleQuestions: true,
    shuffleOptions: true,
    practiceImmediateFeedback: true,
  });
  const [newQuestions, setNewQuestions] = useState<any[]>([
    { prompt: '', options: ['', '', '', ''], correctIndex: 0, explanation: '', difficulty: 'Medium' },
  ]);
  const [aiGenerating, setAiGenerating] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        tab: dashTab,
        ...(q ? { q } : {}),
        ...(educationLevel !== 'All' ? { educationLevel } : {}),
        ...(classGrade ? { classGrade } : {}),
        ...(subject ? { subject } : {}),
        ...(chapter ? { chapter } : {}),
        ...(topic ? { topic } : {}),
        ...(difficulty !== 'All' ? { difficulty } : {}),
        ...(modeFilter !== 'all' ? { mode: modeFilter } : {}),
      }).toString();
      const res = await apiFetch<any>(`/api/quizzes?${qs}`);
      setQuizzes(res.quizzes || []);
      setAttempts(res.myAttempts || []);
      setStats(res.stats || null);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [dashTab]);

  // Countdown timer & auto-submit
  useEffect(() => {
    if (!activeRun?.attempt?.expires_at) {
      setTimeLeft(null);
      return;
    }
    const tick = () => {
      const sec = Math.max(0, Math.floor((Number(activeRun.attempt.expires_at) - Date.now()) / 1000));
      setTimeLeft(sec);
      if (sec <= 0 && !submitting) {
        submitAttempt(true);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeRun?.attempt?.id, activeRun?.attempt?.expires_at]);

  const startQuiz = async (quizId: string) => {
    setErr('');
    try {
      const res = await apiFetch<any>(`/api/quizzes/${quizId}/start`, { method: 'POST' });
      if (res.autoSubmitted && res.attempt) {
        await openReview(res.attempt.id);
        return;
      }
      setActiveRun({
        attempt: res.attempt,
        quiz: res.quiz,
        questions: res.questions || [],
        answers: res.attempt.answers || {},
        reviewFlags: res.attempt.reviewFlags || [],
        currentIdx: 0,
        feedbackMap: {},
      });
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const quickStart = async () => {
    setErr('');
    try {
      const res = await apiFetch<any>('/api/quizzes/quick-start', {
        method: 'POST',
        body: JSON.stringify({
          educationLevel,
          classGrade,
          subject,
          chapter,
          topic,
          difficulty: difficulty === 'All' ? 'Mixed' : difficulty,
          questionCount: quickCount,
          mode: quickMode,
          previousMistakes: prevMistakes,
        }),
      });
      setActiveRun({
        attempt: res.attempt,
        quiz: res.quiz,
        questions: res.questions || [],
        answers: {},
        reviewFlags: [],
        currentIdx: 0,
        feedbackMap: {},
      });
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const selectOption = async (qId: string, optIdx: number) => {
    if (!activeRun) return;
    const nextAnswers = { ...activeRun.answers, [qId]: optIdx };
    setActiveRun({ ...activeRun, answers: nextAnswers });
    try {
      const res = await apiFetch<any>(`/api/quizzes/attempts/${activeRun.attempt.id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({
          answers: nextAnswers,
          reviewFlags: activeRun.reviewFlags,
          revealQuestionId: activeRun.quiz?.practice_immediate_feedback ? qId : undefined,
        }),
      });
      if (res.autoSubmitted && res.attempt) {
        await openReview(res.attempt.id);
        return;
      }
      if (res.immediateFeedback) {
        setActiveRun((prev) =>
          prev ? { ...prev, feedbackMap: { ...prev.feedbackMap, [qId]: res.immediateFeedback } } : prev
        );
      }
    } catch {}
  };

  const toggleReviewFlag = async (qId: string) => {
    if (!activeRun) return;
    const exists = activeRun.reviewFlags.includes(qId);
    const nextFlags = exists ? activeRun.reviewFlags.filter((x) => x !== qId) : [...activeRun.reviewFlags, qId];
    setActiveRun({ ...activeRun, reviewFlags: nextFlags });
    await apiFetch(`/api/quizzes/attempts/${activeRun.attempt.id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ answers: activeRun.answers, reviewFlags: nextFlags }),
    }).catch(() => {});
  };

  const submitAttempt = async (auto = false) => {
    if (!activeRun || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch<any>(`/api/quizzes/attempts/${activeRun.attempt.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: activeRun.answers, autoSubmitted: auto }),
      });
      const attId = activeRun.attempt.id;
      setActiveRun(null);
      await openReview(attId);
      loadDashboard();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openReview = async (attemptId: string) => {
    setErr('');
    try {
      const res = await apiFetch<any>(`/api/quizzes/attempts/${attemptId}`);
      const lb = await apiFetch<any>(`/api/quizzes/${res.quiz.id}/leaderboard`).catch(() => null);
      setReviewData({ ...res, leaderboard: lb });
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleAiGenerate = async () => {
    setAiGenerating(true);
    setErr('');
    try {
      const res = await apiFetch<any>('/api/quizzes/ai-generate', {
        method: 'POST',
        body: JSON.stringify({
          subject: newQuiz.subject,
          chapter: newQuiz.chapter,
          topic: newQuiz.topic,
          difficulty: newQuiz.difficulty,
          educationLevel: newQuiz.educationLevel,
          classGrade: newQuiz.classGrade,
          count: 5,
        }),
      });
      if (res.questions?.length) {
        setNewQuestions(res.questions);
        setMsg(`Generated ${res.questions.length} questions (${res.provider}). Review before saving.`);
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({ ...newQuiz, questions: newQuestions }),
      });
      setCreating(false);
      setMsg('Quiz created successfully!');
      loadDashboard();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  // 1. Live Quiz Runner View
  if (activeRun) {
    const qObj = activeRun.questions[activeRun.currentIdx];
    const answeredCount = Object.keys(activeRun.answers).length;
    const totalCount = activeRun.questions.length;
    const fb = qObj ? activeRun.feedbackMap[qObj.id] : null;

    return (
      <div className="max-w-3xl space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-bold text-lg">{activeRun.quiz.title}</h1>
            <p className="text-xs text-slate-500">
              Question {activeRun.currentIdx + 1} of {totalCount} · {answeredCount} answered · {totalCount - answeredCount} unanswered · {activeRun.reviewFlags.length} marked for review
            </p>
          </div>
          {timeLeft !== null && (
            <div className={`px-3 py-1.5 rounded-xl font-mono text-sm font-bold flex items-center gap-1.5 ${timeLeft < 60 ? 'bg-rose-100 text-rose-700' : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'}`}>
              <Clock className="w-4 h-4" />
              {Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}
            </div>
          )}
        </div>

        {/* Question Navigator */}
        <div className="flex flex-wrap gap-1.5">
          {activeRun.questions.map((item, idx) => {
            const isAns = activeRun.answers[item.id] !== undefined;
            const isRev = activeRun.reviewFlags.includes(item.id);
            const isCur = idx === activeRun.currentIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveRun({ ...activeRun, currentIdx: idx })}
                className={`w-9 h-9 rounded-xl text-xs font-bold border transition ${
                  isCur
                    ? 'border-indigo-600 ring-2 ring-indigo-300 bg-indigo-600 text-white'
                    : isRev
                      ? 'bg-amber-100 border-amber-400 text-amber-800'
                      : isAns
                        ? 'bg-emerald-100 border-emerald-400 text-emerald-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {qObj && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800">
                {qObj.difficulty} · {qObj.subject}
              </span>
              <button
                type="button"
                onClick={() => toggleReviewFlag(qObj.id)}
                className={`text-xs font-semibold inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                  activeRun.reviewFlags.includes(qObj.id)
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                <Flag className="w-3.5 h-3.5" /> {activeRun.reviewFlags.includes(qObj.id) ? 'Marked for Review' : 'Mark for Review'}
              </button>
            </div>

            <p className="text-base font-semibold">{qObj.prompt}</p>

            <div className="space-y-2">
              {qObj.options.map((opt: string, idx: number) => {
                const selected = activeRun.answers[qObj.id] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => selectOption(qObj.id, idx)}
                    className={`w-full text-left p-3.5 rounded-xl border text-sm transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}. {opt}
                  </button>
                );
              })}
            </div>

            {fb && (
              <div className={`p-3.5 rounded-xl text-xs ${fb.correct ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                <strong>{fb.correct ? 'Correct!' : `Incorrect (Correct: ${String.fromCharCode(65 + fb.correctIndex)})`}</strong>
                {fb.explanation ? ` — ${fb.explanation}` : ''}
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={activeRun.currentIdx === 0}
                onClick={() => setActiveRun({ ...activeRun, currentIdx: activeRun.currentIdx - 1 })}
                className="px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Previous
              </button>

              <div className="flex gap-2">
                {activeRun.currentIdx < totalCount - 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveRun({ ...activeRun, currentIdx: activeRun.currentIdx + 1 })}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    Next <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitAttempt(false)}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  {submitting ? 'Submitting...' : 'Submit Quiz'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. Results & Review View
  if (reviewData) {
    const { attempt, quiz, review, leaderboard } = reviewData;
    const analytics = attempt.analytics || {};
    return (
      <div className="max-w-3xl space-y-5">
        <button onClick={() => setReviewData(null)} className="text-sm text-indigo-600 hover:underline">
          ← Back to Quizzes & Assessments
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold">{quiz.title} — Results</h1>
              <p className="text-xs text-slate-500">Time taken: {attempt.time_taken_sec}s · Score: {attempt.score} pts</p>
            </div>
            <span className="text-2xl font-extrabold text-indigo-600">{attempt.accuracy}%</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
              <p className="text-xs text-slate-500">Correct</p>
              <p className="text-lg font-bold text-emerald-600">{attempt.correct_count}</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40">
              <p className="text-xs text-slate-500">Incorrect</p>
              <p className="text-lg font-bold text-rose-600">{attempt.incorrect_count}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
              <p className="text-xs text-slate-500">Unanswered</p>
              <p className="text-lg font-bold">{attempt.unanswered_count}</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40">
              <p className="text-xs text-slate-500">Total Score</p>
              <p className="text-lg font-bold text-indigo-600">{attempt.score}</p>
            </div>
          </div>

          {/* Analytics Breakdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
            {[
              ['Difficulty Breakdown', analytics.byDifficulty],
              ['Subject Breakdown', analytics.bySubject],
              ['Topic Breakdown', analytics.byTopic],
            ].map(([label, map]: any) => (
              <div key={label} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-bold text-slate-600 dark:text-slate-300">{label}</p>
                {map && Object.keys(map).length > 0 ? (
                  Object.entries(map).map(([k, v]: any) => (
                    <div key={k} className="flex justify-between">
                      <span className="truncate">{k}</span>
                      <span className="font-semibold">{v.correct}/{v.total}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-400">—</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Small-class / Quiz Leaderboard */}
        {leaderboard && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" /> Participants ({leaderboard.participantCount})
            </h3>
            {!leaderboard.showRankings ? (
              <p className="text-xs text-slate-500">
                Individual practice mode or awaiting minimum {leaderboard.minRequired} participants for rankings.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {leaderboard.entries.slice(0, 10).map((e: any, i: number) => (
                  <div key={e.user_id} className="py-2 flex justify-between text-xs">
                    <span className="font-semibold">{i + 1}. {e.full_name}</span>
                    <span className="text-indigo-600 font-bold">{e.best_score} pts ({e.best_accuracy}%)</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Answer Review */}
        <div className="space-y-3">
          <h2 className="font-bold text-base">Answer Review</h2>
          {review.map((q: any, idx: number) => (
            <div key={q.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Q{idx + 1} · {q.difficulty}</span>
                {q.isCorrect ? (
                  <span className="text-emerald-600 font-semibold flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> Correct</span>
                ) : (
                  <span className="text-rose-600 font-semibold flex items-center gap-1"><XCircle className="w-4 h-4" /> Incorrect</span>
                )}
              </div>
              <p className="text-sm font-semibold">{q.prompt}</p>
              <div className="space-y-1 text-xs">
                {q.options.map((opt: string, oi: number) => (
                  <div
                    key={oi}
                    className={`p-2 rounded-lg border ${
                      oi === q.correctIndex
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-800 font-semibold'
                        : oi === q.selectedIndex
                          ? 'bg-rose-50 border-rose-300 text-rose-700'
                          : 'border-slate-100 dark:border-slate-800'
                    }`}
                  >
                    {String.fromCharCode(65 + oi)}. {opt}
                  </div>
                ))}
              </div>
              {q.explanation && <p className="text-xs text-slate-500 pt-1"><strong>Explanation:</strong> {q.explanation}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3. Quiz Dashboard + Filters + Creator
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-indigo-600" /> Quizzes &amp; Assessments
          </h1>
          <p className="text-sm text-slate-500">
            Randomized practice &amp; timed assessments for schools, small classes, and universities.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(!creating)}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <PlusCircle className="w-4 h-4" /> {creating ? 'Close Creator' : 'Create Quiz'}
        </button>
      </div>

      {err && <p className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{err}</p>}
      {msg && <p className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{msg}</p>}

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Completed Quizzes</p>
            <p className="text-2xl font-bold text-indigo-600">{stats.completedCount}</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Average Accuracy</p>
            <p className="text-2xl font-bold text-emerald-600">{stats.avgAccuracy}%</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-500">Best Score</p>
            <p className="text-2xl font-bold text-amber-600">{stats.bestScore} pts</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs text-slate-500">In Progress</p>
            <p className="text-2xl font-bold">{stats.inProgressCount}</p>
          </div>
        </div>
      )}

      {/* Quiz Creator */}
      {creating && (
        <form onSubmit={handleCreateQuiz} className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-base">Create Assessment</h2>
            <button
              type="button"
              disabled={aiGenerating}
              onClick={handleAiGenerate}
              className="px-3.5 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              AI-Generate 5 Questions
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <input required value={newQuiz.title} onChange={(e) => setNewQuiz({ ...newQuiz, title: e.target.value })} placeholder="Quiz Title *" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <select value={newQuiz.educationLevel} onChange={(e) => setNewQuiz({ ...newQuiz, educationLevel: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              {EDUCATION_LEVELS.filter((x) => x !== 'All').map((lvl) => <option key={lvl}>{lvl}</option>)}
            </select>
            <input value={newQuiz.classGrade} onChange={(e) => setNewQuiz({ ...newQuiz, classGrade: e.target.value })} placeholder="Class / Grade (e.g. Class 10)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <input value={newQuiz.subject} onChange={(e) => setNewQuiz({ ...newQuiz, subject: e.target.value })} placeholder="Subject *" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <input value={newQuiz.chapter} onChange={(e) => setNewQuiz({ ...newQuiz, chapter: e.target.value })} placeholder="Chapter" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <input value={newQuiz.topic} onChange={(e) => setNewQuiz({ ...newQuiz, topic: e.target.value })} placeholder="Topic" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            <select value={newQuiz.difficulty} onChange={(e) => setNewQuiz({ ...newQuiz, difficulty: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option>Easy</option><option>Medium</option><option>Hard</option><option>Mixed</option>
            </select>
            <select value={newQuiz.mode} onChange={(e) => setNewQuiz({ ...newQuiz, mode: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="practice">Individual Practice</option>
              <option value="timed">Timed Assessment</option>
              <option value="competition">Class Competition</option>
              <option value="group">Group Competition</option>
            </select>
            <input type="number" min={0} value={newQuiz.timeLimitSec} onChange={(e) => setNewQuiz({ ...newQuiz, timeLimitSec: Number(e.target.value) })} placeholder="Time Limit (seconds, 0=untimed)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>

          <div className="space-y-3">
            {newQuestions.map((nq, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs">
                <input
                  required
                  value={nq.prompt}
                  onChange={(e) => {
                    const copy = [...newQuestions];
                    copy[idx].prompt = e.target.value;
                    setNewQuestions(copy);
                  }}
                  placeholder={`Question ${idx + 1} prompt *`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {nq.options.map((opt: string, oi: number) => (
                    <input
                      key={oi}
                      required
                      value={opt}
                      onChange={(e) => {
                        const copy = [...newQuestions];
                        copy[idx].options[oi] = e.target.value;
                        setNewQuestions(copy);
                      }}
                      placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={nq.correctIndex}
                    onChange={(e) => {
                      const copy = [...newQuestions];
                      copy[idx].correctIndex = Number(e.target.value);
                      setNewQuestions(copy);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {[0, 1, 2, 3].map((i) => <option key={i} value={i}>Correct: Option {String.fromCharCode(65 + i)}</option>)}
                  </select>
                  <input
                    value={nq.explanation || ''}
                    onChange={(e) => {
                      const copy = [...newQuestions];
                      copy[idx].explanation = e.target.value;
                      setNewQuestions(copy);
                    }}
                    placeholder="Explanation (optional)"
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setNewQuestions([...newQuestions, { prompt: '', options: ['', '', '', ''], correctIndex: 0, explanation: '', difficulty: 'Medium' }])}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              + Add Another Question
            </button>
          </div>

          <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
            Save &amp; Publish Quiz
          </button>
        </form>
      )}

      {/* Comprehensive Academic + Quiz Filter Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-bold text-sm flex items-center gap-2"><Search className="w-4 h-4 text-indigo-600" /> Academic &amp; Quiz Filters</h2>
          <button
            type="button"
            onClick={quickStart}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" /> Start Filtered Quiz ({quickCount} Qs · {quickMode})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title/topic..." className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <select value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            {EDUCATION_LEVELS.map((lvl) => <option key={lvl}>{lvl}</option>)}
          </select>
          <input value={classGrade} onChange={(e) => setClassGrade(e.target.value)} placeholder="Class / Grade (e.g. Class 10)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject (e.g. Mathematics)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <input value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="Chapter (e.g. Algebra)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic (e.g. Linear Equations)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            {DIFFICULTIES.map((d) => <option key={d} value={d}>{d === 'All' ? 'All Difficulties' : d}</option>)}
          </select>
          <div className="flex gap-2">
            <select value={quickMode} onChange={(e) => setQuickMode(e.target.value as any)} className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
              <option value="practice">Practice</option>
              <option value="timed">Timed</option>
            </select>
            <input type="number" min={1} max={30} value={quickCount} onChange={(e) => setQuickCount(Number(e.target.value))} className="w-16 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input type="checkbox" checked={prevMistakes} onChange={(e) => setPrevMistakes(e.target.checked)} className="rounded text-indigo-600" />
            Practice Previous Mistakes
          </label>
          <button type="button" onClick={loadDashboard} className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
            Apply Filters
          </button>
        </div>
      </div>

      {/* Dashboard Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
        {[
          ['available', 'Available Quizzes'],
          ['mine', 'My Created'],
          ['in_progress', 'In Progress'],
          ['completed', 'Completed'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setDashTab(id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              dashTab === id ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonList count={3} />
      ) : dashTab === 'in_progress' || dashTab === 'completed' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {attempts.filter((a) => a.status === dashTab).length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No {dashTab.replace('_', ' ')} attempts yet.</p>
          ) : (
            attempts
              .filter((a) => a.status === dashTab)
              .map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm">{a.quiz_title}</p>
                    <p className="text-xs text-slate-500">
                      {a.subject} · {a.difficulty} {a.status === 'completed' ? `· ${a.accuracy}% (${a.score} pts)` : '· In Progress'}
                    </p>
                  </div>
                  {a.status === 'in_progress' ? (
                    <button onClick={() => startQuiz(a.quiz_id)} className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                      Resume
                    </button>
                  ) : (
                    <button onClick={() => openReview(a.id)} className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1">
                      <BarChart3 className="w-3.5 h-3.5" /> View Results
                    </button>
                  )}
                </div>
              ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quizzes.length === 0 ? (
            <p className="md:col-span-2 p-8 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              No quizzes match the selected filters. Try adjusting filters or click "Start Filtered Quiz" above!
            </p>
          ) : (
            quizzes.map((qz) => (
              <div key={qz.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      qz.difficulty === 'Hard'
                        ? 'bg-rose-50 text-rose-700'
                        : qz.difficulty === 'Easy'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                    }`}>
                      {qz.difficulty}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600">
                      {qz.subject}
                    </span>
                    {qz.class_grade && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-100 dark:bg-slate-800">{qz.class_grade}</span>
                    )}
                  </div>
                  <h3 className="font-bold text-base">{qz.title}</h3>
                  {qz.description && <p className="text-xs text-slate-500 line-clamp-2">{qz.description}</p>}
                  <p className="text-[11px] text-slate-400">
                    {qz.question_count} questions · {qz.time_limit_sec > 0 ? `${Math.round(qz.time_limit_sec / 60)} min` : 'Untimed'} · {qz.participant_count || 0} completed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startQuiz(qz.id)}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Start Shuffled Attempt
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
