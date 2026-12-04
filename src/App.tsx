import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AutoGraderModule } from './components/AutoGraderModule';
import { ExamComposerModule } from './components/ExamComposerModule';
import { ExamGeneratorModule } from './components/ExamGeneratorModule';
import { PaperKeySolverModule } from './components/PaperKeySolverModule';
import { TeacherPortalModule } from './components/TeacherPortalModule';
import {
  AnswerKeyContext,
  AppModule,
  SavedExamRecord,
  StudentSubmission,
} from './types/exam';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const NAV_ITEMS: Array<{ id: AppModule; label: string }> = [
  { id: 'generator', label: 'A4 Generator' },
  { id: 'composer', label: 'Composer' },
  { id: 'solver', label: 'Key Solver' },
  { id: 'grader', label: 'Auto-Grader' },
  { id: 'portal', label: 'Teacher Portal' },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<AppModule>('generator');
  const [submissions, setSubmissions] = useState<StudentSubmission[]>([]);
  const [savedExams, setSavedExams] = useState<SavedExamRecord[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [answerKey, setAnswerKey] = useState<AnswerKeyContext>({
    name: '',
    text: '',
    images: [],
  });
  const [activeExamMeta, setActiveExamMeta] = useState({
    title: 'Unit 2: Human Nervous System',
    subject: 'General Science',
    grade: 'Grade VIII',
  });

  const notify = (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  };

  useEffect(() => {
    let mounted = true;
    fetch('/api/portal/state')
      .then((res) => (res.ok ? res.json() : { exams: [], submissions: [] }))
      .then((data) => {
        if (!mounted) return;
        setSavedExams(Array.isArray(data.exams) ? data.exams : []);
        setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
      })
      .catch(() => {
        // Silent initial fetch fallback; empty arrays remain
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSendKeyToGrader = (
    keyText: string,
    examTitle: string,
    subject: string,
    grade: string
  ) => {
    setAnswerKey({
      name: `${examTitle} (Official Key)`,
      text: keyText,
      images: [],
    });
    setActiveExamMeta({
      title: examTitle,
      subject,
      grade,
    });
    setActiveModule('grader');
    notify(`Loaded official key for "${examTitle}" into Auto-Grader.`, 'success');
  };

  const handleSaveExamToPortal = async (exam: Omit<SavedExamRecord, 'id' | 'createdAt'>) => {
    try {
      const res = await fetch('/api/portal/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exam),
      });
      if (!res.ok) return;
      const saved = await res.json();
      setSavedExams((prev) => [saved, ...prev.filter((e) => e.id !== saved.id)]);
    } catch {
      // Non-blocking save
    }
  };

  const handleSubmissionGraded = async (submission: StudentSubmission) => {
    setSubmissions((prev) => [submission, ...prev.filter((s) => s.id !== submission.id)]);
    try {
      const res = await fetch('/api/portal/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submission),
      });
      if (res.ok) {
        const persisted = await res.json();
        setSubmissions((prev) => [persisted, ...prev.filter((s) => s.id !== persisted.id)]);
      }
    } catch {
      // Kept in memory if offline
    }
  };

  const handleUpdateSubmission = async (id: string, updates: Partial<StudentSubmission>) => {
    const res = await fetch(`/api/portal/submissions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not update submission');
    }
    const updated = await res.json();
    setSubmissions((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const handleDeleteSubmission = async (id: string) => {
    try {
      const res = await fetch(`/api/portal/submissions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSubmissions((prev) => prev.filter((s) => s.id !== id));
        notify('Submission deleted.', 'info');
      }
    } catch {
      notify('Could not delete submission.', 'error');
    }
  };

  const handleDeleteExam = async (id: string) => {
    try {
      const res = await fetch(`/api/portal/exams/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSavedExams((prev) => prev.filter((e) => e.id !== id));
        notify('Saved exam & official key deleted.', 'info');
      } else {
        notify('Could not delete saved exam.', 'error');
      }
    } catch {
      notify('Could not delete saved exam.', 'error');
    }
  };

  const handlePrimaryHeaderAction = () => {
    if (activeModule === 'generator' || activeModule === 'composer' || activeModule === 'solver') {
      window.print();
    } else if (activeModule === 'grader') {
      setActiveModule('portal');
    } else {
      setActiveModule('grader');
    }
  };

  const primaryActionLabel =
    activeModule === 'generator' || activeModule === 'composer' || activeModule === 'solver'
      ? 'Print / Save PDF'
      : activeModule === 'grader'
        ? 'Teacher Portal'
        : 'Grade Paper';

  return (
    <div className="print-shell min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveModule('generator')}
            className="text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ExamSuite
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-indigo-600 text-slate-950 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>

        {/* Mobile Responsive Sub-Nav */}
        <nav className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Non-blocking Toast Banner */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 max-w-sm w-full px-4 sm:px-0">
          <div
            className={`px-4 py-3 rounded-xl border shadow-lg text-xs font-medium flex items-center justify-between gap-3 ${
              toast.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : toast.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : toast.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-indigo-600 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="print-main flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeModule === 'generator' && (
          <ExamGeneratorModule
            onSendKeyToGrader={handleSendKeyToGrader}
            onSaveExamToPortal={handleSaveExamToPortal}
            onNotify={notify}
          />
        )}

        {activeModule === 'composer' && (
          <ExamComposerModule
            onSendKeyToGrader={handleSendKeyToGrader}
            onSaveExamToPortal={handleSaveExamToPortal}
            onNotify={notify}
          />
        )}

        {activeModule === 'solver' && (
          <PaperKeySolverModule
            onSendKeyToGrader={handleSendKeyToGrader}
            onSaveExamToPortal={handleSaveExamToPortal}
            onNotify={notify}
          />
        )}

        {activeModule === 'grader' && (
          <AutoGraderModule
            answerKey={answerKey}
            onUpdateAnswerKey={setAnswerKey}
            defaultExamTitle={activeExamMeta.title}
            defaultSubject={activeExamMeta.subject}
            defaultGrade={activeExamMeta.grade}
            onSubmissionGraded={handleSubmissionGraded}
            onOpenPortal={() => setActiveModule('portal')}
            onNotify={notify}
          />
        )}

        {activeModule === 'portal' && (
          <TeacherPortalModule
            submissions={submissions}
            savedExams={savedExams}
            onUpdateSubmission={handleUpdateSubmission}
            onDeleteSubmission={handleDeleteSubmission}
            onDeleteExam={handleDeleteExam}
            onLoadExamKey={(keyText, title, subject, grade) => {
              setAnswerKey({ name: `${title} (Saved Key)`, text: keyText, images: [] });
              setActiveExamMeta({ title, subject, grade });
            }}
            onGoToGrader={() => setActiveModule('grader')}
            onNotify={notify}
          />
        )}
      </main>
    </div>
  );
}
