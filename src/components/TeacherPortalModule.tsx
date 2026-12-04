import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  KeyRound,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  GradedPage,
  SavedExamRecord,
  StudentSubmission,
  SubmissionStatus,
} from '../types/exam';
import {
  compositeGradedPageToDataUrl,
  exportSubmissionsToCsv,
} from '../utils/documentHelpers';

interface TeacherPortalModuleProps {
  submissions: StudentSubmission[];
  savedExams: SavedExamRecord[];
  onUpdateSubmission: (id: string, updates: Partial<StudentSubmission>) => Promise<void>;
  onDeleteSubmission: (id: string) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onLoadExamKey: (keyText: string, title: string, subject: string, grade: string) => void;
  onGoToGrader: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const TeacherPortalModule: React.FC<TeacherPortalModuleProps> = ({
  submissions,
  savedExams,
  onUpdateSubmission,
  onDeleteSubmission,
  onDeleteExam,
  onLoadExamKey,
  onGoToGrader,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Manual review working draft for currently selected submission
  const [draftPages, setDraftPages] = useState<GradedPage[]>([]);
  const [draftNotes, setDraftNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const selectedSubmission = useMemo(
    () => submissions.find((s) => s.id === selectedId) || null,
    [submissions, selectedId]
  );

  useEffect(() => {
    if (selectedSubmission) {
      setDraftPages(JSON.parse(JSON.stringify(selectedSubmission.pages || [])));
      setDraftNotes(selectedSubmission.teacherNotes || '');
    } else {
      setDraftPages([]);
      setDraftNotes('');
    }
  }, [selectedSubmission?.id]);

  // Analytics Computations
  const analytics = useMemo(() => {
    const total = submissions.length;
    const avgPct =
      total > 0 ? submissions.reduce((acc, s) => acc + Number(s.percentage || 0), 0) / total : 0;
    const passCount = submissions.filter((s) => Number(s.percentage || 0) >= 50).length;
    const passRate = total > 0 ? (passCount / total) * 100 : 0;
    const pendingCount = submissions.filter((s) => s.status !== 'approved').length;

    const bands = [
      { label: '90–100% (A+)', count: 0, color: 'bg-emerald-600' },
      { label: '80–89% (A)', count: 0, color: 'bg-emerald-500' },
      { label: '70–79% (B)', count: 0, color: 'bg-indigo-600' },
      { label: '50–69% (C/D)', count: 0, color: 'bg-amber-500' },
      { label: '0–49% (Review)', count: 0, color: 'bg-rose-600' },
    ];

    submissions.forEach((s) => {
      const p = Number(s.percentage || 0);
      if (p >= 90) bands[0].count++;
      else if (p >= 80) bands[1].count++;
      else if (p >= 70) bands[2].count++;
      else if (p >= 50) bands[3].count++;
      else bands[4].count++;
    });

    const maxBandCount = Math.max(1, ...bands.map((b) => b.count));

    // Item-level accuracy analysis
    const questionStats = new Map<string, { correct: number; total: number }>();
    submissions.forEach((sub) => {
      (sub.pages || []).forEach((pg) => {
        (pg.evaluations || []).forEach((ev) => {
          const key = ev.questionNumber || '?';
          const curr = questionStats.get(key) || { correct: 0, total: 0 };
          curr.total += 1;
          if (ev.isCorrect) curr.correct += 1;
          questionStats.set(key, curr);
        });
      });
    });

    const itemAnalysis = Array.from(questionStats.entries())
      .map(([qNum, stat]) => ({
        qNum,
        accuracy: Math.round((stat.correct / stat.total) * 100),
        attempts: stat.total,
      }))
      .slice(0, 12);

    return {
      total,
      avgPct,
      passRate,
      pendingCount,
      bands,
      maxBandCount,
      itemAnalysis,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.rollNo.toLowerCase().includes(q) ||
        s.examTitle.toLowerCase().includes(q) ||
        s.subject.toLowerCase().includes(q)
      );
    });
  }, [submissions, searchQuery, statusFilter]);

  const handleOverrideQuestion = (
    pageIdx: number,
    evalIdx: number,
    newCorrect: boolean,
    newMarks: number
  ) => {
    setDraftPages((prev) =>
      prev.map((pg, idx) => {
        if (idx !== pageIdx) return pg;
        const evals = [...pg.evaluations];
        const target = evals[evalIdx];
        if (!target) return pg;
        const clampedMarks = Math.max(0, Math.min(target.maxMarks || 10, newMarks));
        evals[evalIdx] = {
          ...target,
          isCorrect: newCorrect,
          marksAwarded: clampedMarks,
        };

        const obtainedMarks = evals.reduce((sum, e) => sum + Number(e.marksAwarded || 0), 0);
        const totalMarks = evals.reduce((sum, e) => sum + Number(e.maxMarks || 0), 0) || pg.totalMarks;

        // Rebuild red-pen marks cleanly from updated evaluations
        const rebuiltMarks = evals.flatMap((ev, eIdx) => {
          const xPct = Math.max(3, Math.min(96, (ev.markX / 1000) * 100));
          const yPct = Math.max(3, Math.min(97, (ev.markY / 1000) * 100));
          const arr: GradedPage['marks'] = [
            {
              id: `ev_${idx}_${eIdx}`,
              type: ev.isCorrect ? 'tick' : 'cross',
              xPct,
              yPct,
              text: '',
            },
          ];
          if (!ev.isCorrect && ev.correctionNote) {
            arr.push({
              id: `corr_${idx}_${eIdx}`,
              type: 'text',
              xPct: Math.min(88, xPct + 14),
              yPct,
              text: ev.correctionNote,
            });
          }
          return arr;
        });

        rebuiltMarks.push({
          id: `score_${idx}`,
          type: 'score',
          xPct: 83,
          yPct: 11,
          text: `${obtainedMarks} / ${totalMarks}`,
        });

        return {
          ...pg,
          evaluations: evals,
          marks: rebuiltMarks,
          obtainedMarks,
          totalMarks,
        };
      })
    );
  };

  const handleSaveReview = async (nextStatus: SubmissionStatus) => {
    if (!selectedSubmission) return;
    setIsSaving(true);
    try {
      const obtained = draftPages.reduce((sum, p) => sum + Number(p.obtainedMarks || 0), 0);
      const total = draftPages.reduce((sum, p) => sum + Number(p.totalMarks || 0), 0) || selectedSubmission.totalMarks;
      const pct = total > 0 ? (obtained / total) * 100 : 0;

      await onUpdateSubmission(selectedSubmission.id, {
        pages: draftPages,
        obtainedMarks: obtained,
        totalMarks: total,
        percentage: pct,
        teacherNotes: draftNotes,
        status: nextStatus,
      });
      onNotify(
        nextStatus === 'approved'
          ? `Approved & finalized grade (${obtained}/${total}) for ${selectedSubmission.studentName}.`
          : `Saved manual review notes for ${selectedSubmission.studentName}.`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save manual review.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadReviewedPng = async (pg: GradedPage, idx: number) => {
    const url = await compositeGradedPageToDataUrl(pg);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reviewed_${(selectedSubmission?.studentName || 'Student').replace(/\s+/g, '_')}_Pg${idx + 1}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const statusLabel = (st: SubmissionStatus) => {
    if (st === 'approved') return 'Approved';
    if (st === 'needs_review') return 'Needs Review';
    return 'Auto-Graded';
  };

  const statusTextColor = (st: SubmissionStatus) => {
    if (st === 'approved') return 'text-emerald-700';
    if (st === 'needs_review') return 'text-rose-700';
    return 'text-amber-700';
  };

  const draftObtained = draftPages.reduce((s, p) => s + Number(p.obtainedMarks || 0), 0);
  const draftTotal = draftPages.reduce((s, p) => s + Number(p.totalMarks || 0), 0);
  const draftPct = draftTotal > 0 ? (draftObtained / draftTotal) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* KPI Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Submissions</div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-950 mt-1">
            {analytics.total}
          </div>
          <div className="text-xs text-slate-500 mt-1">Graded assessments logged</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Class Average</div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-950 mt-1">
            {analytics.avgPct.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">Mean score across all papers</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Pass Rate (≥ 50%)</div>
          <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
            {analytics.passRate.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">Meeting minimum threshold</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Pending Teacher Review</div>
          <div className="text-2xl font-bold font-mono-tabular text-amber-700 mt-1">
            {analytics.pendingCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Awaiting manual sign-off</div>
        </div>
      </section>

      {/* Analytics Row: Score Distribution & Question Accuracy */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Score Distribution</h2>
            <BarChart3 className="w-4 h-4 text-slate-400" />
          </div>

          {analytics.total === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Distribution bars populate automatically as student papers are graded.
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.bands.map((band) => (
                <div key={band.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{band.label}</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      {band.count} student{band.count === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${band.color} rounded-full transition-all`}
                      style={{ width: `${(band.count / analytics.maxBandCount) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Question-Level Item Accuracy</h2>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>

          {analytics.itemAnalysis.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Per-question accuracy metrics will appear after the first graded submission.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {analytics.itemAnalysis.map((item) => (
                <div key={item.qNum} className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/70">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular font-bold text-slate-800">{item.qNum}</span>
                    <span
                      className={`font-mono-tabular font-bold ${
                        item.accuracy >= 70
                          ? 'text-emerald-700'
                          : item.accuracy >= 50
                            ? 'text-amber-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {item.accuracy}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.accuracy >= 70
                          ? 'bg-emerald-600'
                          : item.accuracy >= 50
                            ? 'bg-amber-500'
                            : 'bg-rose-600'
                      }`}
                      style={{ width: `${item.accuracy}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1 font-mono-tabular">
                    {item.attempts} attempt{item.attempts === 1 ? '' : 's'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Submissions Table & Manual Review Workspace */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Submissions Queue */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Student Submissions Queue</h2>
              {submissions.length > 0 && (
                <button
                  type="button"
                  onClick={() => exportSubmissionsToCsv(submissions)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, roll no, or exam..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                {(['all', 'needs_review', 'auto_graded', 'approved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer whitespace-nowrap ${
                      statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'all' ? 'All' : statusLabel(st)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <FileCheck2 className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">No submissions recorded yet</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Submit and auto-grade a student sheet in the Auto-Grader tab to review scores, override marks, and track class analytics here.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToGrader}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                Open Auto-Grader
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3.5 font-semibold">Student</th>
                    <th className="py-2.5 px-3 font-semibold">Assessment</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Score</th>
                    <th className="py-2.5 px-3.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissions.map((sub) => {
                    const isSelected = sub.id === selectedId;
                    return (
                      <tr
                        key={sub.id}
                        onClick={() => setSelectedId(sub.id)}
                        className={`cursor-pointer transition ${
                          isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-slate-900">{sub.studentName}</div>
                          <div className="text-[11px] text-slate-500 font-mono-tabular">
                            Roll {sub.rollNo} · {new Date(sub.submittedAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-800 truncate max-w-[160px]">{sub.examTitle}</div>
                          <div className="text-[11px] text-slate-500">
                            {sub.subject} · {sub.grade}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">
                          <div className="font-bold text-slate-950">
                            {sub.obtainedMarks}/{sub.totalMarks}
                          </div>
                          <div className="text-[11px] text-slate-500">{sub.percentage.toFixed(1)}%</div>
                        </td>
                        <td className="py-2.5 px-3.5">
                          <span className={`font-semibold ${statusTextColor(sub.status)}`}>
                            {statusLabel(sub.status)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Manual Review & Override Inspector */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          {!selectedSubmission ? (
            <div className="py-12 text-center space-y-2">
              <AlertCircle className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">Select a submission to review</p>
              <p className="text-xs text-slate-500">
                Click any row in the queue to inspect the graded scan, override individual question marks, add teacher notes, and approve the final grade.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-950">{selectedSubmission.studentName}</h3>
                  <p className="text-xs text-slate-500">
                    Roll {selectedSubmission.rollNo} · {selectedSubmission.examTitle} · {selectedSubmission.subject}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold font-mono-tabular text-slate-950">
                    {draftObtained} / {draftTotal}
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-500">
                    {draftPct.toFixed(1)}% · {statusLabel(selectedSubmission.status)}
                  </div>
                </div>
              </div>

              {/* Manual Marks Override Table */}
              {draftPages.map((pg, pIdx) => (
                <div key={pg.id} className="space-y-3 border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{pg.pageLabel}</span>
                    <button
                      type="button"
                      onClick={() => handleDownloadReviewedPng(pg, pIdx)}
                      className="text-indigo-600 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Annotated PNG</span>
                    </button>
                  </div>

                  {/* Annotated Image Preview */}
                  <div className="relative w-full max-w-[460px] mx-auto border border-slate-200 rounded bg-white overflow-hidden">
                    <img src={pg.imageDataUrl} alt={pg.pageLabel} className="w-full h-auto block" />
                    {pg.marks.map((m) => (
                      <div
                        key={m.id}
                        style={{ left: `${m.xPct}%`, top: `${m.yPct}%`, transform: 'translate(-50%, -50%)' }}
                        className="absolute z-10 pointer-events-none"
                      >
                        {m.type === 'tick' && (
                          <svg width="24" height="24" viewBox="0 0 36 36">
                            <path d="M6 19 L14 27 L31 8" fill="none" stroke="#dc2626" strokeWidth="4" strokeLinecap="round" />
                          </svg>
                        )}
                        {m.type === 'cross' && (
                          <svg width="20" height="20" viewBox="0 0 32 32">
                            <path d="M7 7 L25 25 M25 7 L7 25" fill="none" stroke="#dc2626" strokeWidth="4" strokeLinecap="round" />
                          </svg>
                        )}
                        {m.type === 'score' && (
                          <div className="font-ink text-red-600 bg-white/90 border-2 border-red-600 rounded-full px-2.5 py-0.5 text-xs font-bold">
                            {m.text}
                          </div>
                        )}
                        {m.type === 'text' && (
                          <span className="font-ink text-red-600 text-xs font-bold px-1 bg-white/90 border border-red-200 rounded whitespace-nowrap">
                            {m.text}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {pg.evaluations.length > 0 && (
                    <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-1.5 px-2.5 text-left font-semibold">Q#</th>
                            <th className="py-1.5 px-2.5 text-left font-semibold">Student</th>
                            <th className="py-1.5 px-2.5 text-left font-semibold">Key</th>
                            <th className="py-1.5 px-2.5 text-center font-semibold">Mark</th>
                            <th className="py-1.5 px-2.5 text-right font-semibold">Override Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pg.evaluations.map((ev, eIdx) => (
                            <tr key={eIdx}>
                              <td className="py-1.5 px-2.5 font-mono-tabular font-semibold">{ev.questionNumber}</td>
                              <td className="py-1.5 px-2.5 text-slate-700 max-w-[90px] truncate">{ev.studentChoice}</td>
                              <td className="py-1.5 px-2.5 text-slate-700 max-w-[90px] truncate">{ev.correctAnswer}</td>
                              <td className="py-1.5 px-2.5 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOverrideQuestion(
                                      pIdx,
                                      eIdx,
                                      !ev.isCorrect,
                                      !ev.isCorrect ? ev.maxMarks : 0
                                    )
                                  }
                                  className={`p-1 rounded cursor-pointer ${
                                    ev.isCorrect ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                  }`}
                                  title="Toggle Correct / Incorrect"
                                >
                                  {ev.isCorrect ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                                </button>
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                                <input
                                  type="number"
                                  min={0}
                                  max={ev.maxMarks || 10}
                                  step={0.5}
                                  value={ev.marksAwarded}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    handleOverrideQuestion(pIdx, eIdx, val > 0, val);
                                  }}
                                  className="w-14 px-1.5 py-0.5 text-right border border-slate-300 rounded font-mono-tabular"
                                />
                                <span className="text-slate-400 ml-1">/ {ev.maxMarks}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}

              {/* Teacher Remarks */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Teacher Review Notes</label>
                <textarea
                  rows={3}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Add qualitative feedback, partial credit justification, or parent remarks..."
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteSubmission(selectedSubmission.id);
                    setSelectedId(null);
                  }}
                  className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveReview('needs_review')}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    Flag for Review
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveReview('approved')}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve & Finalize Grade</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Saved Exams & Answer Keys Library */}
      {savedExams.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Saved Exam Papers & Official Keys</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedExams.map((ex) => (
              <div key={ex.id} className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="font-semibold text-sm text-slate-900 truncate">{ex.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {ex.subject} · {ex.grade} · {ex.totalMarks} Marks
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadExamKey(ex.answerKeyText, ex.title, ex.subject, ex.grade);
                      onGoToGrader();
                    }}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Load Key in Auto-Grader</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExam(ex.id)}
                    className="py-1.5 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    title="Delete saved exam & key"
                    aria-label={`Delete ${ex.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
