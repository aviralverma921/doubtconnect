import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  PlusCircle,
  Upload,
  Search,
  Send,
  CheckCircle2,
  Star,
  Sparkles,
  FileText,
  Lock,
  Users,
  ThumbsUp,
  Trophy,
  MessageCircle,
  Flag,
  Edit3,
  Copy,
  Check,
  RotateCcw,
  Bot,
  User as UserIcon,
} from 'lucide-react';
import { apiFetch, User } from '../api';

const MarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((m) => ({ default: m.MarkdownRenderer }))
);

const SUBJECTS = [
  'Data Structures & Algorithms',
  'Object-Oriented Programming',
  'Database Systems',
  'Operating Systems',
  'Computer Networks',
  'Mathematics',
  'Physics',
  'Chemistry',
];

export const AskDoubtPage: React.FC<{
  onPosted: (doubtId: string) => void;
}> = ({ onPosted }) => {
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [stuckPoint, setStuckPoint] = useState('');
  const [language, setLanguage] = useState('');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('subject', subject);
      fd.append('topic', topic || subject);
      fd.append('title', title);
      fd.append('body', body);
      fd.append('stuckPoint', stuckPoint);
      fd.append('language', language);
      fd.append('difficulty', difficulty);
      fd.append('isAnonymous', String(isAnonymous));
      if (file) fd.append('attachment', file);

      const res = await apiFetch<{ doubt: any }>('/api/doubts', { method: 'POST', body: fd });
      onPosted(res.doubt.id);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Ask a Doubt</h1>
        <p className="text-sm text-slate-500">Describe where you are stuck and get matched with peer helpers.</p>
      </div>
      {err && <p className="p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{err}</p>}
      <form onSubmit={submit} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Subject *</label>
            <select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Topic *</label>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Binary Search, SQL Joins" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Title *</label>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Why does my binary search loop infinitely?" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Question Details *</label>
          <textarea required rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Paste your question, code, or problem statement..." className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Where exactly are you stuck?</label>
          <input value={stuckPoint} onChange={(e) => setStuckPoint(e.target.value)} placeholder="e.g. Updating high = mid vs mid - 1" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Language (optional)</label>
            <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="C++, Python, Java, SQL" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Difficulty</label>
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Attach Image or Document (optional, max 5MB)</label>
          <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer text-sm text-slate-500 hover:border-indigo-400">
            <Upload className="w-4 h-4" />
            <span>{file ? file.name : 'Choose PNG, JPG, PDF, or TXT'}</span>
            <input type="file" className="hidden" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 cursor-pointer">
          <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="rounded border-slate-300 text-indigo-600" />
          <Lock className="w-3.5 h-3.5" /> Post anonymously (other students will not see your name)
        </label>

        <button type="submit" disabled={loading} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-2">
          <PlusCircle className="w-4 h-4" /> {loading ? 'Posting...' : 'Post Doubt & Find Helpers'}
        </button>
      </form>
    </div>
  );
};

const STAR_MEANINGS: Record<number, string> = {
  1: 'Not Helpful',
  2: 'Needs Improvement',
  3: 'Average',
  4: 'Very Helpful',
  5: 'Excellent',
};

const REPORT_CATEGORIES = ['Spam', 'Incorrect information', 'Abusive content', 'Copied content', 'Other'];

