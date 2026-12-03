const express = require('express');
const crypto = require('node:crypto');
const { db, asyncHandler } = require('../db');
const { uid, requireAuth } = require('../security');
const { awardXpAndReputation, createNotification } = require('../gamification');
const { generateWithGemini, sanitizeUntrustedInput } = require('../gemini');

const router = express.Router();

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const STARTER_QUIZZES = [
  {
    id: 'quiz_sys_math_c10_med',
    title: 'Class 10 Algebra: Linear Equations & Quadratics',
    description: 'Practice linear equations in two variables and quadratic roots for secondary school students.',
    education_level: 'Secondary School',
    class_grade: 'Class 10',
    subject: 'Mathematics',
    chapter: 'Algebra',
    topic: 'Linear Equations',
    difficulty: 'Medium',
    time_limit_sec: 600,
    mode: 'practice',
    questions: [
      {
        prompt: 'If 2x + 3y = 12 and x - y = 1, what is the value of x?',
        options: ['3', '2', '4', '1'],
        correct_index: 0,
        explanation: 'From x - y = 1, y = x - 1. Substituting gives 2x + 3(x - 1) = 12 -> 5x = 15 -> x = 3.',
        difficulty: 'Medium',
      },
      {
        prompt: 'For which value of k do the lines 2x + ky = 5 and 4x + 6y = 10 have infinitely many solutions?',
        options: ['3', '6', '2', '4'],
        correct_index: 0,
        explanation: 'Infinitely many solutions require a1/a2 = b1/b2 = c1/c2, so 2/4 = k/6 -> k = 3.',
        difficulty: 'Medium',
      },
      {
        prompt: 'What is the discriminant of x² - 5x + 6 = 0?',
        options: ['1', '25', '-1', '49'],
        correct_index: 0,
        explanation: 'D = b² - 4ac = (-5)² - 4(1)(6) = 25 - 24 = 1.',
        difficulty: 'Easy',
      },
      {
        prompt: 'A boat goes 12 km downstream in 2 hours and returns upstream in 3 hours. Find the speed of the stream.',
        options: ['1 km/h', '2 km/h', '5 km/h', '1.5 km/h'],
        correct_index: 0,
        explanation: 'Downstream = 6 km/h, Upstream = 4 km/h. Stream speed = (6 - 4) / 2 = 1 km/h.',
        difficulty: 'Hard',
      },
    ],
  },
  {
    id: 'quiz_sys_sci_c8_easy',
    title: 'Class 8 Science: Force, Pressure & Light',
    description: 'Fundamental school science concepts with beginner-friendly questions.',
    education_level: 'Middle School',
    class_grade: 'Class 8',
    subject: 'Science',
    chapter: 'Force and Pressure',
    topic: 'Pressure & Reflection',
    difficulty: 'Easy',
    time_limit_sec: 300,
    mode: 'practice',
    questions: [
      {
        prompt: 'What is the SI unit of pressure?',
        options: ['Pascal (Pa)', 'Newton (N)', 'Joule (J)', 'Watt (W)'],
        correct_index: 0,
        explanation: 'Pressure = Force / Area, measured in N/m² or Pascal (Pa).',
        difficulty: 'Easy',
      },
      {
        prompt: 'According to the laws of reflection, the angle of incidence is always:',
        options: ['Equal to the angle of reflection', 'Double the angle of reflection', '90 degrees', 'Zero'],
        correct_index: 0,
        explanation: 'For any reflecting surface, angle i = angle r.',
        difficulty: 'Easy',
      },
      {
        prompt: 'Why do school bags have wide straps?',
        options: ['To increase area and reduce pressure on shoulders', 'To increase pressure', 'To reduce bag mass', 'To increase friction'],
        correct_index: 0,
        explanation: 'Pressure is inversely proportional to contact area (P = F/A).',
        difficulty: 'Easy',
      },
    ],
  },
  {
    id: 'quiz_sys_dsa_ug_hard',
    title: 'Undergraduate DSA: Trees, Graphs & Complexity',
    description: 'Challenging multi-step reasoning and analytical CS questions for college/university students.',
    education_level: 'Undergraduate',
    class_grade: '2nd Year',
    course: 'B.Tech CSE',
    subject: 'Data Structures & Algorithms',
    chapter: 'Graphs & Trees',
    topic: 'Shortest Paths & Traversals',
    difficulty: 'Hard',
    time_limit_sec: 600,
    mode: 'timed',
    questions: [
      {
        prompt: 'Why can Dijkstra’s algorithm fail on graphs with negative edge weights?',
        options: [
          'A finalized vertex may still get a shorter path later via a negative edge',
          'It cannot handle cycles of positive weight',
          'It requires a directed acyclic graph',
          'Its priority queue overflows',
        ],
        correct_index: 0,
        explanation: 'Dijkstra assumes path lengths are monotonically non-decreasing when popping the minimum vertex.',
        difficulty: 'Hard',
      },
      {
        prompt: 'What is the worst-case time complexity of searching an unbalanced Binary Search Tree with n nodes?',
        options: ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'],
        correct_index: 0,
        explanation: 'A skewed BST degenerates into a linked list of height n.',
        difficulty: 'Medium',
      },
      {
        prompt: 'Which traversal of a Binary Search Tree yields elements in non-decreasing sorted order?',
        options: ['Inorder', 'Preorder', 'Postorder', 'Level-order'],
        correct_index: 0,
        explanation: 'Inorder visits Left -> Root -> Right, producing sorted order in a BST.',
        difficulty: 'Easy',
      },
      {
        prompt: 'Using a binary heap priority queue, what is the time complexity of Prim’s MST algorithm on V vertices and E edges?',
        options: ['O((V + E) log V)', 'O(V² log V)', 'O(V · E)', 'O(E²)'],
        correct_index: 0,
        explanation: 'Each vertex extraction and edge relaxation takes O(log V) time.',
        difficulty: 'Hard',
      },
    ],
  },
];

