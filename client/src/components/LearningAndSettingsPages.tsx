import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Clock,
  Trash2,
  Send,
  Bell,
  Shield,
  Save,
  Play,
  Square,
  Award,
  Flame,
  Star,
  Trophy,
  ThumbsUp,
} from 'lucide-react';
import { apiFetch, Gamification, User, UserProfile } from '../api';

export const MyLearningPage: React.FC<{
  onBadgesUnlocked: (b: any[]) => void;
}> = ({ onBadgesUnlocked }) => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [runningMins, setRunningMins] = useState(0);

  const load = async () => {
    const [p, f] = await Promise.all([
      apiFetch<{ tasks: any[] }>('/api/learning/planner'),
      apiFetch<{ sessions: any[] }>('/api/learning/focus'),
    ]);
    setTasks(p.tasks);
    setSessions(f.sessions);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) {
      if (runningMins > 0) {
        const mins = runningMins;
        setRunningMins(0);
        apiFetch<any>('/api/learning/focus', { method: 'POST', body: JSON.stringify({ minutes: mins }) })
          .then((r) => {
            if (r.unlocked?.length) onBadgesUnlocked(r.unlocked);
            load();
          })
          .catch(() => {});
      }
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/learning/planner', { method: 'POST', body: JSON.stringify({ title, dueDate }) });
    setTitle('');
    setDueDate('');
    load();
  };

  const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const totalMins = sessions.reduce((a, b) => a + b.minutes, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Learning</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><Clock className="w-5 h-5 text-indigo-600" /> Focus Timer ({totalMins} min this week)</h2>
          <div className="text-5xl font-bold text-center py-6 font-mono">
            {secondsLeft > 0 ? fmt(secondsLeft) : '25:00'}
          </div>
          <div className="flex justify-center gap-2">
            {secondsLeft > 0 ? (
              <button onClick={() => { setRunningMins(0); setSecondsLeft(0); }} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold flex items-center gap-1.5">
                <Square className="w-4 h-4" /> Stop
              </button>
            ) : (
              [25, 15, 5].map((m) => (
                <button
                  key={m}
                  onClick={() => { setRunningMins(m); setSecondsLeft(m * 60); }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-1.5"
                >
                  <Play className="w-4 h-4" /> {m}m
                </button>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2"><CheckSquare className="w-5 h-5 text-emerald-600" /> Study Planner</h2>
          <form onSubmit={addTask} className="flex gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add study task..." className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Add</button>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">No tasks yet.</p>
            ) : (
              tasks.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(t.done)}
                      onChange={async () => {
                        await apiFetch(`/api/learning/planner/${t.id}`, { method: 'PATCH' });
                        load();
                      }}
                      className="rounded text-indigo-600"
                    />
                    <span className={t.done ? 'line-through text-slate-400' : ''}>{t.title}</span>
                  </label>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/learning/planner/${t.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const MessagesPage: React.FC<{ user: User }> = ({ user }) => {
  const [connections, setConnections] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [activePeerId, setActivePeerId] = useState('');
  const [text, setText] = useState('');

  const load = async () => {
    const [c, m] = await Promise.all([
      apiFetch<{ connections: any[] }>('/api/community/connections'),
      apiFetch<{ messages: any[] }>('/api/doubts/direct/threads'),
    ]);
    const accepted = c.connections.filter((x) => x.status === 'accepted').map((x) => ({
      id: x.requester_id === user.id ? x.receiver_id : x.requester_id,
      name: x.requester_id === user.id ? x.rec_name : x.req_name,
    }));
    setConnections(accepted);
    if (!activePeerId && accepted.length > 0) setActivePeerId(accepted[0].id);
    setMessages(m.messages);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const thread = messages.filter(
    (m) => (m.sender_id === user.id && m.recipient_id === activePeerId) || (m.sender_id === activePeerId && m.recipient_id === user.id)
  );

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeerId || !text.trim()) return;
    await apiFetch('/api/doubts/direct/send', { method: 'POST', body: JSON.stringify({ recipientId: activePeerId, content: text }) });
    setText('');
    load();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Messages</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[420px]">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-1">
          <p className="text-xs font-semibold uppercase text-slate-400 px-2 py-1">Connected Mates</p>
          {connections.length === 0 ? (
            <p className="text-xs text-slate-500 p-2">Connect with students in College Community to chat.</p>
          ) : (
            connections.map((c) => (
              <button
                key={c.id}
                onClick={() => setActivePeerId(c.id)}
                className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium ${activePeerId === c.id ? 'bg-indigo-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                {c.name}
              </button>
            ))
          )}
        </div>
        <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="space-y-2 overflow-y-auto max-h-80">
            {thread.map((m) => (
              <div key={m.id} className={`p-3 rounded-xl max-w-[75%] text-sm ${m.sender_id === user.id ? 'ml-auto bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {m.content}
              </div>
            ))}
          </div>
          {activePeerId && (
            <form onSubmit={send} className="flex gap-2 mt-4">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message..." className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center gap-1">
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC<{ onRead: () => void }> = ({ onRead }) => {
  const [list, setList] = useState<any[]>([]);
  const load = async () => {
    const res = await apiFetch<{ notifications: any[] }>('/api/learning/notifications');
    setList(res.notifications);
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="w-6 h-6 text-indigo-600" /> Notifications</h1>
        <button
          onClick={async () => {
            await apiFetch('/api/learning/notifications/read', { method: 'POST', body: JSON.stringify({}) });
            load();
            onRead();
          }}
          className="text-xs font-semibold text-indigo-600 hover:underline"
        >
          Mark all as read
        </button>
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {list.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">You&apos;re all caught up!</p>
        ) : (
          list.map((n) => (
            <div key={n.id} className={`p-4 ${n.is_read ? 'opacity-65' : ''}`}>
              <p className="font-semibold text-sm">{n.title}</p>
              <p className="text-xs text-slate-500 mt-0.5">{n.body}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const ProfileAndSettingsPage: React.FC<{
  mode: 'profile' | 'settings';
  user: User;
  profile: UserProfile | null;
  gamification: Gamification | null;
  onUpdated: () => void;
}> = ({ mode, user, profile, gamification, onUpdated }) => {
  const [fullName, setFullName] = useState(user.full_name);
  const [collegeName, setCollegeName] = useState(profile?.college_name || '');
  const [city, setCity] = useState(profile?.city || '');
  const [course, setCourse] = useState(profile?.course || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [skillsStr, setSkillsStr] = useState(() => (JSON.parse(profile?.skills_json || '[]') as string[]).join(', '));
  const [langsStr, setLangsStr] = useState(() => (JSON.parse(profile?.langs_json || '[]') as string[]).join(', '));
  const [availability, setAvailability] = useState(profile?.availability || 'Available');
  const [privacy, setPrivacy] = useState(() => JSON.parse(profile?.privacy_json || '{"showInSearch":true,"allowRequests":true,"showOnline":true,"publicProfile":true}'));
  const [activeFrame, setActiveFrame] = useState(profile?.active_frame || 'default');
  const [savedMsg, setSavedMsg] = useState('');
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    if (mode === 'profile') {
      apiFetch<any>('/api/gamification/profile-stats').then(setStats).catch(() => {});
    }
  }, [mode]);

  const cosmetics: string[] = JSON.parse(gamification?.unlocked_cosmetics_json || '["default","indigo"]');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/community/profile', {
      method: 'PUT',
      body: JSON.stringify({
        fullName,
        collegeName,
        city,
        course,
        bio,
        skills: skillsStr.split(',').map((s) => s.trim()).filter(Boolean),
        langs: langsStr.split(',').map((s) => s.trim()).filter(Boolean),
        availability,
        privacy,
        activeFrame,
      }),
    });
    setSavedMsg('Saved!');
    onUpdated();
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">{mode === 'profile' ? 'My Profile & Contribution Dashboard' : 'Privacy & Settings'}</h1>
      {savedMsg && <p className="p-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm">{savedMsg}</p>}

      {mode === 'profile' && stats && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                  Level {stats.level} · {stats.title}
                </span>
                <p className="text-2xl font-extrabold mt-2">{stats.totalXp} XP</p>
                <p className="text-xs text-slate-500">{stats.reputation} Reputation</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold flex items-center justify-end gap-1.5 text-amber-600">
                  <Flame className="w-4 h-4" /> {stats.currentStreak}d Current Streak
                </p>
                <p className="text-xs text-slate-500">Longest: {stats.longestStreak} days</p>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-500 mb-1">
                <span>Level Progress</span>
                <span>
                  {stats.nextLevelXp > stats.currentMinXp
                    ? `${stats.totalXp} / ${stats.nextLevelXp} XP`
                    : 'Max Level Reached'}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{
                    width: `${
                      stats.nextLevelXp > stats.currentMinXp
                        ? Math.min(100, Math.round(((stats.totalXp - stats.currentMinXp) / (stats.nextLevelXp - stats.currentMinXp)) * 100))
                        : 100
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500">Questions Asked</p>
                <p className="text-lg font-bold">{stats.questionsAsked}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500">Answers Given</p>
                <p className="text-lg font-bold">{stats.answersSubmitted}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 flex items-center gap-1"><Trophy className="w-3 h-3 text-emerald-500" /> Accepted</p>
                <p className="text-lg font-bold text-emerald-600">{stats.acceptedAnswers}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 flex items-center gap-1"><Star className="w-3 h-3 text-amber-500" /> Avg Rating</p>
                <p className="text-lg font-bold">{stats.avgRatingReceived > 0 ? stats.avgRatingReceived.toFixed(1) : '—'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[11px] text-slate-500 flex items-center gap-1"><ThumbsUp className="w-3 h-3 text-indigo-500" /> Helpful Votes</p>
                <p className="text-lg font-bold">{stats.totalHelpfulVotes}</p>
              </div>
            </div>
          </div>

          {/* 30-Day Contribution Streak Calendar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2"><Flame className="w-4 h-4 text-amber-500" /> 30-Day Contribution Activity</h3>
            <div className="grid grid-cols-10 sm:grid-cols-15 gap-1.5">
              {Array.from({ length: 30 }).map((_, idx) => {
                const d = new Date(Date.now() - (29 - idx) * 86400000).toISOString().slice(0, 10);
                const hit = (stats.streakCalendar || []).find((s: any) => s.activity_date === d);
                const cnt = hit?.answers_count || 0;
                return (
                  <div
                    key={d}
                    title={`${d}: ${cnt} answer${cnt === 1 ? '' : 's'}`}
                    className={`h-5 rounded-md border ${
                      cnt >= 3
                        ? 'bg-emerald-600 border-emerald-700'
                        : cnt > 0
                          ? 'bg-emerald-400 border-emerald-500'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
              <h3 className="font-bold text-sm">Most Helpful Subjects</h3>
              {stats.mostHelpfulSubjects?.length ? (
                stats.mostHelpfulSubjects.map((s: any) => (
                  <div key={s.subject} className="flex justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800 last:border-none">
                    <span className="font-medium">{s.subject}</span>
                    <span className="text-indigo-600 font-semibold">{s.xp} XP · {s.level}</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">Answer doubts to build subject expertise.</p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
              <h3 className="font-bold text-sm">Recent XP Activity</h3>
              {stats.recentXpActivity?.length ? (
                stats.recentXpActivity.slice(0, 5).map((x: any) => (
                  <div key={x.id} className="flex justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800 last:border-none gap-2">
                    <span className="truncate text-slate-600 dark:text-slate-300">{x.description}</span>
                    <span className={`font-bold shrink-0 ${x.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {x.amount >= 0 ? `+${x.amount}` : x.amount} XP
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400">No XP transactions yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
      <form onSubmit={save} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        {mode === 'profile' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Full Name</label>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">College</label>
                <input value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">City</label>
                <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Course</label>
                <input value={course} onChange={(e) => setCourse(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Bio</label>
              <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Subjects / Skills you can help with (comma-separated)</label>
              <input value={skillsStr} onChange={(e) => setSkillsStr(e.target.value)} placeholder="Binary Search, SQL Joins, DBMS" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Languages</label>
                <input value={langsStr} onChange={(e) => setLangsStr(e.target.value)} placeholder="C++, Python, Java" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Availability</label>
                <select value={availability} onChange={(e) => setAvailability(e.target.value as any)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                  <option>Available</option>
                  <option>Busy</option>
                  <option>Offline</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 flex items-center gap-1.5"><Award className="w-4 h-4 text-amber-500" /> Unlocked Profile Frame</label>
              <select value={activeFrame} onChange={(e) => setActiveFrame(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                {cosmetics.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <h3 className="font-semibold flex items-center gap-2"><Shield className="w-4 h-4 text-indigo-600" /> Privacy Controls</h3>
            {[
              ['showInSearch', 'Appear in "Find Your College Mates" search results'],
              ['allowRequests', 'Allow other students to send me connection requests'],
              ['showOnline', 'Show my online/offline status'],
              ['publicProfile', 'Allow other students to view my public profile'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy[key] !== false}
                  onChange={(e) => setPrivacy({ ...privacy, [key]: e.target.checked })}
                  className="rounded text-indigo-600"
                />
                {label}
              </label>
            ))}
          </div>
        )}
        <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold flex items-center gap-2">
          <Save className="w-4 h-4" /> Save Changes
        </button>
      </form>

      {mode === 'settings' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
          <h3 className="font-semibold flex items-center gap-2"><Send className="w-4 h-4 text-sky-500" /> Connected Telegram Account</h3>
          {user.telegram_id ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              Telegram linked (ID: {user.telegram_id}).
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-slate-500">Link your Telegram account for one-tap sign-in.</p>
              <button
                type="button"
                onClick={async () => {
                  const p = await apiFetch<any>('/api/auth/providers').catch(() => null);
                  if (!p?.telegram || !p.telegramBotUsername) {
                    setSavedMsg('Telegram Login is not configured on this server yet.');
                    return;
                  }
                  const slot = document.getElementById('tg-link-slot');
                  if (slot && slot.childElementCount === 0) {
                    const s = document.createElement('script');
                    s.src = 'https://telegram.org/js/telegram-widget.js?22';
                    s.async = true;
                    s.setAttribute('data-telegram-login', p.telegramBotUsername);
                    s.setAttribute('data-size', 'medium');
                    s.setAttribute('data-auth-url', `${window.location.origin}/api/auth/telegram/link-callback`);
                    s.setAttribute('data-request-access', 'write');
                    slot.appendChild(s);
                  }
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Link Telegram Account
              </button>
              <div id="tg-link-slot" className="pt-2" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
