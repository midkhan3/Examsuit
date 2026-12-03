import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ComposerPaperData, ExamDirection, GeneratedPaperData, GradedPage, StudentSubmission } from '../types/exam';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface CompressedImageAsset {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  dataUrl: string;
  sizeKB: number;
}

export async function compressImageFile(file: File, maxDim = 1500, quality = 0.82): Promise<CompressedImageAsset> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (!w || !h) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error(`Invalid image dimensions for ${file.name}`));
          return;
        }
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1];
        const sizeKB = Math.round((base64.length * 3) / 4 / 1024);
        URL.revokeObjectURL(objectUrl);
        resolve({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          mimeType: 'image/jpeg',
          base64,
          dataUrl,
          sizeKB,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not load image ${file.name}`));
    };
    img.src = objectUrl;
  });
}

export async function renderPdfToPageImages(
  file: File,
  maxPages = 4,
  scale = 1.9
): Promise<Array<{ pageNum: number; dataUrl: string; width: number; height: number }>> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const count = Math.min(pdf.numPages, maxPages);
  const pages: Array<{ pageNum: number; dataUrl: string; width: number; height: number }> = [];
  const maxDim = 1550;

  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const maxBaseDim = Math.max(baseVp.width, baseVp.height) || 1000;
    const effectiveScale = Math.min(scale, maxDim / maxBaseDim);
    const viewport = page.getViewport({ scale: effectiveScale });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    pages.push({
      pageNum: i,
      dataUrl: canvas.toDataURL('image/jpeg', 0.84),
      width: canvas.width,
      height: canvas.height,
    });
  }
  return pages;
}

export async function parseApiJsonResponse<T = any>(res: Response, fallbackError: string): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (trimmed.startsWith('<')) {
    if (res.status === 404 || res.status === 405 || trimmed.includes('<div id="root">')) {
      throw new Error(
        'AI backend service is not running on this host (HTML returned instead of JSON). Run the full-stack server or open the AI Studio preview URL.'
      );
    }
    throw new Error(
      `Server returned an HTML error page (HTTP ${res.status || 'Error'}). Please retry or upload a smaller file.`
    );
  }

  let data: any;
  try {
    data = trimmed ? JSON.parse(trimmed) : {};
  } catch {
    throw new Error(`Invalid server response (HTTP ${res.status}): ${trimmed.slice(0, 120) || fallbackError}`);
  }

  if (!res.ok) {
    throw new Error(data?.error || fallbackError);
  }
  return data as T;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function parseRawTextOffline(rawText: string, existingMeta: ComposerPaperData['meta']): ComposerPaperData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rtlChars = (rawText.match(/[\u0600-\u06FF]/g) || []).length;
  const isRtl = rtlChars > rawText.length * 0.15;
  const hasPashtoChars = /[ښځډړڼګېۍ]/.test(rawText);
  const detectedLang = !isRtl ? 'English' : hasPashtoChars ? 'Pashto' : 'Urdu';
  const direction: ExamDirection = isRtl ? 'rtl' : 'ltr';

  const secAItems: Array<{ text: string; options: string[] }> = [];
  const secBItems: Array<{ text: string; options: string[] }> = [];
  const secCBlocks: Array<{ prompt: string; marks: string; items: Array<{ text: string; options: string[] }> }> = [];

  let currentSec: 'A' | 'B' | 'C' = 'B';
  let title = existingMeta.title;

  lines.forEach((line, idx) => {
    const lower = line.toLowerCase();
    if (idx === 0 && /(exam|paper|semester|term|پرچہ|امتحان|مضمون|subject)/i.test(line)) {
      title = line;
      return;
    }
    if (/(section\s*a|mcq|multiple\s*choice|معروضی|درست\s*جواب|انتخاب)/i.test(lower)) {
      currentSec = 'A';
      return;
    }
    if (/(section\s*b|short\s*question|مختصر\s*سوال|لنډ\s*سوال)/i.test(lower)) {
      currentSec = 'B';
      return;
    }
    if (/(section\s*c|long\s*question|تفصیلی\s*سوال|مضمون|درخواست|essay|application)/i.test(lower)) {
      currentSec = 'C';
      return;
    }

    const cleanLine = line.replace(/^((Q\.?\s*\d+|[IVX]+|\d+)[.)\-:]\s*|[-*•]\s*)/i, '').trim();
    if (!cleanLine) return;

    const qSplit = cleanLine.match(/^(.+?[؟?:])\s*(.+)$/);
    if (qSplit) {
      const stem = qSplit[1].trim();
      const rest = qSplit[2].trim();
      const opts = rest
        .split(/\s*(?:[A-Da-d]\)|[،,/|])\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (opts.length >= 4) {
        secAItems.push({ text: stem, options: opts.slice(0, 4) });
        return;
      }
    }

    if (currentSec === 'A') {
      secAItems.push({ text: cleanLine, options: ['Option A', 'Option B', 'Option C', 'Option D'] });
    } else if (currentSec === 'C') {
      secCBlocks.push({ prompt: cleanLine, marks: '', items: [] });
    } else {
      secBItems.push({ text: cleanLine, options: [] });
    }
  });

  return {
    language: detectedLang,
    direction,
    meta: { ...existingMeta, title },
    sectionA: secAItems.length
      ? [
          {
            prompt: isRtl ? 'درست جواب کا انتخاب کریں / درست جواب انتخاب کړئ' : 'Choose the correct option.',
            marks: '',
            items: secAItems,
          },
        ]
      : [],
    sectionB: secBItems.length
      ? [
          {
            prompt: isRtl ? 'مختصر سوالات کے جوابات تحریر کریں' : 'Answer the following short questions.',
            marks: '',
            items: secBItems,
          },
        ]
      : [],
    sectionC: secCBlocks,
  };
}

export function escapeHtml(str: string | number | undefined | null): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildAnswerKeyTextFromGenerated(data: GeneratedPaperData): string {
  const letters = ['a', 'b', 'c', 'd'];
  const lines: string[] = ['OFFICIAL ANSWER KEY'];
  if (data.mcqs?.length) {
    lines.push('MCQs (1 mark each):');
    lines.push(
      data.mcqs
        .map((m, idx) => `${idx + 1}-${letters[m.answerIndex] || 'a'}) ${m.options?.[m.answerIndex] || ''}`)
        .join('\n')
    );
  }
  if (data.shortQuestions?.length) {
    lines.push('\nShort Questions Marking Guide:');
    data.shortQuestions.forEach((sq, idx) => {
      lines.push(`Short Q.${idx + 1} (${sq.marks} marks): ${sq.q}`);
    });
  }
  if (data.longQuestions?.length) {
    lines.push('\nLong Questions Marking Guide:');
    data.longQuestions.forEach((lq, idx) => {
      lines.push(`Long Q.${idx + 1} (${lq.marks} marks): ${lq.q}`);
    });
  }
  return lines.join('\n');
}

export function compositeGradedPageToDataUrl(page: GradedPage): Promise<string> {
  return new Promise((resolve) => {
    const baseImg = new Image();
    baseImg.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = baseImg.naturalWidth || 900;
      canvas.height = baseImg.naturalHeight || 1160;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(page.imageDataUrl);
        return;
      }
      ctx.drawImage(baseImg, 0, 0, canvas.width, canvas.height);
      const scale = canvas.width / 680;

      (page.marks || []).forEach((mark) => {
        const cx = (mark.xPct / 100) * canvas.width;
        const cy = (mark.yPct / 100) * canvas.height;
        ctx.save();
        ctx.strokeStyle = '#dc2626';
        ctx.fillStyle = '#dc2626';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (mark.type === 'tick') {
          ctx.lineWidth = 4.2 * scale;
          ctx.beginPath();
          ctx.moveTo(cx - 12 * scale, cy + 1 * scale);
          ctx.lineTo(cx - 4 * scale, cy + 9 * scale);
          ctx.lineTo(cx + 14 * scale, cy - 11 * scale);
          ctx.stroke();
        } else if (mark.type === 'cross') {
          ctx.lineWidth = 4 * scale;
          ctx.beginPath();
          ctx.moveTo(cx - 10 * scale, cy - 10 * scale);
          ctx.lineTo(cx + 10 * scale, cy + 10 * scale);
          ctx.moveTo(cx + 10 * scale, cy - 10 * scale);
          ctx.lineTo(cx - 10 * scale, cy + 10 * scale);
          ctx.stroke();
        } else if (mark.type === 'score') {
          ctx.translate(cx, cy);
          ctx.rotate(-0.12);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 44 * scale, 26 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 3.5 * scale;
          ctx.stroke();
          ctx.fillStyle = '#dc2626';
          ctx.textAlign = 'center';
          ctx.font = `bold ${Math.round(11 * scale)}px sans-serif`;
          ctx.fillText('MARKS', 0, -6 * scale);
          ctx.font = `bold ${Math.round(19 * scale)}px Kalam, cursive`;
          ctx.fillText(mark.text, 0, 14 * scale);
        } else if (mark.type === 'text') {
          ctx.font = `bold ${Math.round(16 * scale)}px Kalam, cursive`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const metrics = ctx.measureText(mark.text);
          const padX = 5 * scale;
          const boxH = 20 * scale;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.fillRect(cx - metrics.width / 2 - padX, cy - boxH / 2, metrics.width + padX * 2, boxH);
          ctx.fillStyle = '#dc2626';
          ctx.fillText(mark.text, cx, cy);
        }
        ctx.restore();
      });

      resolve(canvas.toDataURL('image/png'));
    };
    baseImg.src = page.imageDataUrl;
  });
}

export function exportSubmissionsToCsv(submissions: StudentSubmission[]): void {
  const headers = ['Submission ID', 'Student Name', 'Roll No', 'Exam Title', 'Subject', 'Grade', 'Obtained Marks', 'Total Marks', 'Percentage', 'Status', 'Submitted At', 'Teacher Notes'];
  const rows = submissions.map((s) =>
    [
      s.id,
      s.studentName,
      s.rollNo,
      s.examTitle,
      s.subject,
      s.grade,
      s.obtainedMarks,
      s.totalMarks,
      `${s.percentage.toFixed(1)}%`,
      s.status,
      s.submittedAt,
      s.teacherNotes || '',
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ExamSuite_Grades_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateSampleAttemptedSheetImage(): { imageDataUrl: string; answerKeyText: string } {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { imageDataUrl: '', answerKeyText: '' };

  ctx.fillStyle = '#fdfdfd';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('GHS PARMOLI SWABI — UNIT TEST', 450, 70);

  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('General Science & English | Class VIII | Total Marks: 10', 450, 105);

  ctx.textAlign = 'left';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Student Name:  Muhammad Talha', 60, 152);
  ctx.fillText('Roll No:  14', 660, 152);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 175);
  ctx.lineTo(840, 175);
  ctx.stroke();

  const items = [
    { q: '1. The gas essential for respiration is:   (a) Nitrogen   (b) Oxygen   (c) CO2', ans: 'Student circled: (b) Oxygen', y: 245 },
    { q: '2. Plural of the word "Child" is:  _______________________', ans: 'childs', y: 375 },
    { q: '3. Plants prepare their food by:  _______________________', ans: 'Photosynthesis', y: 505 },
    { q: '4. Define Habitat in one sentence.', ans: 'Ans: The natural home where an organism lives and grows is called habitat.', y: 645 },
    { q: '5. Write the past tense of "Go" and "Write".', ans: 'Ans: Went and Written', y: 815 },
  ];

  items.forEach((item) => {
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(item.q, 60, item.y);

    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'italic 23px Georgia, serif';
    ctx.fillText(item.ans, 95, item.y + 46);
  });

  const answerKeyText = [
    'Q1: (b) Oxygen (2 marks)',
    'Q2: children (2 marks)',
    'Q3: Photosynthesis (2 marks)',
    'Q4: Natural home where an organism lives (2 marks)',
    'Q5: went, wrote (2 marks)',
  ].join('\n');

  return {
    imageDataUrl: canvas.toDataURL('image/jpeg', 0.92),
    answerKeyText,
  };
}
