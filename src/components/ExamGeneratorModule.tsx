import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileDown,
  ImagePlus,
  KeyRound,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  GeneratedPaperData,
  QuestionSourceMode,
  SavedExamRecord,
} from '../types/exam';
import {
  buildAnswerKeyTextFromGenerated,
  CompressedImageAsset,
  compressImageFile,
  escapeHtml,
  parseApiJsonResponse,
} from '../utils/documentHelpers';
import { GeneratorPageBlock, paginateGeneratorExam } from '../utils/paginationEngine';
import { SAMPLE_GENERATOR_ENGLISH, SAMPLE_GENERATOR_URDU } from '../utils/samplePapers';

interface ExamGeneratorModuleProps {
  onSendKeyToGrader: (keyText: string, examTitle: string, subject: string, grade: string) => void;
  onSaveExamToPortal: (exam: Omit<SavedExamRecord, 'id' | 'createdAt'>) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ExamGeneratorModule: React.FC<ExamGeneratorModuleProps> = ({
  onSendKeyToGrader,
  onSaveExamToPortal,
  onNotify,
}) => {
  const [images, setImages] = useState<CompressedImageAsset[]>([]);
  const [languageOverride, setLanguageOverride] = useState<string>('auto');
  const [schoolName, setSchoolName] = useState('GHS PARMOLI Swabi');
  const [grade, setGrade] = useState('Grade VIII');
  const [subject, setSubject] = useState('General Science');
  const [unit, setUnit] = useState('Unit 2: Human Nervous System');
  const [timeAllowed, setTimeAllowed] = useState('1 Hour 30 Mins');
  const [totalMarks, setTotalMarks] = useState('50');
  const [sourceMode, setSourceMode] = useState<QuestionSourceMode>('mixed');
  const [mcqCount, setMcqCount] = useState(20);
  const [shortCount, setShortCount] = useState(6);
  const [longCount, setLongCount] = useState(3);
  const [shortLines, setShortLines] = useState(4);
  const [longLines, setLongLines] = useState(11);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [showHeaderSeal, setShowHeaderSeal] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);

  const [paperData, setPaperData] = useState<GeneratedPaperData>(() =>
    JSON.parse(JSON.stringify(SAMPLE_GENERATOR_ENGLISH))
  );

