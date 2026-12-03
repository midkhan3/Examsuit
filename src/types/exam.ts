export type AppModule = 'generator' | 'composer' | 'solver' | 'grader' | 'portal';

export type ExamDirection = 'ltr' | 'rtl';
export type RtlFontStyle = 'naskh' | 'nastaliq';
export type QuestionSourceMode = 'slo' | 'exercise' | 'mixed';

export interface McqItem {
  q: string;
  options: string[];
  answerIndex: number;
}

export interface SubjectiveItem {
  q: string;
  marks: number;
}

export interface GeneratedPaperData {
  detectedLanguage: string;
  isRTL: boolean;
  detectedSubject?: string;
  detectedUnitTitle?: string;
  mcqSectionTitle: string;
  shortSectionTitle: string;
  longSectionTitle: string;
  mcqs: McqItem[];
  shortQuestions: SubjectiveItem[];
  longQuestions: SubjectiveItem[];
}

export interface ComposerSubItem {
  text: string;
  options: string[];
  answerIndex?: number;
}

export interface ComposerQuestionBlock {
  prompt: string;
  marks: string;
  items: ComposerSubItem[];
}

export interface ComposerPaperData {
  language: string;
  direction: ExamDirection;
  meta: {
    school: string;
    title: string;
    subject: string;
    grade: string;
    time: string;
    marks: string;
  };
  sectionA: ComposerQuestionBlock[];
  sectionB: ComposerQuestionBlock[];
  sectionC: ComposerQuestionBlock[];
}

export interface SolverAnnotation {
  id: string;
  type: 'bubble' | 'short_text' | 'paragraph';
  text: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  fontSizePx?: number;
}

export interface SolvedSheetPage {
  pageNum: number;
  imageDataUrl: string;
  width: number;
  height: number;
  annotations: SolverAnnotation[];
}

export interface GradeMark {
  id: string;
  type: 'tick' | 'cross' | 'score' | 'text';
  xPct: number;
  yPct: number;
  text: string;
}

export interface QuestionEvaluation {
  questionNumber: string;
  studentChoice: string;
  correctAnswer: string;
  isCorrect: boolean;
  marksAwarded: number;
  maxMarks: number;
  markX: number;
  markY: number;
  correctionNote?: string;
}

export interface GradedPage {
  id: string;
  pageLabel: string;
  imageDataUrl: string;
  marks: GradeMark[];
  obtainedMarks: number;
  totalMarks: number;
  evaluations: QuestionEvaluation[];
}

export type SubmissionStatus = 'auto_graded' | 'needs_review' | 'approved';

export interface StudentSubmission {
  id: string;
  studentName: string;
  rollNo: string;
  examTitle: string;
  subject: string;
  grade: string;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  status: SubmissionStatus;
  submittedAt: string;
  reviewedAt?: string;
  teacherNotes: string;
  instantFeedbackSummary: string;
  answerKeyUsed: string;
  pages: GradedPage[];
}

export interface SavedExamRecord {
  id: string;
  title: string;
  schoolName: string;
  subject: string;
  grade: string;
  totalMarks: string;
  answerKeyText: string;
  createdAt: string;
  source: 'generator' | 'composer' | 'solver';
}

export interface AnswerKeyContext {
  name: string;
  text: string;
  images: string[];
}
