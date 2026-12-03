import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  FileUp,
  KeyRound,
  LayoutDashboard,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AnswerKeyContext,
  GradeMark,
  GradedPage,
  QuestionEvaluation,
  StudentSubmission,
} from '../types/exam';
import {
  compositeGradedPageToDataUrl,
  generateSampleAttemptedSheetImage,
  parseApiJsonResponse,
  readFileAsDataUrl,
  renderPdfToPageImages,
} from '../utils/documentHelpers';

interface AutoGraderModuleProps {
  answerKey: AnswerKeyContext;
  onUpdateAnswerKey: (next: AnswerKeyContext) => void;
  defaultExamTitle: string;
  defaultSubject: string;
  defaultGrade: string;
  onSubmissionGraded: (submission: StudentSubmission) => Promise<void>;
  onOpenPortal: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AutoGraderModule: React.FC<AutoGraderModuleProps> = ({
  answerKey,
  onUpdateAnswerKey,
  defaultExamTitle,
  defaultSubject,
  defaultGrade,
  onSubmissionGraded,
  onOpenPortal,
  onNotify,
}) => {
  const [studentName, setStudentName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [examTitle, setExamTitle] = useState(defaultExamTitle || 'Unit Test');
  const [subject, setSubject] = useState(defaultSubject || 'General Science');
  const [grade, setGrade] = useState(defaultGrade || 'Grade VIII');

  const [pages, setPages] = useState<GradedPage[]>([]);
  const [isGrading, setIsGrading] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [feedbackSummary, setFeedbackSummary] = useState('');
  const [showKeyEditor, setShowKeyEditor] = useState(false);

  const studentFilesRef = useRef<HTMLInputElement | null>(null);
  const keyFilesRef = useRef<HTMLInputElement | null>(null);

  const hasAnswerKey = answerKey.images.length > 0 || answerKey.text.trim().length > 0;

  const totalObtained = pages.reduce((sum, p) => sum + Number(p.obtainedMarks || 0), 0);
  const totalPossible = pages.reduce((sum, p) => sum + Number(p.totalMarks || 0), 0);
  const percentage = totalPossible > 0 ? (totalObtained / totalPossible) * 100 : 0;

  const computeGradeLetter = (pct: number): string => {
    if (pct >= 90) return 'A+';
    if (pct >= 80) return 'A';
    if (pct >= 70) return 'B';
    if (pct >= 60) return 'C';
    if (pct >= 50) return 'D';
    return 'F';
  };

  const handleUploadAnswerKey = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const keyImgs: string[] = [];
      for (const file of files) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const pdfPages = await renderPdfToPageImages(file, 4, 1.8);
          pdfPages.forEach((p) => keyImgs.push(p.dataUrl));
        } else if (file.type.startsWith('image/')) {
          keyImgs.push(await readFileAsDataUrl(file));
        }
      }
      onUpdateAnswerKey({
        ...answerKey,
        images: keyImgs,
        name: `${files[0].name} (${keyImgs.length} pg)`,
      });
      onNotify(`Loaded official Answer Key (${keyImgs.length} page${keyImgs.length > 1 ? 's' : ''}).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load answer key.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const gradeLoadedPages = async (
    targetPages: GradedPage[],
    keyOverrideText?: string,
    overrideName?: string,
    overrideRoll?: string
  ) => {
    if (targetPages.length === 0) return;
    setIsGrading(true);

    const updatedPages: GradedPage[] = [...targetPages];
    const summaries: string[] = [];
    let detectedName = overrideName || studentName;
    let detectedRoll = overrideRoll || rollNo;
    const effectiveKeyText = keyOverrideText !== undefined ? keyOverrideText : answerKey.text;

    try {
      for (let i = 0; i < updatedPages.length; i++) {
        setProgressLabel(`Grading Page ${i + 1} of ${updatedPages.length}...`);
        const pg = updatedPages[i];
        const base64 = pg.imageDataUrl.split(',')[1];

        const res = await fetch('/api/ai/grade-page', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentImageBase64: base64,
            mimeType: 'image/jpeg',
            pageIndex: i,
            totalPages: updatedPages.length,
            answerKeyText: effectiveKeyText,
            answerKeyImages: answerKey.images,
          }),
        });

        const data = await parseApiJsonResponse(res, `Grading failed on page ${i + 1}`);

        if (!detectedName && data.detectedStudentName) {
          detectedName = data.detectedStudentName;
          setStudentName(detectedName);
        }
        if (!detectedRoll && data.detectedRollNo) {
          detectedRoll = data.detectedRollNo;
          setRollNo(detectedRoll);
        }

        const evaluations: QuestionEvaluation[] = Array.isArray(data.evaluations) ? data.evaluations : [];
        const marks: GradeMark[] = [];

        evaluations.forEach((ev, eIdx) => {
          const xPct = Math.max(3, Math.min(96, (ev.markX / 1000) * 100));
          const yPct = Math.max(3, Math.min(97, (ev.markY / 1000) * 100));

          marks.push({
            id: `ev_${i}_${eIdx}`,
            type: ev.isCorrect ? 'tick' : 'cross',
            xPct,
            yPct,
            text: '',
          });

          if (!ev.isCorrect && ev.correctionNote) {
            marks.push({
              id: `corr_${i}_${eIdx}`,
              type: 'text',
              xPct: Math.min(88, xPct + 14),
              yPct,
              text: ev.correctionNote,
            });
          }
        });

        const obtained = Number(data.obtainedMarks ?? 0);
        const total = Number(data.totalMarks ?? 0);
        marks.push({
          id: `score_${i}`,
          type: 'score',
          xPct: 83,
          yPct: 11,
          text: `${obtained} / ${total}`,
        });

        if (data.instantFeedbackSummary) {
          summaries.push(data.instantFeedbackSummary);
        }

        updatedPages[i] = {
          ...pg,
          marks,
          obtainedMarks: obtained,
          totalMarks: total,
          evaluations,
        };
        setPages([...updatedPages]);
      }

      const combinedSummary = summaries.join(' ') || 'Automated grading complete.';
      setFeedbackSummary(combinedSummary);

      const sumObt = updatedPages.reduce((acc, p) => acc + p.obtainedMarks, 0);
      const sumTot = updatedPages.reduce((acc, p) => acc + p.totalMarks, 0);
      const pct = sumTot > 0 ? (sumObt / sumTot) * 100 : 0;

      const submission: StudentSubmission = {
        id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        studentName: detectedName.trim() || 'Student Submission',
        rollNo: detectedRoll.trim() || 'N/A',
        examTitle: examTitle.trim() || 'Assessment',
        subject: subject.trim() || 'General',
        grade: grade.trim() || 'Class',
        obtainedMarks: sumObt,
        totalMarks: sumTot,
        percentage: pct,
        status: pct < 50 ? 'needs_review' : 'auto_graded',
        submittedAt: new Date().toISOString(),
        teacherNotes: '',
        instantFeedbackSummary: combinedSummary,
        answerKeyUsed: answerKey.name || (effectiveKeyText ? 'Custom Key' : 'Curriculum Knowledge'),
        pages: updatedPages,
      };

      await onSubmissionGraded(submission);
      onNotify(`Graded ${updatedPages.length} page(s) (${sumObt}/${sumTot}) & logged to Teacher Portal!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Auto-grading failed.', 'error');
    } finally {
      setIsGrading(false);
      setProgressLabel('');
    }
  };

  const handleStudentFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    try {
      const loaded: GradedPage[] = [];
      for (const file of files) {
        if (loaded.length >= 4) break;
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const pdfPages = await renderPdfToPageImages(file, 4 - loaded.length, 2.0);
          pdfPages.forEach((p) =>
            loaded.push({
              id: `pg_${Date.now()}_${loaded.length}`,
              pageLabel: `Page ${loaded.length + 1} (${file.name})`,
              imageDataUrl: p.dataUrl,
              marks: [],
              obtainedMarks: 0,
              totalMarks: 0,
              evaluations: [],
            })
          );
        } else if (file.type.startsWith('image/')) {
          const dataUrl = await readFileAsDataUrl(file);
          loaded.push({
            id: `pg_${Date.now()}_${loaded.length}`,
            pageLabel: `Page ${loaded.length + 1} (${file.name})`,
            imageDataUrl: dataUrl,
            marks: [],
            obtainedMarks: 0,
            totalMarks: 0,
            evaluations: [],
          });
        }
      }

      if (loaded.length === 0) return;
      setPages(loaded);
      // Instant automated grading upon document submission
      await gradeLoadedPages(loaded);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not read submitted document.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadSampleAttempt = async () => {
    const sample = generateSampleAttemptedSheetImage();
    if (!sample.imageDataUrl) return;

    let keyToUse = answerKey.text;
    if (!hasAnswerKey) {
      keyToUse = sample.answerKeyText;
      onUpdateAnswerKey({
        name: 'Sample Science & English Key',
        text: sample.answerKeyText,
        images: [],
      });
    }
    setStudentName('Muhammad Talha');
    setRollNo('14');
    setExamTitle('Unit Test — Science & English');
    setSubject('General Science');
    setGrade('Grade VIII');

    const samplePages: GradedPage[] = [
      {
        id: `sample_${Date.now()}`,
        pageLabel: 'Page 1 (Sample Attempted Sheet)',
        imageDataUrl: sample.imageDataUrl,
        marks: [],
        obtainedMarks: 0,
        totalMarks: 10,
        evaluations: [],
      },
    ];
    setPages(samplePages);
    await gradeLoadedPages(samplePages, keyToUse, 'Muhammad Talha', '14');
  };

  const handleDownloadGradedPage = async (pg: GradedPage, idx: number) => {
    const dataUrl = await compositeGradedPageToDataUrl(pg);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `Graded_${(studentName || 'Student').replace(/\s+/g, '_')}_Page_${idx + 1}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify(`Downloaded graded Page ${idx + 1} PNG.`, 'success');
  };

  const allEvaluations = pages.flatMap((p, pIdx) =>
    (p.evaluations || []).map((ev) => ({ ...ev, pageNum: pIdx + 1 }))
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Submission & Answer Key Column */}
      <aside className="no-print xl:col-span-4 space-y-4">
        {/* Step 1: Official Answer Key */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">1. Official Answer Key</h2>
            {hasAnswerKey && (
              <button
                type="button"
                onClick={() => onUpdateAnswerKey({ name: '', text: '', images: [] })}
                className="text-xs text-rose-600 hover:underline font-medium cursor-pointer"
              >
                Clear Key
              </button>
            )}
          </div>

          <div className="text-xs text-slate-600 border border-slate-200 rounded-lg p-2.5 bg-slate-50 flex items-center justify-between gap-2">
            <span className="truncate font-medium">
              {hasAnswerKey
                ? answerKey.name || `Custom Key (${answerKey.text.split('\n').length} lines)`
                : 'No Answer Key loaded (uses curriculum knowledge)'}
            </span>
            <KeyRound className={`w-4 h-4 shrink-0 ${hasAnswerKey ? 'text-emerald-600' : 'text-slate-400'}`} />
          </div>

          <input
            ref={keyFilesRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            onChange={handleUploadAnswerKey}
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => keyFilesRef.current?.click()}
              className="py-2 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              Upload Key (PDF/Img)
            </button>
            <button
              type="button"
              onClick={() => setShowKeyEditor((v) => !v)}
              className="py-2 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              {showKeyEditor ? 'Hide Key Text' : 'Type / Edit Key'}
            </button>
          </div>

          {showKeyEditor && (
            <textarea
              rows={6}
              value={answerKey.text}
              onChange={(e) =>
                onUpdateAnswerKey({
                  ...answerKey,
                  text: e.target.value,
                  name: answerKey.name || 'Custom Typed Answer Key',
                })
              }
              placeholder="1-a, 2-b, 3-a... or paste full marking guide"
              className="w-full p-2.5 text-xs font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          )}
        </section>

        {/* Step 2: Student Document Submission */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">2. Submit Student Document</h2>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Student Name</label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Auto-detect or type"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Roll No</label>
              <input
                type="text"
                value={rollNo}
                onChange={(e) => setRollNo(e.target.value)}
                placeholder="e.g. 14"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-slate-500 mb-1">Exam Title</label>
              <input
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Grade / Class</label>
              <input
                type="text"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <input
            ref={studentFilesRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            onChange={handleStudentFilesUpload}
            className="hidden"
          />

          <button
            type="button"
            disabled={isGrading}
            onClick={() => studentFilesRef.current?.click()}
            className="w-full py-5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold flex flex-col items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Upload className="w-5 h-5" />
            <span>{isGrading ? progressLabel || 'Auto-Grading Submission...' : 'Submit Student Sheets (PDF / Images)'}</span>
            <span className="text-[11px] text-indigo-100 font-normal">
              Instant automated grading & red-pen feedback upon upload
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={isGrading}
              onClick={handleLoadSampleAttempt}
              className="text-xs text-indigo-600 hover:underline font-semibold cursor-pointer"
            >
              Try Sample Attempted Paper
            </button>
            {pages.length > 0 && (
              <button
                type="button"
                disabled={isGrading}
                onClick={() => gradeLoadedPages(pages)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Re-Grade</span>
              </button>
            )}
          </div>
        </section>

        {/* Instant Feedback Breakdown Card */}
        {pages.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Instant Grading Feedback</h3>
                <p className="text-xs text-slate-500">
                  {studentName || 'Student'} · Roll {rollNo || 'N/A'}
                </p>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold font-mono-tabular text-slate-950">
                  {totalObtained} / {totalPossible}
                </div>
                <div className="text-xs font-mono-tabular text-slate-500">
                  {percentage.toFixed(1)}% · Grade {computeGradeLetter(percentage)}
                </div>
              </div>
            </div>

            {feedbackSummary && (
              <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                {feedbackSummary}
              </p>
            )}

            {allEvaluations.length > 0 && (
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-2.5 font-semibold">Q#</th>
                      <th className="py-2 px-2.5 font-semibold">Chosen</th>
                      <th className="py-2 px-2.5 font-semibold">Key</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Marks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allEvaluations.map((ev, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-mono-tabular font-semibold text-slate-800 flex items-center gap-1">
                          {ev.isCorrect ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <X className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          )}
                          <span>{ev.questionNumber}</span>
                        </td>
                        <td className="py-1.5 px-2.5 text-slate-700 truncate max-w-[90px]">{ev.studentChoice}</td>
                        <td className="py-1.5 px-2.5 text-slate-700 truncate max-w-[90px]">{ev.correctAnswer}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-tabular font-semibold">
                          {ev.marksAwarded}/{ev.maxMarks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenPortal}
              className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Review & Finalize in Teacher Portal</span>
            </button>
          </section>
        )}
      </aside>

      {/* Right Annotated Student Sheets Stage */}
      <section className="xl:col-span-8">
        {pages.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
              <FileCheck2 className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">Automated Grading & Instant Feedback</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Upload a student&apos;s attempted test paper (multi-image screenshots or PDF up to 4 pages). The system automatically compares answers against your Answer Key, marks ticks and corrections in red ink, provides an instant diagnostic breakdown, and logs the submission to the Teacher Portal.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => studentFilesRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileUp className="w-4 h-4" />
                <span>Submit Student Document</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSampleAttempt}
                className="px-4 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Run Sample Auto-Grade
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {pages.map((pg, idx) => (
              <div key={pg.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="font-semibold text-slate-900">{pg.pageLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular font-bold text-rose-700">
                      Page Score: {pg.obtainedMarks} / {pg.totalMarks}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadGradedPage(pg, idx)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Save PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPages((prev) => prev.filter((_, pIdx) => pIdx !== idx))}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove page"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative w-full max-w-[680px] mx-auto border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <img
                    src={pg.imageDataUrl}
                    alt={pg.pageLabel}
                    className="w-full h-auto block select-none pointer-events-none"
                  />

                  {pg.marks.map((mark) => (
                    <div
                      key={mark.id}
                      style={{
                        left: `${mark.xPct}%`,
                        top: `${mark.yPct}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className="absolute z-20 pointer-events-none"
                    >
                      {mark.type === 'tick' && (
                        <svg width="32" height="32" viewBox="0 0 36 36">
                          <path
                            d="M6 19 L14 27 L31 8"
                            fill="none"
                            stroke="#dc2626"
                            strokeWidth="3.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                      {mark.type === 'cross' && (
                        <svg width="28" height="28" viewBox="0 0 32 32">
                          <path
                            d="M7 7 L25 25 M25 7 L7 25"
                            fill="none"
                            stroke="#dc2626"
                            strokeWidth="3.6"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                      {mark.type === 'score' && (
                        <div
                          style={{
                            border: '3px solid #dc2626',
                            borderRadius: '50% 46% 52% 48% / 46% 52% 48% 54%',
                            transform: 'rotate(-7deg)',
                          }}
                          className="font-ink text-red-600 bg-white/95 px-3 py-1 text-center shadow-xs"
                        >
                          <div className="text-[10px] font-sans font-bold uppercase tracking-wider">Marks</div>
                          <div className="text-base font-bold leading-tight">{mark.text}</div>
                        </div>
                      )}
                      {mark.type === 'text' && (
                        <span className="font-ink text-red-600 text-sm font-bold px-1.5 py-0.5 bg-white/90 border border-red-200 rounded shadow-xs whitespace-nowrap">
                          {mark.text}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