  const sheetRefs = useRef<(HTMLElement | null)[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveLang = useMemo(() => {
    if (languageOverride !== 'auto') {
      return {
        label: languageOverride,
        isRTL: ['Urdu', 'Pashto', 'Arabic'].includes(languageOverride),
      };
    }
    return {
      label: paperData.detectedLanguage || 'English',
      isRTL: Boolean(paperData.isRTL),
    };
  }, [languageOverride, paperData.detectedLanguage, paperData.isRTL]);

  const pagination = useMemo(
    () => paginateGeneratorExam(paperData, totalMarks, shortLines, longLines, effectiveLang.isRTL, showHeaderSeal),
    [paperData, totalMarks, shortLines, longLines, effectiveLang.isRTL, showHeaderSeal]
  );

  // Post-render per-sheet fit guard so no page ever overflows or clips off the bottom
  useEffect(() => {
    sheetRefs.current.slice(0, pagination.totalPages).forEach((sheet) => {
      if (!sheet) return;
      const body = sheet.querySelector('.gen-sheet-body') as HTMLElement | null;
      if (!body) return;

      const mcqRows = Array.from(sheet.querySelectorAll('.gen-mcq-row')) as HTMLElement[];
      const subjItems = Array.from(sheet.querySelectorAll('.gen-subj-item')) as HTMLElement[];
      const ruledLines = Array.from(sheet.querySelectorAll('.ruled-line')) as HTMLElement[];

      mcqRows.forEach((el) => {
        el.style.fontSize = `${pagination.mcqFontPt}pt`;
        el.style.lineHeight = effectiveLang.isRTL ? '1.44' : '1.22';
        el.style.marginBottom = '';
      });
      subjItems.forEach((el) => {
        el.style.marginBottom = '';
      });
      ruledLines.forEach((el) => {
        el.style.height = `${pagination.lineHeightMm}mm`;
      });

      let mPt = pagination.mcqFontPt;
      let lhMm = pagination.lineHeightMm;
      let subjGapPx = 9;
      let mcqGapPx = 4;
      let guard = 0;

      while (body.scrollHeight > body.clientHeight - 1 && guard < 36) {
        guard++;
        if (mcqGapPx > 1 && mcqRows.length > 0) {
          mcqGapPx = Math.max(1, mcqGapPx - 1);
          mcqRows.forEach((el) => {
            el.style.marginBottom = `${mcqGapPx}px`;
          });
        } else if (subjGapPx > 3 && subjItems.length > 0) {
          subjGapPx = Math.max(3, subjGapPx - 2);
          subjItems.forEach((el) => {
            el.style.marginBottom = `${subjGapPx}px`;
          });
        } else if (lhMm > 4.4 && ruledLines.length > 0) {
          lhMm = Number(Math.max(4.4, lhMm - 0.35).toFixed(2));
          ruledLines.forEach((el) => {
            el.style.height = `${lhMm}mm`;
          });
        } else if (mPt > 7.2 && mcqRows.length > 0) {
          mPt = Number(Math.max(7.2, mPt - 0.25).toFixed(2));
          mcqRows.forEach((el) => {
            el.style.fontSize = `${mPt}pt`;
          });
        } else {
          break;
        }
      }
    });
  }, [paperData, pagination, effectiveLang.isRTL, showAnswerKey, showHeaderSeal]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    onNotify(`Optimizing ${files.length} textbook screenshot(s)...`, 'info');
    try {
      const compressed: CompressedImageAsset[] = [];
      for (const file of files) {
        compressed.push(await compressImageFile(file, 1400, 0.82));
      }
      setImages((prev) => [...prev, ...compressed]);
      onNotify(`Added ${compressed.length} textbook page(s) ready for AI generation.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not optimize selected images.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const moveImage = (idx: number, delta: number) => {
    setImages((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleGenerateFromScreenshots = async () => {
    if (images.length === 0) {
      onNotify('Upload at least one textbook screenshot first.', 'error');
      return;
    }
    setIsGenerating(true);
    try {
      const res = await fetch('/api/ai/generate-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: images.map((im) => ({ mimeType: im.mimeType, base64: im.base64 })),
          schoolName,
          grade,
          subject,
          unit,
          sourceMode,
          languagePref: languageOverride,
          mcqCount,
          shortCount,
          longCount,
        }),
      });
      const data = await parseApiJsonResponse(res, 'Failed to generate exam paper');
      setPaperData(data);
      if (data.detectedUnitTitle) setUnit(data.detectedUnitTitle);
      if (data.detectedSubject) setSubject(data.detectedSubject);
      onNotify(`Generated ${data.mcqs?.length || 0} MCQs, ${data.shortQuestions?.length || 0} Short & ${data.longQuestions?.length || 0} Long questions in ${data.detectedLanguage}.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleQuestionCountsChange = (nextMcq: number, nextShort: number, nextLong: number) => {
    setMcqCount(nextMcq);
    setShortCount(nextShort);
    setLongCount(nextLong);

    const base = effectiveLang.isRTL ? SAMPLE_GENERATOR_URDU : SAMPLE_GENERATOR_ENGLISH;
    setPaperData((prev) => {
      const mcqs = [...prev.mcqs];
      while (mcqs.length < nextMcq) mcqs.push({ ...base.mcqs[mcqs.length % base.mcqs.length] });
      const shortQuestions = [...prev.shortQuestions];
      while (shortQuestions.length < nextShort)
        shortQuestions.push({ ...base.shortQuestions[shortQuestions.length % base.shortQuestions.length] });
      const longQuestions = [...prev.longQuestions];
      while (longQuestions.length < nextLong)
        longQuestions.push({ ...base.longQuestions[longQuestions.length % base.longQuestions.length] });

      return {
        ...prev,
        mcqs: mcqs.slice(0, nextMcq),
        shortQuestions: shortQuestions.slice(0, nextShort),
        longQuestions: longQuestions.slice(0, nextLong),
      };
    });
  };

  const handleExportDoc = () => {
    const isRTL = effectiveLang.isRTL;
    const dirAttr = isRTL ? 'rtl' : 'ltr';
    const alignAttr = isRTL ? 'right' : 'left';
    const fontFamily = isRTL
      ? "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', Arial, sans-serif"
      : "'Calibri', 'Arial', sans-serif";
    const omrLetters = ['A', 'B', 'C', 'D'];
    const labels = isRTL
      ? { name: 'نام طالب علم:', roll: 'رول نمبر:', time: 'وقت:', marks: 'کل نمبر:' }
      : { name: 'Name:', roll: 'Roll No:', time: 'Time:', marks: 'Marks:' };

    const mcqFontPt = `${pagination.mcqFontPt}pt`;
    const rowHeightPt = Math.round(pagination.lineHeightMm * 2.55);
    const totalPages = pagination.totalPages;

    const renderMcqCell = (entry: { number: number; item: typeof paperData.mcqs[number] } | null) => {
      if (!entry) return `<td width="50%" valign="top"></td>`;
      const { number, item } = entry;
      const opts = (item.options || []).slice(0, 4);
      const optBadge = (oIdx: number) => {
        if (oIdx >= opts.length) return `<td width="50%"></td>`;
        const isCorrect = showAnswerKey && Number(item.answerIndex) === oIdx;
        return `
          <td width="50%" valign="top" dir="${dirAttr}" align="${alignAttr}" style="padding:1pt 2pt; font-size:${mcqFontPt}; font-family:${fontFamily}; color:#1e293b;">
            <span dir="ltr" style="display:inline-block; font-family:Arial,sans-serif; font-size:7pt; font-weight:bold; border:1pt solid ${isCorrect ? '#047857' : '#1e293b'}; background:${isCorrect ? '#059669' : '#ffffff'}; color:${isCorrect ? '#ffffff' : '#0f172a'}; padding:0.5pt 3pt; border-radius:8pt;">${omrLetters[oIdx]}</span>
            <span>&nbsp;${escapeHtml(opts[oIdx])}</span>
          </td>
        `;
      };
      return `
        <td width="50%" valign="top" dir="${dirAttr}" align="${alignAttr}" style="padding:2pt 5pt; vertical-align:top;">
          <div style="font-weight:bold; font-size:${mcqFontPt}; font-family:${fontFamily}; color:#0f172a; margin-bottom:1pt;">${number}. ${escapeHtml(item.q)}</div>
          <table width="100%" border="0" cellspacing="0" cellpadding="0" dir="${dirAttr}" style="border-collapse:collapse;">
            <tr>${optBadge(0)}${optBadge(1)}</tr>
            <tr>${optBadge(2)}${optBadge(3)}</tr>
          </table>
        </td>
      `;
    };

    const page1HeaderHtml = `
      <table width="100%" border="1" cellspacing="0" cellpadding="5" dir="${dirAttr}" style="border-collapse:collapse; border:1.5pt solid #0f172a; background-color:#f8fafc; margin-bottom:5pt;">
        <tr>
          ${
            showHeaderSeal
              ? `<td width="14%" align="center" valign="middle" style="border:1pt solid #94a3b8; font-family:Arial,sans-serif; font-size:8pt; font-weight:bold; text-align:center;">EXAM<br/>BOARD</td>`
              : ''
          }
          <td width="${showHeaderSeal ? '64%' : '78%'}" align="center" valign="middle" style="border:1pt solid #94a3b8; text-align:center;">
            <div style="font-size:14pt; font-weight:bold; text-transform:uppercase; color:#020617; font-family:${fontFamily};">${escapeHtml(schoolName)}</div>
            <div style="font-size:9.5pt; font-weight:bold; color:#334155; margin-top:2pt; font-family:${fontFamily};">${escapeHtml(grade)} | ${escapeHtml(subject)} | ${escapeHtml(unit)}</div>
          </td>
          <td width="22%" valign="middle" dir="${dirAttr}" align="${alignAttr}" style="border:1pt solid #94a3b8; font-size:8.5pt; font-family:${fontFamily};">
            <div><strong>${labels.time}</strong> ${escapeHtml(timeAllowed)}</div>
            <div style="margin-top:2pt;"><strong>${labels.marks}</strong> ____ / ${escapeHtml(totalMarks)}</div>
          </td>
        </tr>
        <tr>
          <td colspan="${showHeaderSeal ? 2 : 1}" dir="${dirAttr}" align="${alignAttr}" style="border:1pt solid #94a3b8; font-size:9pt; font-weight:bold; font-family:${fontFamily};">${labels.name} __________________________________</td>
          <td dir="${dirAttr}" align="${alignAttr}" style="border:1pt solid #94a3b8; font-size:9pt; font-weight:bold; font-family:${fontFamily};">${labels.roll} ____________</td>
        </tr>
      </table>
    `;

    const slimTopBarHtml = `
      <table width="100%" border="0" cellspacing="0" cellpadding="3" dir="${dirAttr}" style="border-collapse:collapse; border-bottom:0.75pt solid #94a3b8; margin-bottom:5pt; font-size:8.5pt; font-weight:bold; color:#334155;">
        <tr>
          <td align="${alignAttr}">${escapeHtml(schoolName)} | ${escapeHtml(grade)} | ${escapeHtml(subject)}</td>
          <td align="${isRTL ? 'left' : 'right'}">${isRTL ? 'رول نمبر: _________' : 'Roll No: _________'}</td>
        </tr>
      </table>
    `;

    const renderBlocksToDocHtml = (blocks: GeneratorPageBlock[]): string => {
      let html = '';
      let openMcqTable = false;
      const closeMcqTable = () => {
        if (openMcqTable) {
          html += `</table>`;
          openMcqTable = false;
        }
      };

      blocks.forEach((b) => {
        if (b.type === 'mcq-row') {
          if (!openMcqTable) {
            html += `<table width="100%" border="0" cellspacing="0" cellpadding="0" dir="${dirAttr}" style="border-collapse:collapse; margin-bottom:4pt;">`;
            openMcqTable = true;
          }
          html += `<tr>${renderMcqCell(b.left)}${renderMcqCell(b.right)}</tr>`;
          return;
        }

        closeMcqTable();

        if (b.type === 'mcq-header') {
          html += `
            <table width="100%" border="0" cellspacing="0" cellpadding="2" dir="${dirAttr}" style="border-collapse:collapse; border-bottom:1.5pt solid #0f172a; margin-bottom:4pt;">
              <tr>
                <td align="${alignAttr}" style="font-size:10.5pt; font-weight:bold; font-family:${fontFamily}; color:#020617;">${escapeHtml(b.title)}</td>
                <td align="${isRTL ? 'left' : 'right'}" style="font-size:9.5pt; font-weight:bold; font-family:${fontFamily}; color:#0f172a;">${escapeHtml(b.marksText)}</td>
              </tr>
            </table>
          `;
        } else if (b.type === 'section-header') {
          html += `
            <table width="100%" border="0" cellspacing="0" cellpadding="3" dir="${dirAttr}" style="border-collapse:collapse; border-bottom:1.5pt solid #0f172a; margin-top:4pt; margin-bottom:4pt;">
              <tr>
                <td align="${alignAttr}" style="font-size:11pt; font-weight:bold; font-family:${fontFamily};">${escapeHtml(b.title)}</td>
                <td align="${isRTL ? 'left' : 'right'}" style="font-size:9.5pt; font-weight:bold; font-family:${fontFamily};">${escapeHtml(b.marksText)}</td>
              </tr>
            </table>
          `;
        } else if (b.type === 'question') {
          const lines = Array.from({ length: b.lines || 4 })
            .map(() => `<tr><td style="height:${rowHeightPt}pt; border-bottom:0.75pt solid #94a3b8;">&nbsp;</td></tr>`)
            .join('');
          const qHeaderHtml = b.isContinuation
            ? `<div style="font-size:8.5pt; color:#64748b; font-style:italic; font-family:${fontFamily}; margin-bottom:1pt;">${isRTL ? `سوال نمبر ${b.number} (بقیہ سطور)` : `Q.${b.number} (contd.)`}</div>`
            : `<table width="100%" border="0" cellspacing="0" cellpadding="1" dir="${dirAttr}" style="border-collapse:collapse;">
                <tr>
                  <td align="${alignAttr}" style="font-size:${pagination.questionFontPt}pt; font-weight:bold; font-family:${fontFamily};">${b.number}. ${escapeHtml(b.q)}</td>
                  <td width="42pt" align="${isRTL ? 'left' : 'right'}" valign="top" style="font-size:9pt; font-weight:bold; font-family:${fontFamily};">(${b.marks})</td>
                </tr>
              </table>`;
          html += `
            <div style="margin-bottom:5pt;">
              ${qHeaderHtml}
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">${lines}</table>
            </div>
          `;
        }
      });

      closeMcqTable();
      return html;
    };

    const pagesHtml = pagination.pages
      .map((blocks, idx) => {
        const pageNum = idx + 1;
        const pageBreak =
          idx > 0 ? `<br clear="all" style="page-break-before:always; mso-break-type:section-break;" />` : '';
        const topHtml = idx === 0 ? page1HeaderHtml : slimTopBarHtml;
        const footerLeft = idx === 0 ? `${escapeHtml(schoolName)} — ${escapeHtml(grade)} (${escapeHtml(subject)})` : escapeHtml(unit);

        return `
          ${pageBreak}
          <div dir="${dirAttr}">
            ${topHtml}
            ${renderBlocksToDocHtml(blocks)}
            <table width="100%" border="0" cellspacing="0" cellpadding="2" dir="${dirAttr}" style="border-collapse:collapse; border-top:0.75pt solid #cbd5e1; margin-top:4pt; font-size:8pt; color:#64748b;">
              <tr>
                <td align="${alignAttr}">${footerLeft}</td>
                <td align="${isRTL ? 'left' : 'right'}" style="font-weight:bold; color:#334155;">Page ${pageNum} of ${totalPages}</td>
              </tr>
            </table>
          </div>
        `;
      })
      .join('');

    const fullDoc = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(schoolName)} — ${escapeHtml(unit)}</title>
        <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
        <style>
          @page WordSection1 { size: 210mm 297mm; margin: 8mm 10mm; }
          div.WordSection1 { page: WordSection1; }
          body { font-family: ${fontFamily}; color: #0f172a; margin: 0; }
        </style>
      </head>
      <body dir="${dirAttr}"><div class="WordSection1">${pagesHtml}</div></body>
      </html>
    `;

    const blob = new Blob(['\ufeff', fullDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${schoolName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${unit.replace(/[^a-zA-Z0-9_-]/g, '_')}_${totalPages}Page_A4.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${totalPages}-page A4 Word (.doc) exam paper.`, 'success');
  };

  const handleSaveAndSendKey = async () => {
    const keyText = buildAnswerKeyTextFromGenerated(paperData);
    onSendKeyToGrader(keyText, unit, subject, grade);
    await onSaveExamToPortal({
      title: unit,
      schoolName,
      subject,
      grade,
      totalMarks,
      answerKeyText: keyText,
      source: 'generator',
    });
  };

  const dirClass = effectiveLang.isRTL ? 'font-paper-nastaliq' : 'font-paper-ltr';
  const dirAttr = effectiveLang.isRTL ? 'rtl' : 'ltr';
  const omrLetters = ['A', 'B', 'C', 'D'];
  const labels = effectiveLang.isRTL
    ? { name: 'نام طالب علم:', roll: 'رول نمبر:', time: 'وقت:', marks: 'کل نمبر:' }
    : { name: 'Name:', roll: 'Roll No:', time: 'Time:', marks: 'Marks:' };

  return (
    <div className="print-layout grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Configuration Column */}
      <aside className="no-print xl:col-span-4 space-y-4">
        {/* Textbook Screenshot Upload */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">1. Textbook Screenshots</h2>
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
              <span>{images.length} pages</span>
              {images.length > 0 && (
                <button
                  type="button"
                  onClick={() => setImages([])}
                  className="text-rose-600 hover:text-rose-700 font-sans font-medium cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-6 px-4 border border-dashed border-slate-300 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/40 rounded-lg flex flex-col items-center justify-center gap-1.5 text-center transition cursor-pointer"
          >
            <ImagePlus className="w-6 h-6 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-800">Select Textbook Page Screenshots</span>
            <span className="text-[11px] text-slate-500">Auto-compressed for English, Urdu, Pashto, or Arabic</span>
          </button>

          {images.length > 0 && (
            <div className="grid grid-cols-3 gap-2 max-h-52 overflow-y-auto pt-1">
              {images.map((im, idx) => (
                <div key={im.id} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-[3/4]">
                  <img src={im.dataUrl} alt={im.name} className="w-full h-full object-cover" />
                  <span className="absolute top-1 left-1 text-[10px] font-mono-tabular font-semibold bg-slate-900/80 text-white px-1.5 py-0.5 rounded">
                    P{idx + 1}
                  </span>
                  <div className="absolute inset-0 bg-slate-900/65 opacity-0 group-hover:opacity-100 transition flex flex-col justify-between p-1.5">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setImages((prev) => prev.filter((x) => x.id !== im.id))}
                        className="p-1 rounded bg-rose-600 text-white cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        className="p-1 rounded bg-slate-700 text-white disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        className="p-1 rounded bg-slate-700 text-white disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* School & Header Metadata */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">2. Header & Medium</h2>
            <select
              value={languageOverride}
              onChange={(e) => setLanguageOverride(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-slate-700"
            >
              <option value="auto">Auto-Detect Medium</option>
              <option value="English">English (LTR)</option>
              <option value="Urdu">Urdu (RTL)</option>
              <option value="Pashto">Pashto (RTL)</option>
              <option value="Arabic">Arabic (RTL)</option>
            </select>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-slate-500 mb-1 font-medium">School / Institution</label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-500 mb-1 font-medium">Grade / Class</label>
                <input
                  type="text"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-medium">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-500 mb-1 font-medium">Unit / Chapter Title</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-500 mb-1 font-medium">Time Allowed</label>
                <input
                  type="text"
                  value={timeAllowed}
                  onChange={(e) => setTimeAllowed(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1 font-medium">Total Marks</label>
                <input
                  type="text"
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Pattern & Auto-Pagination Controls */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">3. Question Pattern & Auto-Pagination</h2>

          <div>
            <label className="block text-xs text-slate-500 mb-1 font-medium">Question Source Mode</label>
            <select
              value={sourceMode}
              onChange={(e) => setSourceMode(e.target.value as QuestionSourceMode)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white"
            >
              <option value="slo">SLO-Based Conceptual Questions</option>
              <option value="exercise">Textbook Exercise Questions</option>
              <option value="mixed">Mixed (SLO-Based + Textbook Exercises)</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="border border-slate-200 rounded-lg p-2 bg-slate-50">
              <label className="block text-[11px] text-slate-500 mb-1">MCQs (Sec A)</label>
              <input
                type="number"
                min={5}
                max={30}
                value={mcqCount}
                onChange={(e) => handleQuestionCountsChange(Math.min(30, Math.max(5, Number(e.target.value) || 20)), shortCount, longCount)}
                className="w-full border border-slate-300 rounded px-2 py-1 text-sm font-mono-tabular font-bold text-center bg-white"
              />
            </div>
            <div className="border border-slate-200 rounded-lg p-2 bg-slate-50">
              <label className="block text-[11px] text-slate-500 mb-1">Short Qs</label>
              <input
                type="number"
                min={1}
                max={12}
                value={shortCount}
                onChange={(e) => handleQuestionCountsChange(mcqCount, Math.min(12, Math.max(1, Number(e.target.value) || 6)), longCount)}
                className="w-full border border-slate-300 rounded px-2 py-1 text-sm font-mono-tabular font-bold text-center bg-white"
              />
            </div>
            <div className="border border-slate-200 rounded-lg p-2 bg-slate-50">
              <label className="block text-[11px] text-slate-500 mb-1">Long Qs</label>
              <input
                type="number"
                min={1}
                max={6}
                value={longCount}
                onChange={(e) => handleQuestionCountsChange(mcqCount, shortCount, Math.min(6, Math.max(1, Number(e.target.value) || 3)))}
                className="w-full border border-slate-300 rounded px-2 py-1 text-sm font-mono-tabular font-bold text-center bg-white"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Ruled Lines (Short Qs)</span>
                <span className="font-mono-tabular font-semibold">
                  {pagination.effectiveShortLines} lines{pagination.effectiveShortLines !== shortLines ? ` (fit from ${shortLines})` : ''}
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={8}
                value={shortLines}
                onChange={(e) => setShortLines(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Ruled Lines (Long Qs)</span>
                <span className="font-mono-tabular font-semibold">
                  {pagination.effectiveLongLines} lines{pagination.effectiveLongLines !== longLines ? ` (fit from ${longLines})` : ''}
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={16}
                value={longLines}
                onChange={(e) => setLongLines(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={showAnswerKey}
                onChange={(e) => setShowAnswerKey(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <span>Highlight OMR Key</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={showHeaderSeal}
                onChange={(e) => setShowHeaderSeal(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <span>Institution Seal</span>
            </label>
          </div>
        </section>

        {/* Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateFromScreenshots}
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isGenerating ? 'Generating 4-Page A4 Paper...' : 'Generate from Screenshots'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF (Max 4 Pg)</span>
            </button>
            <button
              type="button"
              onClick={handleExportDoc}
              className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export .DOC (Max 4 Pg)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSaveAndSendKey}
            className="w-full py-2 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Save Paper & Send Answer Key to Auto-Grader</span>
          </button>
        </div>
      </aside>

      {/* Right Live A4 Preview Stage */}
      <section className="print-stage xl:col-span-8 flex flex-col items-center">
        <div className="no-print w-full max-w-[210mm] mb-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold text-slate-900 font-mono-tabular">
              {pagination.totalPages} {pagination.totalPages === 1 ? 'Page' : 'Pages'} A4 (Max 4)
            </span>
            <span aria-hidden="true">·</span>
            <span>{effectiveLang.label} ({effectiveLang.isRTL ? 'RTL' : 'LTR'})</span>
            {pagination.autoCompacted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">Auto-fitted within 4-page ceiling</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLanguageOverride('auto');
                setSubject('General Science');
                setUnit('Unit 2: Human Nervous System');
                setPaperData(JSON.parse(JSON.stringify(SAMPLE_GENERATOR_ENGLISH)));
              }}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
            >
              Sample English
            </button>
            <button
              type="button"
              onClick={() => {
                setLanguageOverride('auto');
                setSubject('جنرل سائنس');
                setUnit('باب دوم: انسانی اعصابی نظام');
                setPaperData(JSON.parse(JSON.stringify(SAMPLE_GENERATOR_URDU)));
              }}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
            >
              نمونہ اردو
            </button>
          </div>
        </div>

        <div className="print-pages-list w-full overflow-x-auto pb-6 flex flex-col items-center gap-5">
          {/* PAGES 1..N (Strict Max 4): Unified continuous flow covering Page 1 + numbering 1..totalPages */}
          {pagination.pages.map((blocks, pageOffset) => {
            const pageNum = pageOffset + 1;
            const isFirstPage = pageOffset === 0;

            const renderMcqCell = (entry: { index: number; number: number; item: typeof paperData.mcqs[number] } | null) => {
              if (!entry) return <div />;
              const { index, number, item } = entry;
              return (
                <div className="break-inside-avoid">
                  <div className="font-semibold text-slate-900">
                    <span className="font-bold font-mono-tabular">{number}. </span>
                    <span
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) => {
                        const val = e.currentTarget.textContent || item.q;
                        setPaperData((prev) => {
                          const next = [...prev.mcqs];
                          next[index] = { ...next[index], q: val };
                          return { ...prev, mcqs: next };
                        });
                      }}
                    >
                      {item.q}
                    </span>
                  </div>
                  <div className={`grid grid-cols-2 gap-x-2 gap-y-0.5 mt-0.5 ${effectiveLang.isRTL ? 'pr-2.5' : 'pl-2.5'} text-slate-800`}>
                    {(item.options || []).slice(0, 4).map((opt, oIdx) => {
                      const isCorrect = showAnswerKey && Number(item.answerIndex) === oIdx;
                      return (
                        <div key={oIdx} className="flex items-start gap-1">
                          <span className={`omr-bubble mt-0.5 ${isCorrect ? 'omr-correct' : ''}`}>{omrLetters[oIdx]}</span>
                          <span className="flex-1 break-words">{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            };

            return (
              <article
                key={pageNum}
                ref={(el) => {
                  sheetRefs.current[pageOffset] = el;
                }}
                dir={dirAttr}
                className={`a4-sheet p-[9mm_11mm] ${dirClass}`}
              >
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  {isFirstPage ? (
                    <header className="border-2 border-slate-900 rounded-lg p-2 mb-2 bg-slate-50/70 shrink-0">
                      <div className="flex items-center justify-between border-b border-slate-300 pb-1.5 mb-1.5 gap-2">
                        {showHeaderSeal && (
                          <div className="w-10 h-10 rounded-full border-2 border-slate-800 flex flex-col items-center justify-center text-[6.5px] font-extrabold leading-tight text-center uppercase bg-white shrink-0 font-sans">
                            <span>EXAM</span>
                            <span>BOARD</span>
                          </div>
                        )}
                        <div className="text-center flex-1 px-2">
                          <h1
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setSchoolName(e.currentTarget.textContent || schoolName)}
                            className="text-[14pt] font-extrabold tracking-wide text-slate-950 uppercase leading-tight"
                          >
                            {schoolName}
                          </h1>
                          <p className="text-[9.5pt] font-bold text-slate-700 mt-0.5">
                            {grade} &nbsp;|&nbsp; {subject} &nbsp;|&nbsp; {unit}
                          </p>
                        </div>
                        <div className="text-[8.5pt] font-semibold text-slate-800 border border-slate-400 rounded px-2 py-0.5 bg-white shrink-0 font-mono-tabular">
                          <div>
                            <strong>{labels.time}</strong> {timeAllowed}
                          </div>
                          <div>
                            <strong>{labels.marks}</strong> ____ / {totalMarks}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-12 gap-3 text-[9pt] font-semibold text-slate-900">
                        <div className="col-span-7 flex items-end gap-1.5">
                          <span className="whitespace-nowrap">{labels.name}</span>
                          <span className="flex-1 border-b border-slate-700 h-3.5" />
                        </div>
                        <div className="col-span-5 flex items-end gap-1.5">
                          <span className="whitespace-nowrap">{labels.roll}</span>
                          <span className="flex-1 border-b border-slate-700 h-3.5" />
                        </div>
                      </div>
                    </header>
                  ) : (
                    <div className="flex items-center justify-between border-b border-slate-400 pb-1.5 mb-2 text-[9pt] font-bold text-slate-700 shrink-0">
                      <span>
                        {schoolName} &nbsp;|&nbsp; {grade} &nbsp;|&nbsp; {subject}
                      </span>
                      <span>{effectiveLang.isRTL ? 'رول نمبر: _________' : 'Roll No: _________'}</span>
                    </div>
                  )}

                  <div className="gen-sheet-body flex-1 min-h-0 overflow-hidden">
                    {blocks.map((b, bIdx) => {
                      if (b.type === 'mcq-header') {
                        return (
                          <div
                            key={`mcq_hdr_${bIdx}`}
                            className="flex items-center justify-between border-b-2 border-slate-900 pb-0.5 mb-1.5"
                          >
                            <h2 className="text-[10.5pt] font-extrabold text-slate-950">{b.title}</h2>
                            <span className="text-[9.5pt] font-bold text-slate-900 font-mono-tabular">{b.marksText}</span>
                          </div>
                        );
                      }

                      if (b.type === 'mcq-row') {
                        return (
                          <div
                            key={`mcq_row_${bIdx}`}
                            style={{
                              fontSize: `${pagination.mcqFontPt}pt`,
                              lineHeight: effectiveLang.isRTL ? 1.44 : 1.22,
                            }}
                            className="gen-mcq-row grid grid-cols-2 gap-x-4 mb-1 break-inside-avoid"
                          >
                            {renderMcqCell(b.left)}
                            {renderMcqCell(b.right)}
                          </div>
                        );
                      }

                      if (b.type === 'section-header') {
                        return (
                          <div
                            key={`hdr_${bIdx}`}
                            className="flex items-center justify-between border-b-2 border-slate-900 pb-1 mt-2 mb-2"
                          >
                            <h2 className="text-[11pt] font-extrabold text-slate-950">{b.title}</h2>
                            <span className="text-[9.5pt] font-bold text-slate-900 font-mono-tabular">{b.marksText}</span>
                          </div>
                        );
                      }

                      return (
                        <div key={`q_${bIdx}`} className="gen-subj-item mb-2 break-inside-avoid">
                          {b.isContinuation ? (
                            <div className="text-[8.5pt] italic text-slate-500 font-medium mb-0.5">
                              {effectiveLang.isRTL ? `سوال نمبر ${b.number} (بقیہ سطور)` : `Q.${b.number} (contd.)`}
                            </div>
                          ) : (
                            <div
                              style={{ fontSize: `${pagination.questionFontPt}pt` }}
                              className="flex items-start justify-between gap-2 font-semibold text-slate-900 mb-0.5 leading-snug"
                            >
                              <div>
                                <span className="font-extrabold font-mono-tabular">{b.number}. </span>
                                <span contentEditable suppressContentEditableWarning>
                                  {b.q}
                                </span>
                              </div>
                              <span className="text-[9.5pt] font-bold text-slate-700 whitespace-nowrap font-mono-tabular">
                                ({b.marks})
                              </span>
                            </div>
                          )}
                          <div className="w-full pt-0.5">
                            {Array.from({ length: b.lines || 4 }).map((_, lIdx) => (
                              <span
                                key={lIdx}
                                className="ruled-line"
                                style={{ height: `${pagination.lineHeightMm}mm` }}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <footer className="pt-1.5 mt-1 border-t border-slate-300 flex items-center justify-between text-[8.5pt] text-slate-500 font-medium shrink-0">
                  <span>
                    {isFirstPage ? `${schoolName} — ${grade} (${subject})` : unit}
                  </span>
                  <span className="font-bold text-slate-700 font-mono-tabular">
                    Page {pageNum} of {pagination.totalPages}
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
