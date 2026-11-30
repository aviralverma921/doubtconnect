import React, { useEffect, useState } from 'react';
import {
  Brain,
  Calculator,
  Code2,
  FlaskConical,
  Puzzle,
  Trophy,
  Timer,
  Sparkles,
  CheckCircle2,
  XCircle,
  Swords,
} from 'lucide-react';
import { apiFetch } from '../api';

type GameSlug = 'memory-challenge' | 'formula-master' | 'quick-maths' | 'logic-master' | 'coding-challenge' | 'quiz-arena';

interface Question {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  category: string;
  difficulty: string;
}

const FORMULA_BANK: Question[] = [
  { category: 'Mathematics', difficulty: 'beginner', prompt: 'Quadratic formula for ax^2 + bx + c = 0:', options: ['(-b ± √(b² - 4ac)) / 2a', '(-b ± √(b² + 4ac)) / 2a', '(b ± √(b² - 4ac)) / a', '(-b ± √(4ac - b²)) / 2a'], correct: 0, explanation: 'Discriminant is b² - 4ac, divided by 2a.' },
  { category: 'Mathematics', difficulty: 'intermediate', prompt: 'Sum of first n natural numbers:', options: ['n(n + 1) / 2', 'n(n - 1) / 2', 'n² / 2', '2n + 1'], correct: 0, explanation: 'Gauss formula: 1 + 2 + ... + n = n(n + 1) / 2.' },
  { category: 'Physics', difficulty: 'beginner', prompt: 'Kinetic energy of a body of mass m and velocity v:', options: ['(1/2)mv²', 'mv²', 'mgh', 'mv'], correct: 0, explanation: 'Translational kinetic energy is KE = 0.5 * m * v².' },
  { category: 'Physics', difficulty: 'intermediate', prompt: 'Gravitational force between two masses m₁ and m₂ at distance r:', options: ['G·m₁·m₂ / r²', 'G·m₁·m₂ / r', 'm₁·m₂ / r²', 'G·(m₁ + m₂) / r²'], correct: 0, explanation: 'Newton’s law of universal gravitation follows an inverse-square law.' },
  { category: 'Chemistry', difficulty: 'beginner', prompt: 'Ideal Gas Law:', options: ['PV = nRT', 'P + V = nRT', 'PV = mgh', 'P/V = nRT'], correct: 0, explanation: 'Pressure × Volume = moles × gas constant × Temperature (Kelvin).' },
  { category: 'Computer Science', difficulty: 'beginner', prompt: 'Time complexity of Binary Search on a sorted array of size n:', options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'], correct: 0, explanation: 'Each comparison halves the remaining search interval.' },
  { category: 'Engineering Mathematics', difficulty: 'advanced', prompt: 'Euler’s identity:', options: ['e^(iπ) + 1 = 0', 'e^(iπ) - 1 = 0', 'e^(π) + i = 0', 'e^(iπ/2) + 1 = 0'], correct: 0, explanation: 'Since e^(iθ) = cos θ + i sin θ, at θ = π we get -1 + 1 = 0.' },
];

const LOGIC_BANK: Question[] = [
  { category: 'Number Patterns', difficulty: 'beginner', prompt: 'Find the next number: 2, 6, 12, 20, 30, ?', options: ['42', '40', '36', '44'], correct: 0, explanation: 'Differences are +4, +6, +8, +10, so next is +12 -> 42.' },
  { category: 'Sequence Completion', difficulty: 'intermediate', prompt: 'Find the next number: 3, 9, 27, 81, ?', options: ['243', '162', '324', '189'], correct: 0, explanation: 'Each term is multiplied by 3 (powers of 3).' },
  { category: 'Logical Reasoning', difficulty: 'intermediate', prompt: 'If all Bloops are Razzies and all Razzies are Lazzies, then all Bloops are definitely:', options: ['Lazzies', 'Not Lazzies', 'Only Razzies', 'Cannot be determined'], correct: 0, explanation: 'Transitive property of subsets: Bloops ⊆ Razzies ⊆ Lazzies.' },
  { category: 'Brain Teaser', difficulty: 'advanced', prompt: 'A snail climbs 3m up a 10m wall each day and slips 2m each night. On which day does it reach the top?', options: ['Day 8', 'Day 10', 'Day 9', 'Day 7'], correct: 0, explanation: 'After 7 days it is at 7m; on Day 8 it climbs 3m to reach 10m before slipping.' },
];

const CODING_BANK: Question[] = [
  { category: 'C++', difficulty: 'beginner', prompt: 'Which operator is used to access a member through a pointer in C++?', options: ['->', '.', '::', '&'], correct: 0, explanation: 'ptr->member is equivalent to (*ptr).member.' },
  { category: 'Python', difficulty: 'beginner', prompt: 'What is the output of len([1, 2, [3, 4]]) in Python?', options: ['3', '4', '2', 'Error'], correct: 0, explanation: 'The nested list [3, 4] counts as one element of the outer list.' },
  { category: 'Java', difficulty: 'intermediate', prompt: 'Which keyword prevents a Java class from being subclassed?', options: ['final', 'static', 'abstract', 'private'], correct: 0, explanation: 'Declaring a class final prevents inheritance.' },
  { category: 'Data Structures', difficulty: 'intermediate', prompt: 'Which data structure follows LIFO (Last In, First Out)?', options: ['Stack', 'Queue', 'Heap', 'Graph'], correct: 0, explanation: 'A Stack pushes and pops from the top (LIFO).' },
  { category: 'Algorithms', difficulty: 'advanced', prompt: 'Worst-case time complexity of Merge Sort:', options: ['O(n log n)', 'O(n²)', 'O(log n)', 'O(n)'], correct: 0, explanation: 'Merge sort always splits in half and merges in linear time.' },
];

const QUIZ_BANK: Question[] = [
  { category: 'Computer Networks', difficulty: 'beginner', prompt: 'Which layer of the OSI model is responsible for routing?', options: ['Network Layer', 'Transport Layer', 'Data Link Layer', 'Session Layer'], correct: 0, explanation: 'Layer 3 (Network Layer) handles logical addressing and routing.' },
  { category: 'DBMS', difficulty: 'intermediate', prompt: 'Which normal form eliminates transitive functional dependencies?', options: ['3NF', '1NF', '2NF', 'UNF'], correct: 0, explanation: 'Third Normal Form (3NF) removes transitive dependencies on non-prime attributes.' },
  { category: 'Operating Systems', difficulty: 'intermediate', prompt: 'Which condition is NOT one of the 4 Coffman conditions for deadlock?', options: ['Preemption', 'Mutual Exclusion', 'Hold and Wait', 'Circular Wait'], correct: 0, explanation: 'Deadlock requires NO preemption, not preemption.' },
  { category: 'Programming', difficulty: 'beginner', prompt: 'What does SQL stand for?', options: ['Structured Query Language', 'Simple Query Logic', 'System Question Language', 'Standard Queue List'], correct: 0, explanation: 'SQL stands for Structured Query Language.' },
  { category: 'General Knowledge', difficulty: 'beginner', prompt: 'Who is known as the father of Computer Science?', options: ['Alan Turing', 'Charles Babbage', 'John von Neumann', 'Tim Berners-Lee'], correct: 0, explanation: 'Alan Turing formalized computation via the Turing Machine.' },
];

export const BrainGymPage: React.FC<{
  onBadgesUnlocked: (badges: any[]) => void;
}> = ({ onBadgesUnlocked }) => {
  const [activeGame, setActiveGame] = useState<GameSlug | null>(null);
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [isDaily, setIsDaily] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [challenges, setChallenges] = useState<any[]>([]);
  const [lastResult, setLastResult] = useState<{ xpAwarded: number; score: number; accuracy: number } | null>(null);

  const loadStats = async () => {
    try {
      const [s, c] = await Promise.all([
        apiFetch('/api/games/stats'),
        apiFetch<{ challenges: any[] }>('/api/games/challenges'),
      ]);
      setStats(s);
      setChallenges(c.challenges);
    } catch {}
  };

  useEffect(() => {
    loadStats();
  }, []);

  const submitScore = async (gameSlug: GameSlug, category: string, score: number, accuracy: number, durationSec: number) => {
    const res = await apiFetch<any>('/api/games/submit', {
      method: 'POST',
      body: JSON.stringify({ gameSlug, category, difficulty, score, accuracy, durationSec, isDaily }),
    });
    setLastResult({ xpAwarded: res.xpAwarded, score, accuracy });
    if (res.newlyUnlocked?.length) onBadgesUnlocked(res.newlyUnlocked);
    loadStats();
  };

  const games = [
    { slug: 'memory-challenge' as GameSlug, title: 'Memory Challenge', desc: 'Flip & match identical cards against the clock.', icon: Brain, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' },
    { slug: 'formula-master' as GameSlug, title: 'Formula Master', desc: 'Master Math, Physics, Chemistry & CS formulas.', icon: FlaskConical, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50' },
    { slug: 'quick-maths' as GameSlug, title: 'Quick Maths', desc: '30s & 60s rapid arithmetic & algebra sprint.', icon: Calculator, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
    { slug: 'logic-master' as GameSlug, title: 'Logic Master', desc: 'Number patterns, sequences & brain teasers.', icon: Puzzle, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
    { slug: 'coding-challenge' as GameSlug, title: 'Coding Challenge', desc: 'C++, Python, Java, DSA & Algorithms.', icon: Code2, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/50' },
    { slug: 'quiz-arena' as GameSlug, title: 'Quiz Arena', desc: 'CN, DBMS, OS, Programming & GK quizzes.', icon: Trophy, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50' },
  ];

  const getBest = (slug: string) => stats?.bests?.find((b: any) => b.game_slug === slug)?.best_score || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Brain Gym – Learn While Playing</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sharpen memory, formulas, speed math, logic, and coding skills to earn XP and badges.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="beginner">Beginner (1x XP)</option>
            <option value="intermediate">Intermediate (1.25x XP)</option>
            <option value="advanced">Advanced (1.5x XP)</option>
          </select>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider opacity-80">Daily Challenge (+30 Bonus XP)</p>
              <p className="text-lg font-bold mt-0.5">
                {stats.dailyChallengeCompleted ? 'Completed Today!' : 'Ready to Play'}
              </p>
            </div>
            {!stats.dailyChallengeCompleted && (
              <button
                onClick={() => {
                  setIsDaily(true);
                  setActiveGame('memory-challenge');
                }}
                className="px-4 py-2 rounded-xl bg-white text-indigo-700 font-semibold text-sm flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" /> Play Daily
              </button>
            )}
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider">Daily Mission</p>
              <p className="text-lg font-bold mt-0.5">
                {stats.dailyMissions.gamesPlayedToday} / {stats.dailyMissions.target} Games Today
              </p>
            </div>
            <div className="w-24 h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${Math.min(100, (stats.dailyMissions.gamesPlayedToday / stats.dailyMissions.target) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {lastResult && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            <div>
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                Round Complete! Score: {lastResult.score} · Accuracy: {lastResult.accuracy}%
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400">+{lastResult.xpAwarded} XP awarded and saved to your profile.</p>
            </div>
          </div>
          <button onClick={() => setLastResult(null)} className="text-xs font-medium text-emerald-700 underline">Dismiss</button>
        </div>
      )}

      {!activeGame ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {games.map((g) => {
              const Icon = g.icon;
              return (
                <div key={g.slug} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:shadow-md transition">
                  <div>
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${g.color}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold mt-3">{g.title}</h3>
                    <p className="text-sm text-slate-500 mt-1">{g.desc}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-medium text-slate-500">Best: {getBest(g.slug)}</span>
                    <button
                      onClick={() => {
                        setIsDaily(false);
                        setActiveGame(g.slug);
                      }}
                      className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                    >
                      Play
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {challenges.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
              <h3 className="font-bold flex items-center gap-2 mb-3"><Swords className="w-4 h-4 text-violet-600" /> Friend Challenges</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {challenges.map((ch) => (
                  <div key={ch.id} className="py-2.5 flex items-center justify-between text-sm">
                    <span>{ch.challenger_name} vs {ch.opponent_name} · <strong>{ch.game_type}</strong> ({ch.status})</span>
                    {ch.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          onClick={async () => {
                            await apiFetch(`/api/games/challenges/${ch.id}/respond`, { method: 'POST', body: JSON.stringify({ accept: true }) });
                            loadStats();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs"
                        >
                          Accept
                        </button>
                      </div>
                    )}
                    {ch.status === 'accepted' && (
                      <button
                        onClick={async () => {
                          const score = Math.floor(Math.random() * 100) + 100;
                          await apiFetch(`/api/games/challenges/${ch.id}/submit`, { method: 'POST', body: JSON.stringify({ score }) });
                          loadStats();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs"
                      >
                        Play Quick Maths
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold capitalize">{activeGame.replace('-', ' ')}</h2>
            <button onClick={() => setActiveGame(null)} className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm">
              ← Back to Brain Gym
            </button>
          </div>

          {activeGame === 'memory-challenge' && (
            <MemoryGame
              difficulty={difficulty}
              onFinish={async (score, acc, dur) => {
                await submitScore('memory-challenge', 'Memory', score, acc, dur);
                setActiveGame(null);
              }}
            />
          )}

          {activeGame === 'quick-maths' && (
            <QuickMathsGame
              difficulty={difficulty}
              onFinish={async (score, acc, dur) => {
                await submitScore('quick-maths', 'Mathematics', score, acc, dur);
                setActiveGame(null);
              }}
            />
          )}

          {(activeGame === 'formula-master' || activeGame === 'logic-master' || activeGame === 'coding-challenge' || activeGame === 'quiz-arena') && (
            <McqGame
              bank={
                activeGame === 'formula-master'
                  ? FORMULA_BANK
                  : activeGame === 'logic-master'
                    ? LOGIC_BANK
                    : activeGame === 'coding-challenge'
                      ? CODING_BANK
                      : QUIZ_BANK
              }
              onFinish={async (cat, score, acc, dur) => {
                await submitScore(activeGame, cat, score, acc, dur);
                setActiveGame(null);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
};

const MemoryGame: React.FC<{
  difficulty: string;
  onFinish: (score: number, accuracy: number, dur: number) => void;
}> = ({ difficulty, onFinish }) => {
  const symbols = ['∑', 'π', 'λ', 'Ω', 'Δ', '∞', '∫', '√', 'α', 'β', 'θ', 'μ'];
  const pairCount = difficulty === 'advanced' ? 8 : difficulty === 'intermediate' ? 6 : 4;
  const [cards, setCards] = useState<{ id: number; val: string; matched: boolean }[]>([]);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [start] = useState(Date.now());

  useEffect(() => {
    const picked = symbols.slice(0, pairCount);
    const deck = [...picked, ...picked]
      .sort(() => Math.random() - 0.5)
      .map((val, id) => ({ id, val, matched: false }));
    setCards(deck);
  }, [pairCount]);

  const flip = (idx: number) => {
    if (flipped.length === 2 || flipped.includes(idx) || cards[idx].matched) return;
    const next = [...flipped, idx];
    setFlipped(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = next;
      if (cards[a].val === cards[b].val) {
        const updated = cards.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
        setCards(updated);
        setFlipped([]);
        if (updated.every((c) => c.matched)) {
          const dur = Math.max(1, Math.round((Date.now() - start) / 1000));
          const acc = Math.min(100, Math.round((pairCount / (moves + 1)) * 100));
          const score = Math.max(50, pairCount * 40 - moves * 5);
          setTimeout(() => onFinish(score, acc, dur), 400);
        }
      } else {
        setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Moves: {moves} · Pairs: {cards.filter((c) => c.matched).length / 2} / {pairCount}</p>
      <div className="grid grid-cols-4 gap-3 max-w-md mx-auto">
        {cards.map((c, idx) => {
          const show = flipped.includes(idx) || c.matched;
          return (
            <button
              key={c.id}
              onClick={() => flip(idx)}
              className={`h-20 rounded-xl text-2xl font-bold border transition ${
                show
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              {show ? c.val : '?'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const QuickMathsGame: React.FC<{
  difficulty: string;
  onFinish: (score: number, accuracy: number, dur: number) => void;
}> = ({ difficulty, onFinish }) => {
  const [duration, setDuration] = useState<30 | 60>(30);
  const [started, setStarted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [q, setQ] = useState({ text: '', ans: 0 });
  const [input, setInput] = useState('');
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const genQuestion = () => {
    const max = difficulty === 'advanced' ? 40 : difficulty === 'intermediate' ? 20 : 12;
    const ops = ['+', '-', '*', '%'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    const a = Math.floor(Math.random() * max) + 2;
    const b = Math.floor(Math.random() * max) + 2;
    if (op === '+') return { text: `${a} + ${b}`, ans: a + b };
    if (op === '-') return { text: `${a + b} - ${a}`, ans: b };
    if (op === '*') return { text: `${a} × ${b}`, ans: a * b };
    return { text: `10% of ${a * 10}`, ans: a };
  };

  useEffect(() => {
    if (!started) return;
    if (timeLeft <= 0) {
      const acc = totalCount ? Math.round((correctCount / totalCount) * 100) : 0;
      onFinish(correctCount * 25, acc, duration);
      return;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [started, timeLeft]);

  if (!started) {
    return (
      <div className="text-center space-y-4 py-6">
        <p className="text-sm text-slate-500">Choose sprint duration:</p>
        <div className="flex justify-center gap-3">
          {[30, 60].map((d) => (
            <button
              key={d}
              onClick={() => setDuration(d as 30 | 60)}
              className={`px-4 py-2 rounded-xl border text-sm font-semibold ${duration === d ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {d} Seconds
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            setTimeLeft(duration);
            setQ(genQuestion());
            setStarted(true);
          }}
          className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm"
        >
          Start Sprint
        </button>
      </div>
    );
  }

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    setTotalCount((t) => t + 1);
    if (Number(input) === q.ans) setCorrectCount((c) => c + 1);
    setInput('');
    setQ(genQuestion());
  };

  return (
    <form onSubmit={check} className="max-w-sm mx-auto text-center space-y-4 py-4">
      <div className="flex justify-between text-sm font-medium text-slate-500">
        <span className="flex items-center gap-1"><Timer className="w-4 h-4" /> {timeLeft}s</span>
        <span>Score: {correctCount * 25}</span>
      </div>
      <div className="text-4xl font-bold py-6 bg-slate-50 dark:bg-slate-800 rounded-2xl">{q.text} = ?</div>
      <input
        autoFocus
        type="number"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Type answer & press Enter"
        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center text-lg"
      />
      <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm">Submit</button>
    </form>
  );
};

const McqGame: React.FC<{
  bank: Question[];
  onFinish: (category: string, score: number, accuracy: number, dur: number) => void;
}> = ({ bank, onFinish }) => {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [start] = useState(Date.now());
  const q = bank[idx];

  const pick = (i: number) => {
    if (selected !== null) return;
    setSelected(i);
    if (i === q.correct) setCorrectCount((c) => c + 1);
  };

  const next = () => {
    if (idx + 1 < bank.length) {
      setIdx(idx + 1);
      setSelected(null);
    } else {
      const dur = Math.max(1, Math.round((Date.now() - start) / 1000));
      const acc = Math.round((correctCount / bank.length) * 100);
      onFinish(q.category, correctCount * 35, acc, dur);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex justify-between text-xs text-slate-500">
        <span>{q.category} · {q.difficulty}</span>
        <span>Question {idx + 1} of {bank.length}</span>
      </div>
      <h3 className="text-lg font-semibold">{q.prompt}</h3>
      <div className="space-y-2.5">
        {q.options.map((opt, i) => {
          const isRight = selected !== null && i === q.correct;
          const isWrong = selected === i && i !== q.correct;
          return (
            <button
              key={i}
              onClick={() => pick(i)}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between transition ${
                isRight
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : isWrong
                    ? 'bg-rose-50 border-rose-500 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
            >
              <span>{opt}</span>
              {isRight && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              {isWrong && <XCircle className="w-4 h-4 text-rose-600" />}
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-sm space-y-2">
          <p className="text-slate-700 dark:text-slate-300">{q.explanation}</p>
          <button onClick={next} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
            {idx + 1 < bank.length ? 'Next Question' : 'Finish & Claim XP'}
          </button>
        </div>
      )}
    </div>
  );
};
