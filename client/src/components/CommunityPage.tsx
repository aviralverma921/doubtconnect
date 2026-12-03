import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Building2,
  GraduationCap,
  UserPlus,
  UserCheck,
  UserX,
  Clock,
  Eye,
  Swords,
  Award,
  X,
  Loader2,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { apiFetch } from '../api';

interface Mate {
  id: string;
  full_name: string;
  username: string | null;
  avatar_url?: string;
  role: string;
  education_level: string;
  college_name: string;
  university_name: string;
  country: string;
  state: string;
  city: string;
  course: string;
  stream_branch: string;
  department: string;
  academic_year: string;
  semester: string;
  bio: string;
  skills: string[];
  interests: string[];
  langs: string[];
  badges: { name: string; rarity: string }[];
  availability: string;
  is_verified_helper: boolean;
  online_status: boolean | null;
  allow_requests: boolean;
  xp: number;
  reputation: number;
  level: number;
  title: string;
  connection: { id: string; status: string; direction: string } | null;
}

const EMPTY_FILTERS = {
  q: '',
  college: '',
  course: '',
  branch: '',
  year: '',
};

export const CommunityPage: React.FC<{ onChallengeSuccess?: (msg: string) => void; myCollege?: string }> = ({
  onChallengeSuccess,
  myCollege = '',
}) => {
  const [mates, setMates] = useState<Mate[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 12;
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [connections, setConnections] = useState<any[]>([]);
  const [tab, setTab] = useState<'discover' | 'connections'>('discover');
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [toast, setToast] = useState('');

  // College autocomplete state
  const [collegeInput, setCollegeInput] = useState('');
  const [instResults, setInstResults] = useState<any[]>([]);
  const [instLoading, setInstLoading] = useState(false);
  const [instOpen, setInstOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const instTimerRef = useRef<any>(null);

  const loadMates = async (f = filters, p = page) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        ...Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== '')),
        page: String(p),
        limit: String(limit),
      }).toString();
      const res = await apiFetch<{ mates: Mate[]; total: number }>(`/api/community/mates?${qs}`);
      setMates(res.mates);
      setTotal(res.total);
    } catch {
      setMates([]);
    } finally {
      setLoading(false);
    }
  };

  const loadConnections = async () => {
    try {
      const res = await apiFetch<{ connections: any[] }>('/api/community/connections');
      setConnections(res.connections);
    } catch {}
  };

  useEffect(() => {
    loadConnections();
  }, []);

  // Debounced student search whenever filters or page change
  useEffect(() => {
    const t = setTimeout(() => {
      loadMates(filters, page);
    }, 300);
    return () => clearTimeout(t);
  }, [filters, page]);

  // Debounced college autocomplete (minimum 2 characters)
  useEffect(() => {
    clearTimeout(instTimerRef.current);
    const q = collegeInput.trim();
    if (q.length < 2) {
      setInstResults([]);
      setInstLoading(false);
      return;
    }
    setInstLoading(true);
    instTimerRef.current = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          q,
          limit: '10',
        }).toString();
        const res = await apiFetch<{ institutions: any[] }>(`/api/community/institutions?${qs}`);
        setInstResults(res.institutions);
        setActiveIdx(-1);
      } catch {
        setInstResults([]);
      } finally {
        setInstLoading(false);
      }
    }, 300);
    return () => clearTimeout(instTimerRef.current);
  }, [collegeInput]);

  const selectInstitution = (name: string) => {
    setCollegeInput(name);
    setInstOpen(false);
    setPage(1);
    setFilters((prev) => ({ ...prev, college: name }));
  };

  const clearInstitution = () => {
    setCollegeInput('');
    setInstResults([]);
    setInstOpen(false);
    setPage(1);
    setFilters((prev) => ({ ...prev, college: '' }));
  };

  const clearAllFilters = () => {
    setCollegeInput('');
    setInstResults([]);
    setInstOpen(false);
    setPage(1);
    setFilters(EMPTY_FILTERS);
  };

  const sendRequest = async (receiverId: string) => {
    try {
      await apiFetch('/api/community/connections/request', {
        method: 'POST',
        body: JSON.stringify({ receiverId }),
      });
      setToast('Connection request sent!');
      loadMates();
      loadConnections();
    } catch (e: any) {
      setToast(e.message);
    }
  };

  const respond = async (id: string, accept: boolean) => {
    await apiFetch(`/api/community/connections/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
    loadMates();
    loadConnections();
  };

  const removeConn = async (id: string) => {
    await apiFetch(`/api/community/connections/${id}`, { method: 'DELETE' });
    loadMates();
    loadConnections();
  };

  const openProfile = async (id: string) => {
    try {
      const res = await apiFetch(`/api/community/profile/${id}`);
      setSelectedProfile(res);
    } catch (e: any) {
      setToast(e.message);
    }
  };

  const challengeMate = async (opponentId: string) => {
    try {
      await apiFetch('/api/games/challenges', {
        method: 'POST',
        body: JSON.stringify({ opponentId, gameType: 'Quick Maths' }),
      });
      setToast('Challenge invitation sent!');
      onChallengeSuccess?.('Challenge sent!');
    } catch (e: any) {
      setToast(e.message);
    }
  };

  const hasActiveFilters = Boolean(filters.q.trim() || filters.college.trim() || filters.course.trim() || filters.branch.trim() || filters.year.trim());
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Find Students &amp; College Mates</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Search classmates by name, @username, or college.
          </p>
        </div>
        <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            onClick={() => setTab('discover')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              tab === 'discover' ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Discover ({total})
          </button>
          <button
            onClick={() => setTab('connections')}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
              tab === 'connections' ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Connections ({connections.length})
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-sm flex justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast('')}><X className="w-4 h-4" /></button>
        </div>
      )}

      {tab === 'discover' && (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              {/* Primary Search: Name or Username */}
              <div className="relative md:col-span-6">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  value={filters.q}
                  onChange={(e) => {
                    setPage(1);
                    setFilters({ ...filters, q: e.target.value });
                  }}
                  placeholder="Search by name or @username..."
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
                {filters.q && (
                  <button
                    type="button"
                    onClick={() => { setPage(1); setFilters({ ...filters, q: '' }); }}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Primary Filter: College */}
              <div className="relative md:col-span-4">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  value={collegeInput}
                  onFocus={() => setInstOpen(true)}
                  onChange={(e) => {
                    setCollegeInput(e.target.value);
                    setInstOpen(true);
                    if (!e.target.value.trim()) {
                      setPage(1);
                      setFilters((prev) => ({ ...prev, college: '' }));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!instOpen || instResults.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveIdx((i) => Math.min(instResults.length - 1, i + 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveIdx((i) => Math.max(0, i - 1));
                    } else if (e.key === 'Enter' && activeIdx >= 0) {
                      e.preventDefault();
                      selectInstitution(instResults[activeIdx].name);
                    } else if (e.key === 'Escape') {
                      setInstOpen(false);
                    }
                  }}
                  placeholder="Filter by college..."
                  className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
                {instLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600 absolute right-3 top-3" />
                ) : (collegeInput || filters.college) ? (
                  <button
                    type="button"
                    onClick={clearInstitution}
                    aria-label="Clear college filter"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : null}

                {instOpen && collegeInput.trim().length >= 2 && (
                  <div className="absolute z-30 mt-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-60 overflow-y-auto">
                    {instLoading ? (
                      <p className="p-3 text-xs text-slate-500">Searching colleges...</p>
                    ) : instResults.length === 0 ? (
                      <p className="p-3 text-xs text-slate-500">No colleges found.</p>
                    ) : (
                      instResults.map((inst, idx) => (
                        <button
                          key={inst.id}
                          type="button"
                          onClick={() => selectInstitution(inst.name)}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 ${
                            idx === activeIdx ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''
                          }`}
                        >
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-slate-200">{inst.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {[inst.city, inst.state, inst.country].filter(Boolean).join(', ')}
                            </p>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] shrink-0 ${inst.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                            {inst.verified ? 'Verified' : 'Suggested'}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Compact Actions: My College, More Filters, Clear */}
              <div className="md:col-span-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMoreFilters((s) => !s)}
                  className={`flex-1 px-3 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                    showMoreFilters
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> More
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    title="Clear all filters"
                    className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>
            </div>

            {myCollege && filters.college !== myCollege && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => selectInstitution(myCollege)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 font-medium transition"
                >
                  <Building2 className="w-3 h-3" /> Filter by my college: {myCollege}
                </button>
              </div>
            )}

            {showMoreFilters && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={filters.branch}
                  onChange={(e) => { setPage(1); setFilters({ ...filters, branch: e.target.value }); }}
                  placeholder="Branch / Department (e.g. CSE)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <input
                  value={filters.course}
                  onChange={(e) => { setPage(1); setFilters({ ...filters, course: e.target.value }); }}
                  placeholder="Course / Degree (e.g. B.Tech)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <input
                  value={filters.year}
                  onChange={(e) => { setPage(1); setFilters({ ...filters, year: e.target.value }); }}
                  placeholder="Academic Year (e.g. 2nd Year)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : mates.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <p className="font-medium">No matching students found</p>
              <p className="text-sm text-slate-500 mt-1">Try clearing or adjusting your search filters.</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {mates.map((m) => (
                  <div key={m.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:shadow-md transition">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {m.avatar_url ? (
                            <img src={m.avatar_url} alt={m.full_name} className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700" />
                          ) : (
                            <div className="w-11 h-11 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold">
                              {m.full_name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-semibold">{m.full_name}</h3>
                              {m.username && <span className="text-xs text-slate-400">@{m.username}</span>}
                              {m.online_status !== null && (
                                <span
                                  className={`w-2 h-2 rounded-full ${m.online_status ? 'bg-emerald-500' : 'bg-slate-400'}`}
                                  title={m.online_status ? 'Online' : 'Offline'}
                                />
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              Level {m.level} · {m.title} · {m.role}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                          {m.xp} XP
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                        {m.college_name && (
                          <p className="flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 shrink-0" /> {m.college_name}
                          </p>
                        )}
                        {(m.course || m.stream_branch || m.academic_year) && (
                          <p className="flex items-center gap-1.5">
                            <GraduationCap className="w-3.5 h-3.5 shrink-0" /> {[m.course, m.stream_branch, m.academic_year].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        {(m.city || m.state || m.country) && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" /> {[m.city, m.state, m.country].filter(Boolean).join(', ')}
                          </p>
                        )}
                      </div>

                      {(m.skills.length > 0 || m.interests.length > 0 || m.badges.length > 0) && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {m.skills.slice(0, 3).map((s) => (
                            <span key={`s-${s}`} className="px-2 py-0.5 text-xs rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {s}
                            </span>
                          ))}
                          {m.interests.slice(0, 2).map((int) => (
                            <span key={`i-${int}`} className="px-2 py-0.5 text-xs rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                              {int}
                            </span>
                          ))}
                          {m.badges.slice(0, 2).map((b) => (
                            <span key={`b-${b.name}`} className="px-2 py-0.5 text-xs rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center gap-1">
                              <Award className="w-3 h-3" /> {b.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => openProfile(m.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Eye className="w-3.5 h-3.5" /> Profile
                      </button>

                      {!m.connection && m.allow_requests && (
                        <button
                          onClick={() => sendRequest(m.id)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Connect
                        </button>
                      )}
                      {m.connection?.status === 'pending' && (
                        <span className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-medium flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Pending
                        </span>
                      )}
                      {m.connection?.status === 'accepted' && (
                        <>
                          <span className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5" /> Connected
                          </span>
                          <button
                            onClick={() => challengeMate(m.id)}
                            className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-medium flex items-center gap-1"
                          >
                            <Swords className="w-3.5 h-3.5" /> Challenge
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {total > limit && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                  >
                    ← Previous
                  </button>
                  <span className="text-xs text-slate-500">Page {page} of {totalPages} ({total} students)</span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === 'connections' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {connections.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No connections yet. Discover college mates to connect!</p>
          ) : (
            connections.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-sm">{c.req_name} ↔ {c.rec_name}</p>
                  <p className="text-xs text-slate-500">Status: {c.status}</p>
                </div>
                <div className="flex gap-2">
                  {c.status === 'pending' && (
                    <>
                      <button onClick={() => respond(c.id, true)} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium">Accept</button>
                      <button onClick={() => respond(c.id, false)} className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium">Reject</button>
                    </>
                  )}
                  <button onClick={() => removeConn(c.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600">
                    <UserX className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {selectedProfile && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold">{selectedProfile.user.full_name}</h2>
                <p className="text-sm text-indigo-600 dark:text-indigo-400 font-medium">
                  Level {selectedProfile.gamification?.level || 1} · {selectedProfile.gamification?.title || 'Curious Learner'}
                </p>
              </div>
              <button onClick={() => setSelectedProfile(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 my-4 text-center">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                <p className="text-lg font-bold">{selectedProfile.gamification?.xp || 0}</p>
                <p className="text-xs text-slate-500">XP</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                <p className="text-lg font-bold">{selectedProfile.gamification?.reputation || 0}</p>
                <p className="text-xs text-slate-500">Reputation</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                <p className="text-lg font-bold">{selectedProfile.gamification?.doubts_solved || 0}</p>
                <p className="text-xs text-slate-500">Doubts Solved</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {selectedProfile.profile.college_name} · {selectedProfile.profile.course} · {selectedProfile.profile.academic_year}
            </p>
            {selectedProfile.profile.bio && <p className="mt-2 text-sm text-slate-500">{selectedProfile.profile.bio}</p>}
            {selectedProfile.expertise?.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold uppercase text-slate-400 mb-2">Subject Expertise</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedProfile.expertise.map((ex: any) => (
                    <span key={ex.subject} className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      {ex.subject}: {ex.level}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {selectedProfile.badges?.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold uppercase text-slate-400 mb-2">Achievements</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedProfile.badges.slice(0, 8).map((b: any) => (
                    <span key={b.id} className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-amber-500" /> {b.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
