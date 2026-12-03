import React, { useEffect, useRef, useState } from 'react';
import {
  FileSearch,
  UploadCloud,
  FileText,
  Sparkles,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ExternalLink,
  Phone,
  Trash2,
  Eye,
  Clock,
  ShieldCheck,
  Loader2,
  X,
  Building2,
  Languages,
} from 'lucide-react';
import { apiFetch } from '../api';

interface NoticeAnalysis {
  title: string;
  organisation: string;
  category: string;
  summary: string;
  language: string;
  deadlines: string[];
  eventDates: string[];
  eligibility: string[];
  requiredDocuments: string[];
  applicationLinks: string[];
  contactInformation: string[];
  actionItems: string[];
  importantWarnings: string[];
  missingInformation: string[];
  confidence: string;
}

interface NoticeDocument {
  id: string;
  user_id: string;
  title: string;
  category: string;
  original_filename: string;
  mime_type: string;
  analysis: NoticeAnalysis | null;
  created_at: number;
  updated_at: number;
}

const ALLOWED_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_EXTS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
const MAX_BYTES = 8 * 1024 * 1024;

export const CampusIntelPage: React.FC = () => {
  const [documents, setDocuments] = useState<NoticeDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [language, setLanguage] = useState<'English' | 'Hindi' | 'Hinglish'>('English');
  const [titleInput, setTitleInput] = useState('');
  const [noticeText, setNoticeText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [activeAnalysis, setActiveAnalysis] = useState<{
    analysis: NoticeAnalysis;
    provider?: string;
    filename?: string;
    createdAt?: number;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = async () => {
    try {
      const res = await apiFetch<{ documents: NoticeDocument[] }>('/api/notice2action/documents');
      setDocuments(res.documents || []);
    } catch {
      // ignore initial load error
    } finally {
      setLoadingDocs(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const validateAndSetFile = (file: File | null) => {
    setError('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lowerName = file.name.toLowerCase();
    const hasExt = ALLOWED_EXTS.some((ext) => lowerName.endsWith(ext));
    if (!ALLOWED_TYPES.has(file.type) && !hasExt) {
      setError('Unsupported file format. Please upload a PDF, PNG, JPEG, or WebP file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('File exceeds the 8 MB limit. Please upload a smaller document.');
      return;
    }
    setSelectedFile(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (inputMode === 'upload' && !selectedFile) {
      setError('Please select or drag & drop a PDF or image notice to analyze.');
      return;
    }
    if (inputMode === 'paste' && noticeText.trim().length < 15) {
      setError('Please paste at least 15 characters of notice text.');
      return;
    }

    setAnalyzing(true);
    setProgress(20);
    const timer = window.setInterval(() => {
      setProgress((p) => (p < 85 ? p + 12 : p));
    }, 350);

    try {
      let res: { document: NoticeDocument; analysis: NoticeAnalysis; provider: string };
      if (inputMode === 'upload' && selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('language', language);
        if (titleInput.trim()) fd.append('title', titleInput.trim());
        if (noticeText.trim()) fd.append('noticeText', noticeText.trim());
        res = await apiFetch('/api/notice2action/analyze', { method: 'POST', body: fd });
      } else {
        res = await apiFetch('/api/notice2action/analyze', {
          method: 'POST',
          body: JSON.stringify({
            noticeText: noticeText.trim(),
            language,
            ...(titleInput.trim() ? { title: titleInput.trim() } : {}),
          }),
        });
      }

      setProgress(100);
      setActiveAnalysis({
        analysis: res.analysis,
        provider: res.provider,
        filename: res.document?.original_filename || undefined,
        createdAt: res.document?.created_at,
      });
      setSelectedFile(null);
      setNoticeText('');
      setTitleInput('');
      await loadDocuments();
    } catch (err: any) {
      setError(err?.message || 'Unable to analyze notice right now.');
    } finally {
      window.clearInterval(timer);
      setAnalyzing(false);
      window.setTimeout(() => setProgress(0), 400);
    }
  };

  const handleViewDocument = async (id: string) => {
    setError('');
    try {
      const res = await apiFetch<{ document: NoticeDocument }>(`/api/notice2action/documents/${id}`);
      if (res.document?.analysis) {
        setActiveAnalysis({
          analysis: res.document.analysis,
          filename: res.document.original_filename || undefined,
          createdAt: res.document.created_at,
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load notice details.');
    }
  };

  const handleDeleteDocument = async (id: string) => {
    setDeletingId(id);
    setError('');
    try {
      await apiFetch(`/api/notice2action/documents/${id}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Failed to delete notice.');
    } finally {
      setDeletingId(null);
    }
  };

  const allDeadlines = documents.flatMap((d) =>
    (d.analysis?.deadlines || []).map((text) => ({ docId: d.id, title: d.title || d.analysis?.title || 'Notice', text }))
  );
  const allActions = documents.flatMap((d) =>
    (d.analysis?.actionItems || []).map((text) => ({ docId: d.id, title: d.title || d.analysis?.title || 'Notice', text }))
  );

  return (
    <div className="space-y-6">
      {/* Header / Welcome */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 text-white p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 shadow-lg">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> AI-Powered Campus Intelligence
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold mt-2">Campus Intel</h1>
          <p className="text-sm opacity-90 mt-1 max-w-2xl">
            Turn college circulars, exam schedules, scholarship flyers, and PDF notices into clear deadlines, action checklists, and verified summaries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              setInputMode('upload');
              fileInputRef.current?.click();
            }}
            className="px-4 py-2.5 rounded-xl bg-white text-indigo-700 font-semibold text-sm flex items-center gap-2 shadow-sm hover:bg-indigo-50 transition"
          >
            <UploadCloud className="w-4 h-4" /> Upload Notice
          </button>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm flex items-center gap-2 transition"
          >
            <FileText className="w-4 h-4" /> Paste Notice Text
          </button>
        </div>
      </div>

      {/* Quick Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Analyses</p>
          <p className="text-2xl font-bold mt-1 text-indigo-600">{documents.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Upcoming Deadlines</p>
          <p className="text-2xl font-bold mt-1 text-rose-600">{allDeadlines.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Pending Actions</p>
          <p className="text-2xl font-bold mt-1 text-amber-600">{allActions.length}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Recent Notices</p>
          <p className="text-2xl font-bold mt-1 text-emerald-600">{documents.slice(0, 5).length}</p>
        </div>
      </div>

      {/* Analyzer Card */}
      <form
        onSubmit={handleAnalyze}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                inputMode === 'upload' ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Upload PDF / Image
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                inputMode === 'paste' ? 'bg-white dark:bg-slate-900 shadow-sm text-indigo-600' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Paste Notice Text
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-medium text-slate-500">Explanation Language:</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as any)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Notice Title (optional)
          </label>
          <input
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="e.g. End-Semester Exam Registration Circular"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
        </div>

        {inputMode === 'upload' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              validateAndSetFile(e.dataTransfer.files?.[0] || null);
            }}
            className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center transition ${
              dragActive
                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(e) => validateAndSetFile(e.target.files?.[0] || null)}
            />
            <UploadCloud className="w-10 h-10 text-indigo-600 mx-auto mb-2" />
            {selectedFile ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{selectedFile.name}</p>
                <p className="text-xs text-slate-500">{(selectedFile.size / 1024).toFixed(1)} KB · Ready to analyze</p>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                >
                  <X className="w-3.5 h-3.5" /> Remove file
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm font-medium">Drag and drop your notice here, or</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-100"
                >
                  Browse Files
                </button>
                <p className="text-xs text-slate-400">Supports PDF, PNG, JPEG, WebP up to 8 MB</p>
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Paste Official Notice Text *
            </label>
            <textarea
              rows={5}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder="Paste the full college circular, scholarship notice, or exam announcement here..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>
        )}

        {analyzing && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Analyzing document with Campus Intel AI...</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-indigo-600 transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between flex-wrap gap-3">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            Campus Intel separates extracted facts from AI interpretations and never invents dates or links.
          </p>
          <button
            type="submit"
            disabled={analyzing}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60"
          >
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />}
            {analyzing ? 'Analyzing...' : 'Analyze with Campus Intel'}
          </button>
        </div>
      </form>

      {/* Active Analysis Results */}
      {activeAnalysis && (
        <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-2xl p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                  {activeAnalysis.analysis.category || 'General'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800">
                  {activeAnalysis.analysis.language}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    activeAnalysis.analysis.confidence === 'high'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  Confidence: {activeAnalysis.analysis.confidence || 'medium'}
                </span>
              </div>
              <h2 className="text-xl font-bold">{activeAnalysis.analysis.title}</h2>
              {activeAnalysis.analysis.organisation && (
                <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <Building2 className="w-4 h-4" /> {activeAnalysis.analysis.organisation}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveAnalysis(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close analysis"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            <strong>Fact vs. AI Interpretation Notice:</strong> Dates, eligibility rules, links, and contacts below reflect only what is stated in the notice. Summary and action steps are AI-generated guidance. Check <em>Missing Information</em> before acting.
          </div>

          {/* Summary */}
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold flex items-center gap-1.5 text-indigo-600">
              <Sparkles className="w-4 h-4" /> AI Summary & Interpretation
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {activeAnalysis.analysis.summary || 'No summary provided.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InfoListCard title="Deadlines (Extracted)" icon={<Clock className="w-4 h-4 text-rose-500" />} items={activeAnalysis.analysis.deadlines} empty="No explicit deadlines found in notice." />
            <InfoListCard title="Event Dates (Extracted)" icon={<Calendar className="w-4 h-4 text-indigo-500" />} items={activeAnalysis.analysis.eventDates} empty="No event dates stated." />
            <InfoListCard title="Action Items (AI Checklist)" icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />} items={activeAnalysis.analysis.actionItems} empty="No action items extracted." />
            <InfoListCard title="Eligibility (Extracted)" icon={<ShieldCheck className="w-4 h-4 text-sky-500" />} items={activeAnalysis.analysis.eligibility} empty="Eligibility criteria not explicitly stated." />
            <InfoListCard title="Required Documents (Extracted)" icon={<FileText className="w-4 h-4 text-violet-500" />} items={activeAnalysis.analysis.requiredDocuments} empty="No specific documents listed." />
            <InfoListCard title="Important Warnings" icon={<AlertTriangle className="w-4 h-4 text-amber-500" />} items={activeAnalysis.analysis.importantWarnings} empty="No special warnings noted." />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" /> Application Links
              </h4>
              {activeAnalysis.analysis.applicationLinks.length === 0 ? (
                <p className="text-xs text-slate-400">No application URLs stated in notice.</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {activeAnalysis.analysis.applicationLinks.map((lnk, i) => (
                    <li key={i}>
                      {/^https?:\/\//i.test(lnk) ? (
                        <a href={lnk} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline break-all">
                          {lnk}
                        </a>
                      ) : (
                        <span className="break-all">{lnk}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <InfoListCard title="Contact Information" icon={<Phone className="w-4 h-4 text-slate-500" />} items={activeAnalysis.analysis.contactInformation} empty="No contact details stated." />
          </div>

          {activeAnalysis.analysis.missingInformation.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4" /> Missing / Unclear Information (Not Invented)
              </h4>
              <ul className="list-disc pl-5 text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                {activeAnalysis.analysis.missingInformation.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Upcoming Deadlines & Pending Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-rose-500" /> Upcoming Deadlines
          </h3>
          {allDeadlines.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">No deadlines extracted yet. Upload or paste a campus notice above.</p>
          ) : (
            <div className="space-y-2">
              {allDeadlines.slice(0, 6).map((d, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleViewDocument(d.docId)}
                  className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-start justify-between gap-2 transition"
                >
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{d.text}</p>
                    <p className="text-[11px] text-slate-500">{d.title}</p>
                  </div>
                  <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Pending Actions
          </h3>
          {allActions.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">No pending actions yet. Campus Intel will list actionable steps from your notices.</p>
          ) : (
            <div className="space-y-2">
              {allActions.slice(0, 6).map((a, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleViewDocument(a.docId)}
                  className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-start justify-between gap-2 transition"
                >
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{a.text}</p>
                    <p className="text-[11px] text-slate-500">{a.title}</p>
                  </div>
                  <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Document History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base">Recent Analyses & Document History</h3>
            <p className="text-xs text-slate-500">Your saved Campus Intel notice extractions.</p>
          </div>
        </div>

        {loadingDocs ? (
          <div className="p-8 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          </div>
        ) : documents.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No analyzed notices yet. Upload a PDF/image or paste notice text to get started.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {documents.map((doc) => (
              <div key={doc.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm truncate">{doc.original_filename || doc.title || 'Pasted Notice'}</p>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      {doc.category || 'General'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      {doc.analysis ? `Analyzed (${doc.analysis.confidence || 'medium'})` : 'Saved'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {doc.title && doc.original_filename ? `${doc.title} · ` : ''}
                    Uploaded {new Date(doc.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleViewDocument(doc.id)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> View Details
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === doc.id}
                    onClick={() => handleDeleteDocument(doc.id)}
                    className="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                    title="Delete notice"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

function InfoListCard({
  title,
  icon,
  items,
  empty,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
  empty: string;
}) {
  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
        {icon} {title}
      </h4>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">{empty}</p>
      ) : (
        <ul className="list-disc pl-4 text-xs text-slate-700 dark:text-slate-300 space-y-1">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