export const DoubtsListAndDetailPage: React.FC<{
  user: User;
  selectedDoubtId: string | null;
  onSelectDoubt: (id: string | null) => void;
  onBadgesUnlocked: (badges: any[]) => void;
  lastWsMessage: any;
}> = ({ user, selectedDoubtId, onSelectDoubt, onBadgesUnlocked, lastWsMessage }) => {
  const [doubts, setDoubts] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [viewMode, setViewMode] = useState<'active' | 'mine' | 'history'>('active');
  const [detail, setDetail] = useState<any>(null);
  const [answers, setAnswers] = useState<any[]>([]);
  const [helpers, setHelpers] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [msgInput, setMsgInput] = useState('');
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState('');
  const [answerContent, setAnswerContent] = useState('');
  const [answerLoading, setAnswerLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [hoverStars, setHoverStars] = useState<Record<string, number>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [reportTarget, setReportTarget] = useState<{ type: 'answer' | 'comment'; id: string } | null>(null);
  const [reportCategory, setReportCategory] = useState(REPORT_CATEGORIES[0]);
  const [reportDetails, setReportDetails] = useState('');

  const loadList = async () => {
    const qs = new URLSearchParams({
      ...(q ? { q } : {}),
      ...(viewMode === 'mine' ? { mine: '1' } : {}),
      ...(viewMode === 'history' ? { history: '1' } : {}),
    }).toString();
    const res = await apiFetch<{ doubts: any[] }>(`/api/doubts?${qs}`);
    setDoubts(res.doubts);
  };

  const loadDetail = async (id: string) => {
    const res = await apiFetch<{ doubt: any; answers?: any[] }>(`/api/doubts/${id}`);
    setDetail(res.doubt);
    setAnswers(res.answers || []);
    if (res.doubt.status === 'Matching') {
      const h = await apiFetch<{ helpers: any[] }>(`/api/doubts/${id}/helpers`);
      setHelpers(h.helpers);
    }
    if (['In progress', 'Resolved'].includes(res.doubt.status)) {
      const m = await apiFetch<{ messages: any[] }>(`/api/doubts/${id}/messages`).catch(() => ({ messages: [] }));
      setMessages(m.messages);
    }
  };

  useEffect(() => {
    loadList();
  }, [viewMode]);

  useEffect(() => {
    if (selectedDoubtId) loadDetail(selectedDoubtId);
    else setDetail(null);
  }, [selectedDoubtId]);

  useEffect(() => {
    if (lastWsMessage?.doubt_id && lastWsMessage.doubt_id === selectedDoubtId) {
      setMessages((prev) => [...prev, lastWsMessage]);
    }
  }, [lastWsMessage]);

  if (selectedDoubtId && detail) {
    const isAuthor = detail.author_id === user.id;
    const isHelper = detail.helper_id === user.id;

    return (
      <div className="space-y-5 max-w-3xl">
        <button onClick={() => onSelectDoubt(null)} className="text-sm text-indigo-600 dark:text-indigo-400 hover:underline">
          ← Back to all doubts
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                {detail.status}
              </span>
              {isAuthor && detail.status !== 'Resolved' && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch<any>(`/api/doubts/${detail.id}/resolve`, { method: 'POST' });
                    if (res.unlocked?.length) onBadgesUnlocked(res.unlocked);
                    await loadDetail(detail.id);
                    await loadList();
                    setActionMsg('Doubt marked as Resolved and moved to your Resolved History.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark as Clear / Resolved
                </button>
              )}
            </div>
            <span className="text-xs text-slate-500">Posted by {detail.author_name}</span>
          </div>
          <h1 className="text-2xl font-bold">{detail.title}</h1>
          <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{detail.body}</p>
          {detail.stuck_point && (
            <p className="text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 p-3 rounded-xl">
              <strong>Stuck point:</strong> {detail.stuck_point}
            </p>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">{detail.subject}</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">{detail.topic}</span>
            {detail.language && <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">{detail.language}</span>}
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">{detail.difficulty}</span>
          </div>
          {detail.attachment_url && (
            <a href={detail.attachment_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline mt-2">
              <FileText className="w-4 h-4" /> View Attachment ({detail.attachment_name || 'file'})
            </a>
          )}
        </div>

        {isAuthor && detail.status === 'Matching' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <h3 className="font-bold flex items-center gap-2"><Users className="w-4 h-4 text-indigo-600" /> Suggested Peer Helpers</h3>
            {helpers.length === 0 ? (
              <p className="text-sm text-slate-500">No helpers available yet.</p>
            ) : (
              helpers.map((h) => (
                <div key={h.id} className="flex items-center justify-between py-2.5 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="font-semibold text-sm">{h.full_name} {h.college_name ? `· ${h.college_name}` : ''}</p>
                    <p className="text-xs text-slate-500">{h.availability} · {h.doubts_solved} solved · {h.reputation} Rep</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-indigo-600">{h.matchPct}%</span>
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/doubts/${detail.id}/request`, { method: 'POST', body: JSON.stringify({ helperId: h.id }) });
                        loadDetail(detail.id);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                    >
                      Request Help
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {isHelper && detail.status === 'Help requested' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex gap-3">
            <button
              onClick={async () => {
                await apiFetch(`/api/doubts/${detail.id}/respond`, { method: 'POST', body: JSON.stringify({ accept: true }) });
                loadDetail(detail.id);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
            >
              Accept Request
            </button>
            <button
              onClick={async () => {
                await apiFetch(`/api/doubts/${detail.id}/respond`, { method: 'POST', body: JSON.stringify({ accept: false }) });
                loadDetail(detail.id);
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold"
            >
              Decline
            </button>
          </div>
        )}

        {['In progress', 'Resolved'].includes(detail.status) && (isAuthor || isHelper) && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-bold">Realtime Doubt Chat</h3>
            <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
              {messages.map((m) => (
                <div key={m.id} className={`p-3 rounded-xl max-w-[80%] text-sm ${m.sender_id === user.id ? 'ml-auto bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  <p className="text-[11px] opacity-75 mb-0.5">{m.sender_name}</p>
                  <p>{m.content}</p>
                </div>
              ))}
            </div>
            {detail.status === 'In progress' && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!msgInput.trim()) return;
                    const res = await apiFetch<{ message: any }>(`/api/doubts/${detail.id}/messages`, {
                      method: 'POST',
                      body: JSON.stringify({ content: msgInput }),
                    });
                    setMessages((prev) => [...prev, res.message]);
                    setMsgInput('');
                  }}
                  className="flex gap-2"
                >
                  <input value={msgInput} onChange={(e) => setMsgInput(e.target.value)} placeholder="Type your message..." className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center gap-1.5">
                    <Send className="w-4 h-4" /> Send
                  </button>
                </form>
                {isAuthor && (
                  <button
                    onClick={async () => {
                      const res = await apiFetch<any>(`/api/doubts/${detail.id}/resolve`, { method: 'POST' });
                      if (res.unlocked?.length) onBadgesUnlocked(res.unlocked);
                      loadDetail(detail.id);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Mark as Solved
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {isAuthor && detail.status === 'Resolved' && !detail.answer && answers.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <h3 className="font-bold flex items-center gap-2"><Star className="w-4 h-4 text-amber-500" /> Rate Helper Explanation</h3>
            <select value={rating} onChange={(e) => setRating(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5 Stars</option>)}
            </select>
            <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Optional written feedback..." className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
            <button
              onClick={async () => {
                await apiFetch(`/api/doubts/${detail.id}/rate`, { method: 'POST', body: JSON.stringify({ rating, feedback }) });
                loadDetail(detail.id);
              }}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
            >
              Submit Rating
            </button>
          </div>
        )}

        {/* Open Community Answers Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-indigo-600" />
              Community Answers ({answers.length})
            </h2>
          </div>

          {actionErr && <p className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-sm">{actionErr}</p>}
          {actionMsg && <p className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm">{actionMsg}</p>}

          {answers.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500">
              No answers yet. {!isAuthor ? 'Be the first to help and earn +5 XP!' : 'Other students can post answers here shortly.'}
            </div>
          ) : (
            answers.map((a) => {
              const isMyAnswer = a.author_id === user.id;
              const activeHover = hoverStars[a.id] || 0;
              const displayStar = activeHover || a.my_rating || 0;
              return (
                <div
                  key={a.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 space-y-4 border transition ${
                    a.is_accepted
                      ? 'border-emerald-400 dark:border-emerald-700 ring-1 ring-emerald-400/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {Boolean(a.is_accepted) && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      <Trophy className="w-3.5 h-3.5" /> Accepted Answer
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                      {a.author_avatar ? (
                        <img src={a.author_avatar} alt={a.author_name} className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-sm">
                          {String(a.author_name || 'S')[0].toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{a.author_name}</span>
                          {a.author_username && <span className="text-xs text-slate-400">@{a.author_username}</span>}
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                            Lvl {a.author_level} · {a.author_title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {a.author_xp} XP · {a.author_reputation} Rep · {a.author_accepted_count || 0} accepted
                          {a.author_college ? ` · ${a.author_college}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>{new Date(a.created_at).toLocaleDateString()}</span>
                      {isMyAnswer && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAnswerId(a.id);
                            setEditingText(a.content);
                          }}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                    </div>
                  </div>

                  {editingAnswerId === a.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={4}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            setActionErr('');
                            try {
                              const r = await apiFetch<{ answers: any[] }>(`/api/doubts/answers/${a.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ content: editingText }),
                              });
                              setAnswers(r.answers);
                              setEditingAnswerId(null);
                            } catch (e: any) {
                              setActionErr(e.message);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                        >
                          Save Edit
                        </button>
                        <button type="button" onClick={() => setEditingAnswerId(null)} className="px-3 py-1.5 rounded-xl border text-xs">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{a.content}</p>
                  )}

                  {/* Actions: Helpful Vote, Accept Answer, Report */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isMyAnswer}
                        title={isMyAnswer ? 'You cannot vote on your own answer' : 'Mark as helpful'}
                        onClick={async () => {
                          setActionErr('');
                          try {
                            const r = await apiFetch<{ answers: any[] }>(`/api/doubts/answers/${a.id}/vote`, { method: 'POST' });
                            setAnswers(r.answers);
                          } catch (e: any) {
                            setActionErr(e.message);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition disabled:opacity-50 ${
                          a.my_helpful_vote
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> Helpful ({a.helpful_count || 0})
                      </button>

                      {isAuthor && !isMyAnswer && (
                        <button
                          type="button"
                          onClick={async () => {
                            setActionErr('');
                            setActionMsg('');
                            try {
                              const r = await apiFetch<any>(`/api/doubts/answers/${a.id}/accept`, { method: 'POST' });
                              setAnswers(r.answers);
                              if (r.doubt) setDetail(r.doubt);
                              if (r.unlocked?.length) onBadgesUnlocked(r.unlocked);
                              setActionMsg(r.accepted ? 'Answer marked as Accepted (+25 XP awarded to author)!' : 'Accepted status removed.');
                            } catch (e: any) {
                              setActionErr(e.message);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                            a.is_accepted
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          }`}
                        >
                          <Trophy className="w-3.5 h-3.5" /> {a.is_accepted ? 'Accepted Answer' : 'Accept Answer'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {a.rating_count > 0 ? `${Number(a.avg_rating).toFixed(1)} (${a.rating_count} ${a.rating_count === 1 ? 'rating' : 'ratings'})` : 'No ratings yet'}
                      </span>
                      {!isMyAnswer && (
                        <button
                          type="button"
                          onClick={() => setReportTarget({ type: 'answer', id: a.id })}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-600"
                        >
                          <Flag className="w-3.5 h-3.5" /> Report
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Interactive Star Rating for Question Owner */}
                  {isAuthor && !isMyAnswer && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Rate this answer</p>
                        <p className="text-[11px] text-slate-500">
                          {displayStar ? `${displayStar} Star${displayStar > 1 ? 's' : ''} = ${STAR_MEANINGS[displayStar]}` : 'Select a star rating'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1" onMouseLeave={() => setHoverStars((p) => ({ ...p, [a.id]: 0 }))}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onMouseEnter={() => setHoverStars((p) => ({ ...p, [a.id]: n }))}
                            onClick={async () => {
                              setActionErr('');
                              setActionMsg('');
                              try {
                                const r = await apiFetch<any>(`/api/doubts/answers/${a.id}/rate`, {
                                  method: 'POST',
                                  body: JSON.stringify({ rating: n }),
                                });
                                setAnswers(r.answers);
                                setActionMsg(`Rated ${n}★ (${STAR_MEANINGS[n]})!`);
                              } catch (e: any) {
                                setActionErr(e.message);
                              }
                            }}
                            title={`${n} Star${n > 1 ? 's' : ''} = ${STAR_MEANINGS[n]}`}
                            className="p-1 transition-transform hover:scale-125 focus:outline-none"
                          >
                            <Star
                              className={`w-5 h-5 transition-colors ${
                                n <= displayStar ? 'text-amber-400 fill-amber-400' : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Comments below Answer */}
                  <div className="pt-2 space-y-2.5">
                    {(a.comments || []).map((c: any) => (
                      <div key={c.id} className="pl-3 border-l-2 border-slate-200 dark:border-slate-700 text-xs space-y-0.5 flex items-start justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{c.author_name}</span>
                          <span className="text-slate-400 ml-1.5">Lvl {c.author_level} · {new Date(c.created_at).toLocaleString()}</span>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5">{c.content}</p>
                        </div>
                        {c.author_id !== user.id && (
                          <button
                            type="button"
                            onClick={() => setReportTarget({ type: 'comment', id: c.id })}
                            className="text-slate-400 hover:text-rose-600 shrink-0"
                            title="Report comment"
                          >
                            <Flag className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const txt = (commentInputs[a.id] || '').trim();
                        if (txt.length < 2) return;
                        setActionErr('');
                        try {
                          const r = await apiFetch<{ answers: any[] }>(`/api/doubts/answers/${a.id}/comments`, {
                            method: 'POST',
                            body: JSON.stringify({ content: txt }),
                          });
                          setAnswers(r.answers);
                          setCommentInputs((p) => ({ ...p, [a.id]: '' }));
                        } catch (err: any) {
                          setActionErr(err.message);
                        }
                      }}
                      className="flex gap-2 pt-1"
                    >
                      <input
                        value={commentInputs[a.id] || ''}
                        onChange={(e) => setCommentInputs((p) => ({ ...p, [a.id]: e.target.value }))}
                        placeholder="Ask for clarification or comment..."
                        className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                      <button type="submit" className="px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-xs font-semibold">
                        Comment
                      </button>
                    </form>
                  </div>
                </div>
              );
            })
          )}

          {/* Report Modal / Inline Box */}
          {reportTarget && (
            <div className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-2xl p-5 space-y-3">
              <h4 className="font-bold text-sm flex items-center gap-2 text-rose-600">
                <Flag className="w-4 h-4" /> Report {reportTarget.type}
              </h4>
              <select
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {REPORT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <textarea
                rows={2}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Optional details for moderators..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setActionErr('');
                    setActionMsg('');
                    try {
                      await apiFetch('/api/doubts/report', {
                        method: 'POST',
                        body: JSON.stringify({
                          targetType: reportTarget.type,
                          targetId: reportTarget.id,
                          category: reportCategory,
                          details: reportDetails,
                        }),
                      });
                      setReportTarget(null);
                      setReportDetails('');
                      setActionMsg('Report submitted for review.');
                    } catch (e: any) {
                      setActionErr(e.message);
                    }
                  }}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  Submit Report
                </button>
                <button type="button" onClick={() => setReportTarget(null)} className="px-4 py-1.5 rounded-xl border text-xs">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Submit Community Answer Form */}
          {!isAuthor && !answers.some((a) => a.author_id === user.id) && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setActionErr('');
                setActionMsg('');
                setAnswerLoading(true);
                try {
                  const localDate = new Date().toLocaleDateString('en-CA');
                  const r = await apiFetch<any>(`/api/doubts/${detail.id}/answers`, {
                    method: 'POST',
                    body: JSON.stringify({ content: answerContent, localDate }),
                  });
                  setAnswers(r.answers);
                  setAnswerContent('');
                  setActionMsg('Answer submitted! You earned +5 XP.');
                  if (r.unlocked?.length) onBadgesUnlocked(r.unlocked);
                } catch (err: any) {
                  setActionErr(err.message);
                } finally {
                  setAnswerLoading(false);
                }
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3"
            >
              <h3 className="font-bold text-sm">Your Answer (+5 XP)</h3>
              <textarea
                required
                minLength={10}
                rows={4}
                value={answerContent}
                onChange={(e) => setAnswerContent(e.target.value)}
                placeholder="Write a clear, helpful explanation (at least 10 characters)..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                disabled={answerLoading}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {answerLoading ? 'Submitting...' : 'Post Answer'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Doubts & Peer Helpers</h1>
          <p className="text-sm text-slate-500">Browse active doubts, answer any question to earn XP, or review your resolved history.</p>
        </div>
        <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            ['active', 'Active Doubts'],
            ['mine', 'My Doubts'],
            ['history', 'Resolved History'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === id ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search doubts by title, topic, or subject..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
        </div>
        <button onClick={loadList} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Search</button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {doubts.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No doubts found.</p>
        ) : (
          doubts.map((d) => (
            <button key={d.id} onClick={() => onSelectDoubt(d.id)} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-4 transition">
              <div>
                <p className="font-semibold text-sm">{d.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {d.author_name} · {d.subject} · {d.topic} · {d.answers_count || 0} {d.answers_count === 1 ? 'answer' : 'answers'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {d.has_accepted_answer && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    Solved
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                  {d.status}
                </span>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

export const AiBuddyPage: React.FC<{
  onBadgesUnlocked: (badges: any[]) => void;
}> = ({ onBadgesUnlocked }) => {
  const [tab, setTab] = useState<'chat' | 'solver' | 'mcq' | 'assistant'>('chat');
  const [language, setLanguage] = useState<'English' | 'Hinglish'>('English');
  const [mode, setMode] = useState('hint');
  const [subject, setSubject] = useState('Data Structures & Algorithms');
  const [topic, setTopic] = useState('');
  const [stuckPoint, setStuckPoint] = useState('');
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const PROMPT_SUGGESTIONS = [
    'Explain Binary Search with time complexity & dry run',
    'Compare BFS vs DFS in a structured table',
    'Derive Bayes Theorem step-by-step with an example',
    'Write QuickSort in Python with edge cases',
  ];

  // Smart Solver state
  const [solveQ, setSolveQ] = useState('');
  const [solveResult, setSolveResult] = useState<any>(null);

  // MCQ Generator state
  const [mcqTopic, setMcqTopic] = useState('');
  const [mcqMaterial, setMcqMaterial] = useState('');
  const [mcqDifficulty, setMcqDifficulty] = useState('intermediate');
  const [mcqs, setMcqs] = useState<any[]>([]);
  const [mcqPicks, setMcqPicks] = useState<Record<number, number>>({});

  // Study Assistant state
  const [assistAction, setAssistAction] = useState<'summary' | 'flashcards' | 'explain_mistake' | 'revision_topics'>('summary');
  const [assistTopic, setAssistTopic] = useState('');
  const [assistMaterial, setAssistMaterial] = useState('');
  const [incorrectAns, setIncorrectAns] = useState('');
  const [correctAns, setCorrectAns] = useState('');
  const [assistResult, setAssistResult] = useState<any>(null);
  const [flippedCard, setFlippedCard] = useState<number | null>(null);

  const modes = [
    { id: 'hint', label: 'Give me a Hint' },
    { id: 'concept', label: 'Explain the Concept' },
    { id: 'step_by_step', label: 'Step-by-Step Solution' },
    { id: 'example', label: 'Give an Example' },
    { id: 'practice', label: 'Practice Similar Questions' },
    { id: 'exam_prep', label: 'Exam Preparation' },
  ];

  useEffect(() => {
    apiFetch<{ history: any[] }>('/api/ai/history').then((r) => setHistory(r.history)).catch(() => {});
  }, []);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setError('');
    setLoading(true);
    try {
      const lastTurn = history[0];
      const followUpContext = lastTurn ? `Q: ${lastTurn.prompt}\nA: ${String(lastTurn.response).slice(0, 400)}` : '';
      const res = await apiFetch<any>('/api/ai/buddy', {
        method: 'POST',
        body: JSON.stringify({ mode, subject, topic, stuckPoint, prompt, language, followUpContext }),
      });
      setHistory((prev) => [{ id: res.id, mode, prompt, response: res.response, provider: res.provider }, ...prev]);
      setPrompt('');
      if (res.unlocked?.length) onBadgesUnlocked(res.unlocked);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const regenerate = async (item: any) => {
    if (loading || !item?.prompt) return;
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/ai/buddy', {
        method: 'POST',
        body: JSON.stringify({
          mode: item.mode || mode,
          subject,
          topic,
          stuckPoint,
          prompt: item.prompt,
          language,
        }),
      });
      setHistory((prev) => [{ id: res.id, mode: item.mode || mode, prompt: item.prompt, response: res.response, provider: res.provider }, ...prev]);
      if (res.unlocked?.length) onBadgesUnlocked(res.unlocked);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const copyResponse = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const runSolver = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/ai/solve', {
        method: 'POST',
        body: JSON.stringify({ question: solveQ, subject, topic, language }),
      });
      setSolveResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const runMcq = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/ai/mcq', {
        method: 'POST',
        body: JSON.stringify({ topic: mcqTopic, material: mcqMaterial, difficulty: mcqDifficulty, count: 4, language }),
      });
      setMcqs(res.questions || []);
      setMcqPicks({});
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const runAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/ai/study-assistant', {
        method: 'POST',
        body: JSON.stringify({
          action: assistAction,
          topic: assistTopic,
          material: assistMaterial,
          incorrectAnswer: incorrectAns,
          correctAnswer: correctAns,
          language,
        }),
      });
      setAssistResult(res);
      setFlippedCard(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Sparkles className="w-6 h-6 text-indigo-600" /> AI Study Buddy</h1>
          <p className="text-sm text-slate-500">Gemini-powered tutor, smart doubt solver, MCQ generator, and revision assistant.</p>
        </div>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as 'English' | 'Hinglish')}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium"
        >
          <option value="English">English</option>
          <option value="Hinglish">Hinglish</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
        {[
          ['chat', 'Study Chat'],
          ['solver', 'Smart Doubt Solver'],
          ['mcq', 'MCQ Generator'],
          ['assistant', 'Study Assistant'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => { setError(''); setTab(id as any); }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === id ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {tab === 'chat' && (
        <>
          <div className="flex flex-wrap gap-2">
            {modes.map((m) => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  mode === m.id ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <form onSubmit={ask} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
              <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic (e.g. Binary Search)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
            </div>
            <input value={stuckPoint} onChange={(e) => setStuckPoint(e.target.value)} placeholder="Where exactly are you stuck? (optional)" className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
            <textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ask a question or follow-up..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPrompt(s)}
                  className="text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200/80 dark:border-slate-700 transition"
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-3 pt-1">
              <button type="submit" disabled={loading || !prompt.trim()} className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60 transition inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                {loading ? 'Thinking...' : 'Ask AI Study Buddy'}
              </button>
              <span className="text-[11px] text-slate-400">Supports Markdown, LaTeX math &amp; code highlighting</span>
            </div>
          </form>

          {loading && (
            <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 rounded-2xl p-4 flex items-center gap-3 shadow-sm">
              <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Bot className="w-4 h-4 animate-pulse" />
              </div>
              <div className="space-y-1 flex-1">
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">AI Study Buddy is crafting your explanation...</p>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {history.length === 0 && !loading && (
              <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2">
                <Bot className="w-8 h-8 text-indigo-500 mx-auto" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Ready to help you master any concept</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">Pick a study mode above or click one of the suggested prompts to get structured explanations, formulas, and code examples.</p>
              </div>
            )}
            {history.map((h) => (
              <div key={h.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 uppercase font-semibold tracking-wide text-[11px]">
                      {String(h.mode || '').replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px]">{h.provider}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyResponse(String(h.id), String(h.response || ''))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition text-[11px] font-medium"
                    >
                      {copiedId === String(h.id) ? <><Check className="w-3 h-3 text-emerald-500" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => regenerate(h)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition text-[11px] font-medium disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" /> Regenerate
                    </button>
                  </div>
                </div>

                {/* User Message */}
                <div className="flex justify-end">
                  <div className="max-w-[90%] sm:max-w-[80%] flex items-start gap-2.5 bg-indigo-600 text-white px-4 py-2.5 rounded-2xl rounded-tr-sm shadow-sm">
                    <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{h.prompt}</p>
                    <UserIcon className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
                  </div>
                </div>

                {/* AI Response */}
                <div className="flex items-start gap-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-4 rounded-2xl rounded-tl-sm">
                  <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Suspense fallback={<div className="h-12 rounded-xl bg-slate-200/70 dark:bg-slate-700/50 animate-pulse" />}>
                      <MarkdownRenderer content={String(h.response || '')} />
                    </Suspense>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'solver' && (
        <div className="space-y-4">
          <form onSubmit={runSolver} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <textarea rows={3} required value={solveQ} onChange={(e) => setSolveQ(e.target.value)} placeholder="Paste your academic problem or question..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <button type="submit" disabled={loading} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60">
              {loading ? 'Solving...' : 'Solve & Explain'}
            </button>
          </form>
          {solveResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-sm">
              {solveResult.ambiguous && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs">
                  <strong>Clarification needed:</strong> {solveResult.clarificationQuestion}
                </div>
              )}
              <p className="font-medium">{solveResult.summary}</p>
              {solveResult.steps?.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase text-slate-400 mb-1">Solution Steps</h4>
                  <ol className="list-decimal pl-5 space-y-1">
                    {solveResult.steps.map((s: string, i: number) => <li key={i}>{s}</li>)}
                  </ol>
                </div>
              )}
              {solveResult.formulas?.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase text-slate-400 mb-1">Key Formulas</h4>
                  <div className="flex flex-wrap gap-2">
                    {solveResult.formulas.map((f: string, i: number) => <code key={i} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-xs">{f}</code>)}
                  </div>
                </div>
              )}
              {solveResult.example && <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl"><strong>Example:</strong> {solveResult.example}</p>}
            </div>
          )}
        </div>
      )}

      {tab === 'mcq' && (
        <div className="space-y-4">
          <form onSubmit={runMcq} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={mcqTopic} onChange={(e) => setMcqTopic(e.target.value)} placeholder="Topic (e.g. Normalization in DBMS)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              <select value={mcqDifficulty} onChange={(e) => setMcqDifficulty(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <textarea rows={3} value={mcqMaterial} onChange={(e) => setMcqMaterial(e.target.value)} placeholder="Or paste study notes / paragraph here..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <button type="submit" disabled={loading} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60">
              {loading ? 'Generating...' : 'Generate MCQs'}
            </button>
          </form>

          {mcqs.map((q, qi) => (
            <div key={qi} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
              <p className="font-semibold text-sm">{qi + 1}. {q.question}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options?.map((opt: string, oi: number) => {
                  const picked = mcqPicks[qi];
                  const isCorrect = picked !== undefined && oi === q.correctIndex;
                  const isWrong = picked === oi && oi !== q.correctIndex;
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setMcqPicks({ ...mcqPicks, [qi]: oi })}
                      className={`text-left px-3 py-2 rounded-xl border text-xs font-medium ${
                        isCorrect ? 'bg-emerald-50 border-emerald-500 text-emerald-800' : isWrong ? 'bg-rose-50 border-rose-500 text-rose-800' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {mcqPicks[qi] !== undefined && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg">{q.explanation}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'assistant' && (
        <div className="space-y-4">
          <form onSubmit={runAssistant} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={assistAction} onChange={(e) => setAssistAction(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                <option value="summary">Summary &amp; Revision Notes</option>
                <option value="flashcards">Generate Flashcards</option>
                <option value="explain_mistake">Explain Incorrect Answer</option>
                <option value="revision_topics">Suggest Revision Topics</option>
              </select>
              <input value={assistTopic} onChange={(e) => setAssistTopic(e.target.value)} placeholder="Topic (e.g. Deadlocks in OS)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>
            <textarea rows={3} value={assistMaterial} onChange={(e) => setAssistMaterial(e.target.value)} placeholder="Paste notes or context..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            {assistAction === 'explain_mistake' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={incorrectAns} onChange={(e) => setIncorrectAns(e.target.value)} placeholder="Your incorrect answer" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                <input value={correctAns} onChange={(e) => setCorrectAns(e.target.value)} placeholder="Correct answer (optional)" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
            )}
            <button type="submit" disabled={loading} className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60">
              {loading ? 'Generating...' : 'Run Study Assistant'}
            </button>
          </form>

          {assistResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 text-sm">
              <h3 className="font-bold text-base">{assistResult.title}</h3>
              {assistResult.summary && <p>{assistResult.summary}</p>}
              {assistResult.bulletPoints?.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
                  {assistResult.bulletPoints.map((b: string, i: number) => <li key={i}>{b}</li>)}
                </ul>
              )}
              {assistResult.flashcards?.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {assistResult.flashcards.map((fc: any, i: number) => (
                    <button
                      type="button"
                      key={i}
                      onClick={() => setFlippedCard(flippedCard === i ? null : i)}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-left"
                    >
                      <p className="text-[11px] uppercase text-indigo-600 font-semibold mb-1">{flippedCard === i ? 'Answer' : 'Tap to flip'}</p>
                      <p className="font-medium text-xs">{flippedCard === i ? fc.back : fc.front}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