async function seedStarterQuizzes() {
  const now = Date.now();
  for (const qz of STARTER_QUIZZES) {
    const existing = await db.get('SELECT id FROM quizzes WHERE id = ?', [qz.id]);
    if (existing) continue;
    await db.run(
      `INSERT INTO quizzes (
        id, creator_id, title, description, education_level, class_grade, course, subject, chapter, topic,
        difficulty, question_count, time_limit_sec, mode, practice_immediate_feedback, visibility, min_participants,
        shuffle_questions, shuffle_options, is_system, created_at, updated_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'public', 1, 1, 1, 1, ?, ?) ON CONFLICT (id) DO NOTHING`,
      [
        qz.id,
        qz.title,
        qz.description,
        qz.education_level,
        qz.class_grade,
        qz.course || '',
        qz.subject,
        qz.chapter,
        qz.topic,
        qz.difficulty,
        qz.questions.length,
        qz.time_limit_sec,
        qz.mode,
        now,
        now,
      ]
    );
    for (let i = 0; i < qz.questions.length; i++) {
      const q = qz.questions[i];
      await db.run(
        `INSERT INTO quiz_questions (
          id, quiz_id, prompt, options_json, correct_index, explanation, difficulty, subject, chapter, topic, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [
          `${qz.id}_q${i + 1}`,
          qz.id,
          q.prompt,
          JSON.stringify(q.options),
          q.correct_index,
          q.explanation,
          q.difficulty,
          qz.subject,
          qz.chapter,
          qz.topic,
          now + i,
        ]
      );
    }
  }
}

function canAccessQuiz(quiz, userId) {
  if (!quiz) return false;
  if (quiz.visibility === 'public') return true;
  return quiz.creator_id === userId;
}

function buildShuffledAttemptPayload(questions, shuffleQuestions = true, shuffleOptions = true) {
  const ordered = shuffleQuestions ? shuffleArray(questions) : [...questions];
  const questionOrder = ordered.map((q) => q.id);
  const optionMaps = {};
  const clientQuestions = ordered.map((q) => {
    const rawOpts = JSON.parse(q.options_json || '[]');
    const indices = rawOpts.map((_, idx) => idx);
    const perm = shuffleOptions ? shuffleArray(indices) : indices;
    optionMaps[q.id] = perm;
    return {
      id: q.id,
      prompt: q.prompt,
      options: perm.map((origIdx) => rawOpts[origIdx]),
      difficulty: q.difficulty,
      subject: q.subject,
      chapter: q.chapter,
      topic: q.topic,
    };
  });
  return { questionOrder, optionMaps, clientQuestions };
}

async function finalizeAttempt(attempt, quiz, answersObj, now) {
  const questionOrder = JSON.parse(attempt.question_order_json || '[]');
  const optionMaps = JSON.parse(attempt.option_maps_json || '{}');
  const qRows = await db.all('SELECT * FROM quiz_questions WHERE quiz_id = ?', [quiz.id]);
  const qMap = new Map(qRows.map((q) => [q.id, q]));

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  const byDifficulty = {};
  const bySubject = {};
  const byTopic = {};

  const bump = (bucket, key, isCorrect) => {
    const k = key || 'General';
    if (!bucket[k]) bucket[k] = { total: 0, correct: 0 };
    bucket[k].total += 1;
    if (isCorrect) bucket[k].correct += 1;
  };

  for (const qId of questionOrder) {
    const q = qMap.get(qId);
    if (!q) continue;
    const perm = optionMaps[qId] || [0, 1, 2, 3];
    const selectedShuffled = answersObj[qId];
    const isAnswered = selectedShuffled !== undefined && selectedShuffled !== null && selectedShuffled !== '';
    let isCorrect = false;
    if (!isAnswered) {
      unansweredCount += 1;
    } else {
      const origSelected = perm[Number(selectedShuffled)];
      isCorrect = origSelected === Number(q.correct_index);
      if (isCorrect) correctCount += 1;
      else incorrectCount += 1;
    }
    bump(byDifficulty, q.difficulty || quiz.difficulty, isCorrect);
    bump(bySubject, q.subject || quiz.subject, isCorrect);
    bump(byTopic, q.topic || quiz.topic, isCorrect);
  }

  const total = questionOrder.length || 1;
  const accuracy = Math.round((correctCount / total) * 100);
  const score = correctCount * 10;
  const timeTakenSec = Math.max(1, Math.round((now - Number(attempt.started_at || now)) / 1000));
  const analytics = { byDifficulty, bySubject, byTopic };

  const res = await db.run(
    `UPDATE quiz_attempts
     SET status = 'completed',
         answers_json = ?,
         score = ?,
         correct_count = ?,
         incorrect_count = ?,
         unanswered_count = ?,
         accuracy = ?,
         time_taken_sec = ?,
         analytics_json = ?,
         submitted_at = ?
     WHERE id = ? AND status = 'in_progress'`,
    [
      JSON.stringify(answersObj),
      score,
      correctCount,
      incorrectCount,
      unansweredCount,
      accuracy,
      timeTakenSec,
      JSON.stringify(analytics),
      now,
      attempt.id,
    ]
  );

  if (res.changes === 0) return null;

  const xpEarned = Math.max(5, Math.min(80, correctCount * 5 + (accuracy >= 80 ? 15 : 0)));
  await awardXpAndReputation(attempt.user_id, {
    xp: xpEarned,
    reputation: accuracy >= 80 ? 3 : 1,
    subject: quiz.subject || null,
    reason: 'quiz_completed',
    description: `Completed quiz "${quiz.title}" (${accuracy}% accuracy)`,
  });
  await createNotification(
    attempt.user_id,
    'quiz_result',
    `Quiz Completed: ${quiz.title}`,
    `Score: ${correctCount}/${total} (${accuracy}% accuracy, +${xpEarned} XP).`,
    { quizId: quiz.id, attemptId: attempt.id, accuracy, score }
  );

  return db.get('SELECT * FROM quiz_attempts WHERE id = ?', [attempt.id]);
}

// Discover quizzes & dashboard data
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      educationLevel = '',
      classGrade = '',
      institution = '',
      course = '',
      branchStream = '',
      semester = '',
      subject = '',
      chapter = '',
      topic = '',
      subtopic = '',
      difficulty = '',
      mode = '',
      q = '',
      tab = 'available',
    } = req.query;

    const allQuizzes = await db.all(
      `SELECT q.*, u.full_name AS creator_name,
              (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id = q.id AND qa.status = 'completed') AS participant_count
       FROM quizzes q
       LEFT JOIN users u ON u.id = q.creator_id
       ORDER BY q.created_at DESC`
    );

    const accessible = allQuizzes.filter((qz) => canAccessQuiz(qz, req.user.id));
    const filtered = accessible.filter((qz) => {
      if (tab === 'mine' && qz.creator_id !== req.user.id) return false;
      if (educationLevel && educationLevel !== 'All' && qz.education_level.toLowerCase() !== String(educationLevel).toLowerCase()) return false;
      if (classGrade && !qz.class_grade.toLowerCase().includes(String(classGrade).toLowerCase())) return false;
      if (institution && !qz.institution.toLowerCase().includes(String(institution).toLowerCase())) return false;
      if (course && !qz.course.toLowerCase().includes(String(course).toLowerCase())) return false;
      if (branchStream && !qz.branch_stream.toLowerCase().includes(String(branchStream).toLowerCase())) return false;
      if (semester && !qz.semester.toLowerCase().includes(String(semester).toLowerCase())) return false;
      if (subject && !qz.subject.toLowerCase().includes(String(subject).toLowerCase())) return false;
      if (chapter && !qz.chapter.toLowerCase().includes(String(chapter).toLowerCase())) return false;
      if (topic && !qz.topic.toLowerCase().includes(String(topic).toLowerCase())) return false;
      if (subtopic && !qz.subtopic.toLowerCase().includes(String(subtopic).toLowerCase())) return false;
      if (difficulty && difficulty !== 'All' && difficulty !== 'Mixed' && qz.difficulty.toLowerCase() !== String(difficulty).toLowerCase()) return false;
      if (mode && mode !== 'all' && qz.mode.toLowerCase() !== String(mode).toLowerCase()) return false;
      if (q) {
        const ql = String(q).toLowerCase();
        if (!`${qz.title} ${qz.description} ${qz.subject} ${qz.chapter} ${qz.topic}`.toLowerCase().includes(ql)) return false;
      }
      return true;
    });

    const myAttempts = await db.all(
      `SELECT qa.*, q.title AS quiz_title, q.subject, q.difficulty, q.class_grade
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       WHERE qa.user_id = ?
       ORDER BY qa.started_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    const completed = myAttempts.filter((a) => a.status === 'completed');
    const avgAccuracy =
      completed.length > 0 ? Math.round(completed.reduce((sum, a) => sum + Number(a.accuracy || 0), 0) / completed.length) : 0;

    res.json({
      quizzes: filtered,
      myAttempts,
      stats: {
        totalAttempts: myAttempts.length,
        completedCount: completed.length,
        inProgressCount: myAttempts.filter((a) => a.status === 'in_progress').length,
        avgAccuracy,
        bestScore: completed.reduce((mx, a) => Math.max(mx, Number(a.score || 0)), 0),
      },
    });
  })
);

// Create a custom quiz
router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      title,
      description = '',
      educationLevel = 'All',
      classGrade = '',
      institution = '',
      course = '',
      branchStream = '',
      semester = '',
      subject = 'General',
      chapter = '',
      topic = '',
      subtopic = '',
      difficulty = 'Medium',
      timeLimitSec = 0,
      mode = 'practice',
      practiceImmediateFeedback = false,
      visibility = 'public',
      minParticipants = 1,
      shuffleQuestions = true,
      shuffleOptions = true,
      startAt = null,
      endAt = null,
      questions = [],
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (cleanTitle.length < 3) return res.status(400).json({ error: 'Quiz title (3+ chars) is required.' });
    if (!Array.isArray(questions) || questions.length === 0 || questions.length > 50) {
      return res.status(400).json({ error: 'Provide between 1 and 50 questions.' });
    }

    const validDiffs = ['Easy', 'Medium', 'Hard', 'Mixed'];
    const safeDiff = validDiffs.includes(difficulty) ? difficulty : 'Medium';
    const validModes = ['practice', 'timed', 'competition', 'group'];
    const safeMode = validModes.includes(mode) ? mode : 'practice';
    const safeVis = visibility === 'private' ? 'private' : 'public';
    const safeTime = Math.max(0, Math.min(7200, Math.round(Number(timeLimitSec) || 0)));

    for (const q of questions) {
      if (!q?.prompt || String(q.prompt).trim().length < 5) {
        return res.status(400).json({ error: 'Each question must have a valid prompt.' });
      }
      if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some((o) => !String(o || '').trim())) {
        return res.status(400).json({ error: 'Each question must have exactly 4 non-empty options.' });
      }
      const ci = Number(q.correctIndex);
      if (!Number.isInteger(ci) || ci < 0 || ci > 3) {
        return res.status(400).json({ error: 'Each question must have a valid correctIndex (0-3).' });
      }
    }

    const quizId = uid('qz');
    const now = Date.now();
    await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO quizzes (
          id, creator_id, title, description, education_level, class_grade, institution, course, branch_stream, semester,
          subject, chapter, topic, subtopic, difficulty, question_count, time_limit_sec, mode, practice_immediate_feedback,
          visibility, min_participants, shuffle_questions, shuffle_options, is_system, start_at, end_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [
          quizId,
          req.user.id,
          cleanTitle.slice(0, 200),
          String(description).trim().slice(0, 1000),
          String(educationLevel).trim(),
          String(classGrade).trim(),
          String(institution).trim(),
          String(course).trim(),
          String(branchStream).trim(),
          String(semester).trim(),
          String(subject).trim() || 'General',
          String(chapter).trim(),
          String(topic).trim(),
          String(subtopic).trim(),
          safeDiff,
          questions.length,
          safeTime,
          safeMode,
          practiceImmediateFeedback ? 1 : 0,
          safeVis,
          Math.max(1, Math.min(100, Number(minParticipants) || 1)),
          shuffleQuestions ? 1 : 0,
          shuffleOptions ? 1 : 0,
          startAt ? Number(startAt) : null,
          endAt ? Number(endAt) : null,
          now,
          now,
        ]
      );
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        await tx.run(
          `INSERT INTO quiz_questions (
            id, quiz_id, prompt, options_json, correct_index, explanation, difficulty, subject, chapter, topic, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            uid('qq'),
            quizId,
            String(q.prompt).trim(),
            JSON.stringify(q.options.map((o) => String(o).trim())),
            Number(q.correctIndex),
            String(q.explanation || '').trim(),
            ['Easy', 'Medium', 'Hard'].includes(q.difficulty) ? q.difficulty : safeDiff === 'Mixed' ? 'Medium' : safeDiff,
            String(q.subject || subject).trim(),
            String(q.chapter || chapter).trim(),
            String(q.topic || topic).trim(),
            now + i,
          ]
        );
      }
    });

    const created = await db.get('SELECT * FROM quizzes WHERE id = ?', [quizId]);
    res.status(201).json({ quiz: created });
  })
);

// AI-Assisted Quiz Question Generation
router.post(
  '/ai-generate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      subject = 'Mathematics',
      chapter = '',
      topic = '',
      difficulty = 'Medium',
      educationLevel = 'Secondary School',
      classGrade = 'Class 10',
      count = 5,
    } = req.body || {};
    const safeCount = Math.max(2, Math.min(20, Number(count) || 5));
    const safeDiff = ['Easy', 'Medium', 'Hard', 'Mixed'].includes(difficulty) ? difficulty : 'Medium';

    const systemInstruction = `You are DoubtConnect's Assessment Generator. Generate ${safeCount} unique ${safeDiff} difficulty MCQs tailored to ${sanitizeUntrustedInput(educationLevel, 80)} (${sanitizeUntrustedInput(classGrade, 60)}).
Subject: ${sanitizeUntrustedInput(subject, 100)}. Chapter: ${sanitizeUntrustedInput(chapter, 100)}. Topic: ${sanitizeUntrustedInput(topic, 100)}.
Difficulty rules:
- Easy: beginner-friendly fundamental concepts & definitions.
- Medium: conceptual & application-based reasoning.
- Hard: multi-step analytical & challenging scenarios.
Return ONLY valid JSON:
{
  "questions": [
    {
      "prompt": string,
      "options": [string, string, string, string],
      "correctIndex": number,
      "explanation": string,
      "difficulty": "Easy" | "Medium" | "Hard"
    }
  ]
}`;

    let reply = null;
    try {
      reply = await generateWithGemini({
        systemInstruction,
        prompt: `Generate ${safeCount} non-duplicate MCQs for ${subject} ${chapter} ${topic} at ${safeDiff} difficulty.`,
        jsonMode: true,
        maxOutputTokens: 2000,
      });
    } catch {
      reply = null;
    }

    let questions = [];
    if (reply?.text) {
      try {
        const cleaned = reply.text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        if (Array.isArray(parsed?.questions)) {
          questions = parsed.questions.filter(
            (q) =>
              q?.prompt &&
              Array.isArray(q.options) &&
              q.options.length === 4 &&
              Number.isInteger(Number(q.correctIndex)) &&
              q.correctIndex >= 0 &&
              q.correctIndex <= 3
          );
        }
      } catch {
        questions = [];
      }
    }

    if (questions.length === 0) {
      questions = [
        {
          prompt: `Which practice best strengthens understanding of ${topic || chapter || subject}?`,
          options: [
            'Solving conceptual problems step-by-step and checking edge cases',
            'Memorizing answers without understanding derivations',
            'Skipping foundational definitions',
            'Ignoring incorrect attempts',
          ],
          correctIndex: 0,
          explanation: 'Active problem-solving and reviewing mistakes builds durable mastery.',
          difficulty: safeDiff === 'Mixed' ? 'Medium' : safeDiff,
        },
      ];
    }

    res.json({ questions, provider: reply?.provider || 'rule-based' });
  })
);

// Quick-Start filtered quiz (supports any Academic + Quiz filter combination & Previous Mistakes)
router.post(
  '/quick-start',
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      educationLevel = '',
      classGrade = '',
      subject = '',
      chapter = '',
      topic = '',
      difficulty = 'Mixed',
      questionCount = 5,
      timeLimitSec = 0,
      mode = 'practice',
      previousMistakes = false,
      practiceImmediateFeedback = true,
    } = req.body || {};

    const allQ = await db.all(
      `SELECT qq.*, q.education_level, q.class_grade, q.visibility, q.creator_id
       FROM quiz_questions qq
       JOIN quizzes q ON q.id = qq.quiz_id
       WHERE q.visibility = 'public' OR q.creator_id = ?`,
      [req.user.id]
    );

    let poolQ = allQ.filter((item) => {
      if (educationLevel && educationLevel !== 'All' && item.education_level.toLowerCase() !== String(educationLevel).toLowerCase()) return false;
      if (classGrade && !item.class_grade.toLowerCase().includes(String(classGrade).toLowerCase())) return false;
      if (subject && !item.subject.toLowerCase().includes(String(subject).toLowerCase())) return false;
      if (chapter && !item.chapter.toLowerCase().includes(String(chapter).toLowerCase())) return false;
      if (topic && !item.topic.toLowerCase().includes(String(topic).toLowerCase())) return false;
      if (difficulty && difficulty !== 'Mixed' && item.difficulty.toLowerCase() !== String(difficulty).toLowerCase()) return false;
      return true;
    });

    if (previousMistakes) {
      const past = await db.all(
        "SELECT question_order_json, option_maps_json, answers_json FROM quiz_attempts WHERE user_id = ? AND status = 'completed'",
        [req.user.id]
      );
      const wrongIds = new Set();
      const qById = new Map(allQ.map((x) => [x.id, x]));
      for (const att of past) {
        const order = JSON.parse(att.question_order_json || '[]');
        const maps = JSON.parse(att.option_maps_json || '{}');
        const ans = JSON.parse(att.answers_json || '{}');
        for (const qid of order) {
          const qq = qById.get(qid);
          if (!qq) continue;
          const sel = ans[qid];
          if (sel === undefined || sel === null || (maps[qid]?.[Number(sel)] !== Number(qq.correct_index))) {
            wrongIds.add(qid);
          }
        }
      }
      const mistakePool = poolQ.filter((item) => wrongIds.has(item.id));
      if (mistakePool.length > 0) poolQ = mistakePool;
    }

    if (poolQ.length === 0) {
      poolQ = allQ;
    }
    if (poolQ.length === 0) {
      return res.status(404).json({ error: 'No questions available for the selected filters yet.' });
    }

    const picked = shuffleArray(poolQ).slice(0, Math.max(1, Math.min(30, Number(questionCount) || 5)));
    const qzId = uid('qz');
    const attId = uid('att');
    const now = Date.now();
    const safeTime = mode === 'timed' ? Math.max(60, Number(timeLimitSec) || picked.length * 60) : Math.max(0, Number(timeLimitSec) || 0);

    await db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO quizzes (
          id, creator_id, title, description, education_level, class_grade, subject, chapter, topic,
          difficulty, question_count, time_limit_sec, mode, practice_immediate_feedback, visibility, min_participants,
          shuffle_questions, shuffle_options, is_system, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'private', 1, 1, 1, 0, ?, ?)`,
        [
          qzId,
          req.user.id,
          `Custom ${subject || 'Mixed'} ${difficulty} Quiz`,
          'Filtered personalized assessment',
          educationLevel || 'All',
          classGrade || '',
          subject || 'General',
          chapter || '',
          topic || '',
          difficulty || 'Mixed',
          picked.length,
          safeTime,
          mode || 'practice',
          practiceImmediateFeedback ? 1 : 0,
          now,
          now,
        ]
      );
      for (let i = 0; i < picked.length; i++) {
        const pq = picked[i];
        await tx.run(
          `INSERT INTO quiz_questions (
            id, quiz_id, prompt, options_json, correct_index, explanation, difficulty, subject, chapter, topic, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            uid('qq'),
            qzId,
            pq.prompt,
            pq.options_json,
            pq.correct_index,
            pq.explanation,
            pq.difficulty,
            pq.subject,
            pq.chapter,
            pq.topic,
            now + i,
          ]
        );
      }
    });

    const newQuestions = await db.all('SELECT * FROM quiz_questions WHERE quiz_id = ?', [qzId]);
    const { questionOrder, optionMaps, clientQuestions } = buildShuffledAttemptPayload(newQuestions, true, true);
    const expiresAt = safeTime > 0 ? now + safeTime * 1000 : null;

    await db.run(
      `INSERT INTO quiz_attempts (
        id, quiz_id, user_id, status, question_order_json, option_maps_json, answers_json, review_flags_json, started_at, expires_at
      ) VALUES (?, ?, ?, 'in_progress', ?, ?, '{}', '[]', ?, ?)`,
      [attId, qzId, req.user.id, JSON.stringify(questionOrder), JSON.stringify(optionMaps), now, expiresAt]
    );

    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [qzId]);
    res.status(201).json({
      attempt: {
        id: attId,
        quiz_id: qzId,
        status: 'in_progress',
        started_at: now,
        expires_at: expiresAt,
        answers: {},
        reviewFlags: [],
      },
      quiz,
      questions: clientQuestions,
    });
  })
);

// Start or resume an attempt for a quiz (shuffled questions & options, NO answer keys leaked)
router.post(
  '/:id/start',
  requireAuth,
  asyncHandler(async (req, res) => {
    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [req.params.id]);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    if (!canAccessQuiz(quiz, req.user.id)) return res.status(403).json({ error: 'Access denied' });

    const now = Date.now();
    if (quiz.start_at && now < Number(quiz.start_at)) {
      return res.status(403).json({ error: 'This quiz has not started yet.' });
    }
    if (quiz.end_at && now > Number(quiz.end_at)) {
      return res.status(403).json({ error: 'This quiz has already ended.' });
    }

    const qRows = await db.all('SELECT * FROM quiz_questions WHERE quiz_id = ?', [quiz.id]);
    if (qRows.length === 0) return res.status(400).json({ error: 'Quiz has no questions.' });
    const qMap = new Map(qRows.map((q) => [q.id, q]));

    // Resume existing in-progress attempt if present
    const existing = await db.get(
      "SELECT * FROM quiz_attempts WHERE quiz_id = ? AND user_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1",
      [quiz.id, req.user.id]
    );
    if (existing) {
      if (existing.expires_at && now > Number(existing.expires_at)) {
        const autoDone = await finalizeAttempt(existing, quiz, JSON.parse(existing.answers_json || '{}'), now);
        return res.json({ autoSubmitted: true, attempt: autoDone });
      }
      const order = JSON.parse(existing.question_order_json || '[]');
      const maps = JSON.parse(existing.option_maps_json || '{}');
      const clientQuestions = order
        .map((qid) => {
          const q = qMap.get(qid);
          if (!q) return null;
          const opts = JSON.parse(q.options_json || '[]');
          const perm = maps[qid] || [0, 1, 2, 3];
          return {
            id: q.id,
            prompt: q.prompt,
            options: perm.map((idx) => opts[idx]),
            difficulty: q.difficulty,
            subject: q.subject,
            chapter: q.chapter,
            topic: q.topic,
          };
        })
        .filter(Boolean);

      return res.json({
        attempt: {
          id: existing.id,
          quiz_id: quiz.id,
          status: existing.status,
          started_at: existing.started_at,
          expires_at: existing.expires_at,
          answers: JSON.parse(existing.answers_json || '{}'),
          reviewFlags: JSON.parse(existing.review_flags_json || '[]'),
        },
        quiz,
        questions: clientQuestions,
      });
    }

    const { questionOrder, optionMaps, clientQuestions } = buildShuffledAttemptPayload(
      qRows,
      Boolean(quiz.shuffle_questions),
      Boolean(quiz.shuffle_options)
    );
    const attId = uid('att');
    const expiresAt = quiz.time_limit_sec > 0 ? now + Number(quiz.time_limit_sec) * 1000 : null;

    await db.run(
      `INSERT INTO quiz_attempts (
        id, quiz_id, user_id, status, question_order_json, option_maps_json, answers_json, review_flags_json, started_at, expires_at
      ) VALUES (?, ?, ?, 'in_progress', ?, ?, '{}', '[]', ?, ?)`,
      [attId, quiz.id, req.user.id, JSON.stringify(questionOrder), JSON.stringify(optionMaps), now, expiresAt]
    );

    res.status(201).json({
      attempt: {
        id: attId,
        quiz_id: quiz.id,
        status: 'in_progress',
        started_at: now,
        expires_at: expiresAt,
        answers: {},
        reviewFlags: [],
      },
      quiz,
      questions: clientQuestions,
    });
  })
);

// Save progress during attempt (supports refresh recovery + optional practice-mode immediate feedback)
router.patch(
  '/attempts/:attemptId/progress',
  requireAuth,
  asyncHandler(async (req, res) => {
    const attempt = await db.get('SELECT * FROM quiz_attempts WHERE id = ?', [req.params.attemptId]);
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
    if (attempt.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (attempt.status !== 'in_progress') return res.status(409).json({ error: 'Attempt already submitted.' });

    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [attempt.quiz_id]);
    const now = Date.now();
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : JSON.parse(attempt.answers_json || '{}');
    const reviewFlags = Array.isArray(req.body?.reviewFlags) ? req.body.reviewFlags : JSON.parse(attempt.review_flags_json || '[]');

    if (attempt.expires_at && now > Number(attempt.expires_at)) {
      const autoDone = await finalizeAttempt(attempt, quiz, answers, now);
      return res.json({ autoSubmitted: true, attempt: autoDone });
    }

    await db.run('UPDATE quiz_attempts SET answers_json = ?, review_flags_json = ? WHERE id = ?', [
      JSON.stringify(answers),
      JSON.stringify(reviewFlags),
      attempt.id,
    ]);

    let immediateFeedback = null;
    const revealQid = req.body?.revealQuestionId;
    if (revealQid && quiz?.practice_immediate_feedback && answers[revealQid] !== undefined) {
      const q = await db.get('SELECT * FROM quiz_questions WHERE id = ? AND quiz_id = ?', [revealQid, quiz.id]);
      if (q) {
        const maps = JSON.parse(attempt.option_maps_json || '{}');
        const perm = maps[revealQid] || [0, 1, 2, 3];
        const origSelected = perm[Number(answers[revealQid])];
        const shuffledCorrect = perm.indexOf(Number(q.correct_index));
        immediateFeedback = {
          questionId: revealQid,
          correct: origSelected === Number(q.correct_index),
          correctIndex: shuffledCorrect,
          explanation: q.explanation,
        };
      }
    }

    res.json({ ok: true, immediateFeedback });
  })
);

// Submit attempt (manual or auto-submit on timer expiration; prevents duplicate submissions)
router.post(
  '/attempts/:attemptId/submit',
  requireAuth,
  asyncHandler(async (req, res) => {
    const attempt = await db.get('SELECT * FROM quiz_attempts WHERE id = ?', [req.params.attemptId]);
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
    if (attempt.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    if (attempt.status !== 'in_progress') {
      return res.status(409).json({ error: 'This quiz attempt has already been submitted.' });
    }

    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [attempt.quiz_id]);
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : JSON.parse(attempt.answers_json || '{}');
    const now = Date.now();
    const autoSubmitted = Boolean(req.body?.autoSubmitted || (attempt.expires_at && now > Number(attempt.expires_at)));

    const completed = await finalizeAttempt(attempt, quiz, answers, now);
    if (!completed) return res.status(409).json({ error: 'This quiz attempt has already been submitted.' });

    res.json({ ok: true, autoSubmitted, attempt: completed });
  })
);

// View completed attempt results & full question-by-question review
router.get(
  '/attempts/:attemptId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const attempt = await db.get('SELECT * FROM quiz_attempts WHERE id = ?', [req.params.attemptId]);
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
    if (attempt.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied' });

    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [attempt.quiz_id]);
    if (attempt.status !== 'completed') {
      return res.status(403).json({ error: 'Answers and review are only available after submission.' });
    }

    const qRows = await db.all('SELECT * FROM quiz_questions WHERE quiz_id = ?', [attempt.quiz_id]);
    const qMap = new Map(qRows.map((q) => [q.id, q]));
    const order = JSON.parse(attempt.question_order_json || '[]');
    const maps = JSON.parse(attempt.option_maps_json || '{}');
    const answers = JSON.parse(attempt.answers_json || '{}');

    const review = order
      .map((qid) => {
        const q = qMap.get(qid);
        if (!q) return null;
        const origOpts = JSON.parse(q.options_json || '[]');
        const perm = maps[qid] || [0, 1, 2, 3];
        const shuffledCorrect = perm.indexOf(Number(q.correct_index));
        const selectedIndex = answers[qid] !== undefined && answers[qid] !== null ? Number(answers[qid]) : null;
        return {
          id: q.id,
          prompt: q.prompt,
          options: perm.map((idx) => origOpts[idx]),
          selectedIndex,
          correctIndex: shuffledCorrect,
          isCorrect: selectedIndex !== null && selectedIndex === shuffledCorrect,
          explanation: q.explanation,
          difficulty: q.difficulty,
          subject: q.subject,
          topic: q.topic,
        };
      })
      .filter(Boolean);

    res.json({
      attempt: {
        ...attempt,
        analytics: JSON.parse(attempt.analytics_json || '{}'),
      },
      quiz,
      review,
    });
  })
);

// Small-class & quiz leaderboard (respects min_participants)
router.get(
  '/:id/leaderboard',
  requireAuth,
  asyncHandler(async (req, res) => {
    const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [req.params.id]);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    if (!canAccessQuiz(quiz, req.user.id)) return res.status(403).json({ error: 'Access denied' });

    const rows = await db.all(
      `SELECT qa.user_id, u.full_name, u.username, u.avatar_url,
              MAX(qa.score) AS best_score, MAX(qa.accuracy) AS best_accuracy, MIN(qa.time_taken_sec) AS best_time
       FROM quiz_attempts qa
       JOIN users u ON u.id = qa.user_id
       WHERE qa.quiz_id = ? AND qa.status = 'completed'
       GROUP BY qa.user_id, u.full_name, u.username, u.avatar_url
       ORDER BY best_score DESC, best_accuracy DESC, best_time ASC
       LIMIT 50`,
      [quiz.id]
    );

    const participantCount = rows.length;
    const minRequired = Number(quiz.min_participants || 1);
    res.json({
      participantCount,
      minRequired,
      showRankings: participantCount >= minRequired && participantCount > 0,
      entries: participantCount >= minRequired ? rows : [],
    });
  })
);

module.exports = { router, seedStarterQuizzes };
