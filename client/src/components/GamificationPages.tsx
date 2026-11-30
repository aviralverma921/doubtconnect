import React, { useEffect, useState } from 'react';
import { Award, Crown, Lock, Trophy, Building2, Star } from 'lucide-react';
import { apiFetch } from '../api';

const RARITY_STYLES: Record<string, string> = {
  Common: 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  Uncommon: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  Rare: 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
  Epic: 'border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  Legendary: 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  Mythic: 'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
};

export const AchievementsAndLeaderboardsPage: React.FC = () => {
  const [tab, setTab] = useState<'badges' | 'leaderboards' | 'weekly' | 'championship'>('badges');
  const [badges, setBadges] = useState<any[]>([]);
  const [catFilter, setCatFilter] = useState('All');
  const [lbType, setLbType] = useState('global');
  const [lbCollege, setLbCollege] = useState('');
  const [entries, setEntries] = useState<any[]>([]);
  const [awards, setAwards] = useState<any[]>([]);
  const [colleges, setColleges] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ badges: any[] }>('/api/gamification/badges').then((r) => setBadges(r.badges)).catch(() => {});
    apiFetch<{ awards: any[] }>('/api/gamification/student-of-week').then((r) => setAwards(r.awards)).catch(() => {});
    apiFetch<{ colleges: any[] }>('/api/gamification/championship').then((r) => setColleges(r.colleges)).catch(() => {});
  }, []);

  useEffect(() => {
    const qs = new URLSearchParams({ type: lbType, ...(lbCollege ? { college: lbCollege } : {}) }).toString();
    apiFetch<{ entries: any[] }>(`/api/gamification/leaderboards?${qs}`).then((r) => setEntries(r.entries)).catch(() => {});
  }, [lbType, lbCollege]);

  const categories = ['All', 'Problem Solver', 'Academic', 'Community', 'Consistency', 'Rare'];
  const shownBadges = badges.filter((b) => catFilter === 'All' || b.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Achievements, Leaderboards & Awards</h1>
          <p className="text-sm text-slate-500">Server-verified badges, subject expertise, Student of the Week, and Inter-College Championship.</p>
        </div>
        <div className="flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            ['badges', 'Badges'],
            ['leaderboards', 'Leaderboards'],
            ['weekly', 'Student of Week'],
            ['championship', 'Colleges'],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                tab === id ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'badges' && (
        <>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCatFilter(c)}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${
                  catFilter === c ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shownBadges.map((b) => (
              <div
                key={b.id}
                className={`border rounded-2xl p-4 space-y-2.5 transition ${
                  b.unlocked ? RARITY_STYLES[b.rarity] || '' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    {b.unlocked ? <Award className="w-5 h-5 text-amber-500" /> : <Lock className="w-5 h-5 text-slate-400" />}
                    <div>
                      <h3 className="font-bold text-sm">{b.name}</h3>
                      <span className="text-[11px] uppercase tracking-wider font-semibold">{b.rarity} · +{b.xp_reward} XP</span>
                    </div>
                  </div>
                </div>
                <p className="text-xs opacity-85">{b.description}</p>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>Progress</span>
                    <span>{b.progress} / {b.target}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div className="h-full bg-indigo-600" style={{ width: `${Math.min(100, (b.progress / b.target) * 100)}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'leaderboards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              ['global', 'Global'],
              ['college', 'College'],
              ['weekly', 'Weekly'],
              ['monthly', 'Monthly'],
              ['coding', 'Coding'],
              ['solver', 'Problem Solver'],
              ['academic', 'Academic'],
              ['helper', 'Community Helper'],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setLbType(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  lbType === id ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
            <input
              value={lbCollege}
              onChange={(e) => setLbCollege(e.target.value)}
              placeholder="Filter by college..."
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {entries.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No entries yet.</p>
            ) : (
              entries.map((e, idx) => (
                <div key={e.id} className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                      idx === 0 ? 'bg-amber-100 text-amber-700' : idx === 1 ? 'bg-slate-200 text-slate-700' : idx === 2 ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}>
                      {idx < 3 ? <Crown className="w-4 h-4" /> : idx + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-sm">{e.full_name}</p>
                      <p className="text-xs text-slate-500">Lvl {e.level} · {e.title} {e.college_name ? `· ${e.college_name}` : ''}</p>
                    </div>
                  </div>
                  <span className="font-bold text-indigo-600 text-sm">{e.rank_score} pts</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'weekly' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {awards.map((a) => (
            <div key={a.category} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <div className="flex items-center gap-2 text-amber-500 mb-2">
                <Trophy className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wider">{a.category}</span>
              </div>
              {a.winner ? (
                <>
                  <p className="text-lg font-bold">{a.winner.full_name}</p>
                  <p className="text-xs text-slate-500">Score: {a.winner.metric}</p>
                </>
              ) : (
                <p className="text-sm text-slate-400">No qualifying activity yet this week.</p>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'championship' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {colleges.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No colleges registered yet.</p>
          ) : (
            colleges.map((c, i) => (
              <div key={c.id} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Building2 className="w-5 h-5 text-indigo-600" />
                  <div>
                    <p className="font-semibold text-sm">{i + 1}. {c.name}</p>
                    <p className="text-xs text-slate-500">{c.members} students · {c.city || 'Campus'}</p>
                  </div>
                </div>
                <span className="font-bold text-indigo-600 text-sm flex items-center gap-1"><Star className="w-4 h-4" /> {c.total_points} pts</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
