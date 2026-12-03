const fs = require('node:fs');
const path = require('node:path');

const RELEASE_META_PATH = path.join(__dirname, '.release-meta.json');
const CURRENT_WHATS_NEW_VERSION = (process.env.WHATS_NEW_VERSION || '2.0.0').trim();

const WHATS_NEW_RELEASES = {
  '2.0.0': {
    version: '2.0.0',
    title: "What's New in DoubtConnect!",
    subtitle: 'Here are the key improvements included in this release:',
    items: [
      {
        id: 'ai-buddy-formatting',
        title: 'Enhanced AI Study Buddy',
        description: 'Structured step-by-step explanations with LaTeX math, syntax-highlighted code blocks, and one-click copy.',
        route: '/ai-buddy',
        target: 'nav-ai-buddy',
      },
      {
        id: 'campus-intel',
        title: 'Campus Intel',
        description: 'Analyze college notices, PDFs, and circulars to extract deadlines and action checklists.',
        route: '/campus-intel',
        target: 'nav-campus-intel',
      },
      {
        id: 'quizzes-experience',
        title: 'Upgraded Quizzes & Assessments',
        description: 'Subject and difficulty filters, timed tests, instant feedback, and performance analytics.',
        route: '/quizzes',
        target: 'nav-quizzes',
      },
      {
        id: 'community-search',
        title: 'Simplified Community Search',
        description: 'Find classmates faster by name, username, or college with clean, focused filters.',
        route: '/community',
        target: 'nav-community',
      },
      {
        id: 'dashboard-refresh',
        title: 'Updated Learning Dashboard',
        description: 'Live overview of your open doubts, quizzes, unread messages, and study streak.',
        route: '/dashboard',
        target: 'nav-dashboard',
      },
    ],
  },
};

function isProductionRuntime() {
  return process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
}

function readBuildReleaseMeta(metaPath = RELEASE_META_PATH) {
  try {
    if (!fs.existsSync(metaPath)) return null;
    const raw = fs.readFileSync(metaPath, 'utf8');
    const parsed = JSON.parse(raw);
    const id = String(parsed?.releaseId || '').trim();
    return id || null;
  } catch {
    return null;
  }
}

function getCurrentReleaseId() {
  if (isProductionRuntime()) {
    const buildId = readBuildReleaseMeta();
    if (buildId) return buildId;
    const envCommit = (
      process.env.RENDER_GIT_COMMIT ||
      process.env.SOURCE_VERSION ||
      process.env.RELEASE_VERSION ||
      ''
    ).trim();
    if (envCommit) return envCommit;
    throw new Error(
      'FATAL: Unable to determine production deployment release ID. Run npm run build or ensure RENDER_GIT_COMMIT is set.'
    );
  }
  return (process.env.APP_RELEASE || '').trim() || 'dev-local';
}

function getWhatsNewConfig(version = CURRENT_WHATS_NEW_VERSION) {
  return WHATS_NEW_RELEASES[version] || WHATS_NEW_RELEASES[CURRENT_WHATS_NEW_VERSION] || null;
}

module.exports = {
  CURRENT_WHATS_NEW_VERSION,
  WHATS_NEW_RELEASES,
  RELEASE_META_PATH,
  isProductionRuntime,
  readBuildReleaseMeta,
  getCurrentReleaseId,
  getWhatsNewConfig,
};
