import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  ClipboardCopy,
  FileDown,
  FileText,
  KeyRound,
  PenLine,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ComposerPaperData,
  RtlFontStyle,
  SavedExamRecord,
} from '../types/exam';
import {
  CompressedImageAsset,
  compressImageFile,
  escapeHtml,
  parseRawTextOffline,
} from '../utils/documentHelpers';
import { paginateComposerExam, toRoman } from '../utils/paginationEngine';
import { RAW_TEXT_SAMPLES, SAMPLE_COMPOSER_DEFAULT } from '../utils/samplePapers';

interface ExamComposerModuleProps {
  onSendKeyToGrader: (keyText: string, examTitle: string, subject: string, grade: string) => void;
  onSaveExamToPortal: (exam: Omit<SavedExamRecord, 'id' | 'createdAt'>) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ExamComposerModule: React.FC<ExamComposerModuleProps> = ({
  onSendKeyToGrader,
  onSaveExamToPortal,
  onNotify,
}) => {
  const [inputTab, setInputTab] = useState<'image' | 'text' | 'builder'>('text');
  const [paper, setPaper] = useState<ComposerPaperData>(() =>
    JSON.parse(JSON.stringify(SAMPLE_COMPOSER_DEFAULT))
  );
  const [images, setImages] = useState<CompressedImageAsset[]>([]);
  const [imageHint, setImageHint] = useState('');
  const [rawText, setRawText] = useState('');
  const [directionOverride, setDirectionOverride] = useState<'auto' | 'rtl' | 'ltr'>('auto');
  const [rtlFont, setRtlFont] = useState<RtlFontStyle>('naskh');
  const [fontSize, setFontSize] = useState<number>(16);
  const [showHeader, setShowHeader] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveDir = useMemo(() => {
    if (directionOverride === 'rtl' || directionOverride === 'ltr') return directionOverride;
    return paper.direction || 'ltr';
  }, [directionOverride, paper.direction]);

  const isRTL = effectiveDir === 'rtl';

  const pagination = useMemo(
    () => paginateComposerExam(paper, fontSize, showHeader, isRTL),
    [paper, fontSize, showHeader, isRTL]
  );

  const handleImageFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    try {
      const next: CompressedImageAsset[] = [];
      for (const f of files) {
        next.push(await compressImageFile(f, 1600, 0.82));
      }
      setImages((prev) => [...prev, ...next]);
      onNotify(`Added ${next.length} optimized paper image(s).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load images.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const applyComposeResult = (parsed: ComposerPaperData) => {
    setPaper({
      language: parsed.language || 'English',
      direction: parsed.direction === 'rtl' ? 'rtl' : 'ltr',
      meta: {
        school: parsed.meta?.school || paper.meta.school,
        title: parsed.meta?.title || paper.meta.title,
        subject: parsed.meta?.subject || paper.meta.subject,
        grade: parsed.meta?.grade || paper.meta.grade,
        time: parsed.meta?.time || paper.meta.time,
        marks: parsed.meta?.marks || paper.meta.marks,
      },
      sectionA: Array.isArray(parsed.sectionA) ? parsed.sectionA : [],
      sectionB: Array.isArray(parsed.sectionB) ? parsed.sectionB : [],
      sectionC: Array.isArray(parsed.sectionC) ? parsed.sectionC : [],
    });
    const langLower = (parsed.language || '').toLowerCase();
    if (langLower.includes('urdu')) setRtlFont('nastaliq');
    else if (langLower.includes('pashto') || langLower.includes('arabic')) setRtlFont('naskh');
  };

  const handleProcessImagesAI = async () => {
    if (!images.length) {
      onNotify('Upload at least one question paper image first.', 'error');
      return;
    }
    setIsProcessing(true);
    try {
      const res = await fetch('/api/ai/compose-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'image',
          images: images.map((im) => ({ mimeType: im.mimeType, base64: im.base64 })),
          hint: imageHint,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Image transcription failed.');
      applyComposeResult(data);
      onNotify('Paper transcribed and paginated cleanly within 4 A4 pages.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image transcription failed.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProcessTextAI = async () => {
    if (!rawText.trim()) {
      onNotify('Paste or type raw questions first.', 'error');
      return;
    }
    setIsProcessing(true);
    try {
      const res = await fetch('/api/ai/compose-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'text',
          rawText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI formatting failed.');
      applyComposeResult(data);
      onNotify('Raw questions formatted and auto-paginated!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI formatting failed.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProcessTextOffline = () => {
    if (!rawText.trim()) {
      onNotify('Paste or type raw questions first.', 'error');
      return;
    }
    const parsed = parseRawTextOffline(rawText, paper.meta);
    applyComposeResult(parsed);
    onNotify('Formatted offline and paginated within 4 pages.', 'success');
  };

  // Manual Builder CRUD helpers
  const updateBlock = (
    secKey: 'sectionA' | 'sectionB' | 'sectionC',
    qIdx: number,
    updater: (block: ComposerPaperData['sectionA'][number]) => ComposerPaperData['sectionA'][number]
  ) => {
    setPaper((prev) => {
      const list = [...prev[secKey]];
      list[qIdx] = updater(list[qIdx]);
      return { ...prev, [secKey]: list };
    });
  };

  const moveBlock = (secKey: 'sectionA' | 'sectionB' | 'sectionC', qIdx: number, delta: number) => {
    setPaper((prev) => {
      const list = [...prev[secKey]];
      const target = qIdx + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[qIdx], list[target]] = [list[target], list[qIdx]];
      return { ...prev, [secKey]: list };
    });
  };

  const addBlock = (secKey: 'sectionA' | 'sectionB' | 'sectionC') => {
    const prompt =
      secKey === 'sectionA'
        ? 'Choose the correct option.'
        : secKey === 'sectionB'
          ? 'Answer the following short questions.'
          : 'Write a detailed note on the following.';
    setPaper((prev) => ({
      ...prev,
      [secKey]: [
        ...prev[secKey],
        {
          prompt,
          marks: '',
          items: secKey === 'sectionA' ? [{ text: '', options: ['', '', '', ''], answerIndex: 0 }] : [],
        },
      ],
    }));
  };

  const handleCopyPlainText = async () => {
    const lines: string[] = [];
    if (showHeader) {
      if (paper.meta.school) lines.push(paper.meta.school);
      if (paper.meta.title) lines.push(paper.meta.title);
      const mParts = [
        paper.meta.subject && `Subject: ${paper.meta.subject}`,
        paper.meta.grade && `Class: ${paper.meta.grade}`,
        paper.meta.time && `Time: ${paper.meta.time}`,
        paper.meta.marks && `Total Marks: ${paper.meta.marks}`,
      ].filter(Boolean);
      if (mParts.length) lines.push(mParts.join(' | '));
      lines.push('');
    }
    let qCounter = 1;
    const appendSec = (heading: string, blocks: ComposerPaperData['sectionA']) => {
      if (!blocks.length) return;
      lines.push(heading);
      blocks.forEach((b) => {
        lines.push(`Q.${qCounter++}. ${b.prompt}${b.marks ? ` (${b.marks})` : ''}`);
        b.items.forEach((it, idx) => {
          lines.push(`  ${toRoman(idx + 1)}. ${it.text}`);
          if (it.options.length) {
            const labels = ['A', 'B', 'C', 'D'];
            lines.push(`     ${it.options.slice(0, 4).map((o, i) => `${labels[i]}) ${o}`).join('   ')}`);
          }
        });
        lines.push('');
      });
    };
    appendSec('Section A: Multiple Choice Questions (MCQs)', paper.sectionA);
    appendSec('Section B: Short Questions', paper.sectionB);
    appendSec('Section C: Long Questions', paper.sectionC);

    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      onNotify('Formatted plain text copied to clipboard.', 'success');
    } catch {
      onNotify('Could not access clipboard.', 'error');
    }
  };

  const handleExportWordDoc = () => {
    const fontFamily = isRTL
      ? rtlFont === 'nastaliq'
        ? "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', Arial, sans-serif"
        : "'Noto Naskh Arabic', Arial, sans-serif"
      : "'Source Serif 4', 'Times New Roman', serif";

    const fontPt = Math.round(pagination.effectiveFontPx * 0.75 * 10) / 10;
    const align = isRTL ? 'right' : 'left';
    const labels = ['A', 'B', 'C', 'D'];

    const headerHtml = showHeader
      ? `
        <div style="border-bottom:2pt solid #0f172a; padding-bottom:8pt; margin-bottom:10pt; text-align:center;">
          ${paper.meta.school ? `<div style="font-size:15pt; font-weight:bold; color:#020617;">${escapeHtml(paper.meta.school)}</div>` : ''}
          ${paper.meta.title ? `<div style="font-size:12.5pt; font-weight:bold; color:#1e293b; margin-top:2pt;">${escapeHtml(paper.meta.title)}</div>` : ''}
          <div style="font-size:9.5pt; color:#334155; margin-top:4pt;">
            ${[
              paper.meta.subject && `${isRTL ? 'مضمون:' : 'Subject:'} ${escapeHtml(paper.meta.subject)}`,
              paper.meta.grade && `${isRTL ? 'جماعت:' : 'Class:'} ${escapeHtml(paper.meta.grade)}`,
              paper.meta.time && `${isRTL ? 'وقت:' : 'Time:'} ${escapeHtml(paper.meta.time)}`,
              paper.meta.marks && `${isRTL ? 'کل نمبر:' : 'Total Marks:'} ${escapeHtml(paper.meta.marks)}`,
            ]
              .filter(Boolean)
              .join('  |  ')}
          </div>
        </div>
      `
      : '';

    const pagesHtml = pagination.pages
      .map((nodes, pageIdx) => {
        const pageBreak =
          pageIdx > 0 ? `<br clear="all" style="page-break-before:always; mso-break-type:section-break;" />` : '';

        const renderSubItemInner = (n: typeof nodes[number]) => {
          const optsHtml =
            n.options && n.options.length > 0
              ? `<div style="margin-top:2pt; ${isRTL ? 'padding-right:12pt;' : 'padding-left:12pt;'} font-size:${fontPt - 0.5}pt;">
                  ${n.options
                    .slice(0, 4)
                    .map((opt, oIdx) => `<span style="margin-${isRTL ? 'left' : 'right'}:10pt;"><strong dir="ltr">${labels[oIdx]})</strong> ${escapeHtml(opt)}</span>`)
                    .join(' ')}
                 </div>`
              : '';
          return `
            <div><strong dir="ltr">${escapeHtml(n.subLabel)}.</strong> ${escapeHtml(n.subText)}</div>
            ${optsHtml}
          `;
        };

        let bodyHtml = '';
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (n.kind === 'section-header') {
            bodyHtml += `<h2 dir="ltr" style="font-size:${fontPt + 1}pt; border-bottom:1pt solid #64748b; padding-bottom:2pt; margin:8pt 0 5pt 0; text-transform:uppercase; color:#020617;">${escapeHtml(n.sectionTitle)}</h2>`;
            continue;
          }
          if (n.kind === 'question-block') {
            bodyHtml += `
              <table width="100%" border="0" cellspacing="0" cellpadding="1" dir="${effectiveDir}" style="border-collapse:collapse; margin-top:5pt;">
                <tr>
                  <td align="${align}" style="font-size:${fontPt}pt; font-weight:bold; font-family:${fontFamily};">
                    <span dir="ltr">${escapeHtml(n.qNumberLabel)}.</span> ${escapeHtml(n.prompt)}
                  </td>
                  <td width="45pt" align="${isRTL ? 'left' : 'right'}" style="font-size:${fontPt - 1}pt; font-weight:bold;">
                    ${n.marks ? `(${escapeHtml(n.marks)})` : ''}
                  </td>
                </tr>
              </table>
            `;
            continue;
          }

          if (pagination.twoColumnMcqs && n.sectionKey === 'A') {
            const pairItems: Array<typeof n> = [n];
            while (i + 1 < nodes.length && nodes[i + 1].kind === 'sub-item' && nodes[i + 1].sectionKey === 'A') {
              i++;
              pairItems.push(nodes[i]);
            }
            let rowsHtml = '';
            for (let p = 0; p < pairItems.length; p += 2) {
              const left = pairItems[p];
              const right = pairItems[p + 1];
              rowsHtml += `<tr>
                <td width="50%" valign="top" dir="${effectiveDir}" align="${align}" style="padding:2pt 4pt; font-size:${fontPt}pt; font-family:${fontFamily};">${renderSubItemInner(left)}</td>
                <td width="50%" valign="top" dir="${effectiveDir}" align="${align}" style="padding:2pt 4pt; font-size:${fontPt}pt; font-family:${fontFamily};">${right ? renderSubItemInner(right) : ''}</td>
              </tr>`;
            }
            bodyHtml += `<table width="100%" border="0" cellspacing="0" cellpadding="0" dir="${effectiveDir}" style="border-collapse:collapse; margin:2pt 0;">${rowsHtml}</table>`;
            continue;
          }

          bodyHtml += `
            <div dir="${effectiveDir}" style="${isRTL ? 'padding-right:14pt;' : 'padding-left:14pt;'} margin:3pt 0; font-size:${fontPt}pt; font-family:${fontFamily};">
              ${renderSubItemInner(n)}
            </div>
          `;
        }

        return `
          ${pageBreak}
          <div dir="${effectiveDir}">
            ${pageIdx === 0 ? headerHtml : ''}
            ${bodyHtml}
            <div style="border-top:0.75pt solid #cbd5e1; margin-top:6pt; padding-top:3pt; font-size:8pt; color:#64748b; text-align:${isRTL ? 'left' : 'right'};">
              Page ${pageIdx + 1} of ${pagination.pages.length}
            </div>
          </div>
        `;
      })
      .join('');

    const docContent = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(paper.meta.title || 'Exam Paper')}</title>
        <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
        <style>
          @page WordSection1 { size: 210mm 297mm; margin: 8mm 10mm; }
          div.WordSection1 { page: WordSection1; }
          body { font-family: ${fontFamily}; line-height: ${pagination.lineHeight}; color: #0f172a; margin: 0; }
        </style>
      </head>
      <body dir="${effectiveDir}"><div class="WordSection1">${pagesHtml}</div></body>
      </html>
    `;

    const blob = new Blob(['\ufeff', docContent], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(paper.meta.subject || 'Exam_Paper').replace(/[^a-zA-Z0-9\u0600-\u06FF_-]/g, '_')}_${pagination.pages.length}Page.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${pagination.pages.length}-page Word (.doc) file.`, 'success');
  };

  const handleSendKey = async () => {
    const letters = ['a', 'b', 'c', 'd'];
    const lines: string[] = [`ANSWER KEY — ${paper.meta.title || paper.meta.subject}`];
    let idx = 1;
    paper.sectionA.forEach((b) => {
      b.items.forEach((it) => {
        const ansIdx = typeof it.answerIndex === 'number' ? it.answerIndex : 0;
        const ansText = it.options?.[ansIdx] || '';
        lines.push(`Q${idx++}: (${letters[ansIdx]}) ${ansText}`);
      });
    });
    paper.sectionB.forEach((b, bIdx) => {
      lines.push(`\nShort Q.${bIdx + 1}: ${b.prompt} (${b.marks || 'auto'} marks)`);
      b.items.forEach((it, sIdx) => lines.push(`  ${toRoman(sIdx + 1)}. ${it.text}`));
    });
    const keyText = lines.join('\n');
    onSendKeyToGrader(keyText, paper.meta.title || paper.meta.subject, paper.meta.subject, paper.meta.grade);
    await onSaveExamToPortal({
      title: paper.meta.title || paper.meta.subject || 'Composed Exam',
      schoolName: paper.meta.school,
      subject: paper.meta.subject,
      grade: paper.meta.grade,
      totalMarks: paper.meta.marks,
      answerKeyText: keyText,
      source: 'composer',
    });
  };

  const sheetFontClass = isRTL
    ? rtlFont === 'nastaliq'
      ? 'font-paper-nastaliq'
      : 'font-paper-naskh'
    : 'font-paper-ltr';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Editor Workspace */}
      <aside className="no-print xl:col-span-5 space-y-4">
        {/* Segmented Mode Switcher */}
        <div className="bg-white border border-slate-200 rounded-xl p-1 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setInputTab('image')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              inputTab === 'image' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Photo OCR</span>
          </button>
          <button
            type="button"
            onClick={() => setInputTab('text')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              inputTab === 'text' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Raw Text</span>
          </button>
          <button
            type="button"
            onClick={() => setInputTab('builder')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              inputTab === 'builder' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Manual Edit</span>
          </button>
        </div>

        {/* Mode 1: Photo OCR */}
        {inputTab === 'image' && (
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Upload Question Paper Photos</h2>
              <span className="text-xs text-slate-500 font-mono-tabular">{images.length} selected</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleImageFiles}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-6 px-4 border border-dashed border-slate-300 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/40 rounded-lg flex flex-col items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-6 h-6 text-indigo-600" />
              <span className="text-xs font-semibold text-slate-800">Capture or Select Paper Images</span>
              <span className="text-[11px] text-slate-500">Handwritten or printed in English, Urdu, Pashto, or Arabic</span>
            </button>

            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {images.map((im, idx) => (
                  <div key={im.id} className="relative rounded-lg overflow-hidden border border-slate-200 aspect-[3/4]">
                    <img src={im.dataUrl} alt={im.name} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((x) => x.id !== im.id))}
                      className="absolute top-1 right-1 p-1 rounded bg-rose-600 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <span className="absolute bottom-1 left-1 text-[10px] font-mono-tabular bg-slate-900/80 text-white px-1.5 py-0.5 rounded">
                      P{idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <input
              type="text"
              value={imageHint}
              onChange={(e) => setImageHint(e.target.value)}
              placeholder="Optional language/class hint (e.g. Pashto Class 8)"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            <button
              type="button"
              disabled={isProcessing}
              onClick={handleProcessImagesAI}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isProcessing ? 'Transcribing & Formatting...' : 'Transcribe & Auto-Paginate'}</span>
            </button>
          </section>
        )}

        {/* Mode 2: Raw Text */}
        {inputTab === 'text' && (
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Paste Raw Questions</h2>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setRawText(RAW_TEXT_SAMPLES.pashto)}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Pashto
                </button>
                <button
                  type="button"
                  onClick={() => setRawText(RAW_TEXT_SAMPLES.urdu)}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Urdu
                </button>
                <button
                  type="button"
                  onClick={() => setRawText(RAW_TEXT_SAMPLES.english)}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  English
                </button>
              </div>
            </div>

            <textarea
              rows={9}
              dir="auto"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste unformatted questions in English, Urdu, Pashto, or Arabic..."
              className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleProcessTextAI}
                className="flex-1 py-2.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isProcessing ? 'Formatting...' : 'Format with AI'}</span>
              </button>
              <button
                type="button"
                onClick={handleProcessTextOffline}
                className="py-2.5 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold cursor-pointer"
              >
                Format Offline
              </button>
              <button
                type="button"
                onClick={() => setRawText('')}
                className="py-2.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
              >
                Clear
              </button>
            </div>
          </section>
        )}

        {/* Mode 3: Manual Structured Builder */}
        {inputTab === 'builder' && (
          <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 max-h-[580px] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Structured Question Builder</h2>
              <button
                type="button"
                onClick={() => setPaper((prev) => ({ ...prev, sectionA: [], sectionB: [], sectionC: [] }))}
                className="text-xs text-rose-600 hover:underline font-medium cursor-pointer"
              >
                Clear All
              </button>
            </div>

            {(['sectionA', 'sectionB', 'sectionC'] as const).map((secKey) => {
              const title =
                secKey === 'sectionA'
                  ? 'Section A: MCQs'
                  : secKey === 'sectionB'
                    ? 'Section B: Short Questions'
                    : 'Section C: Long Questions';
              const list = paper[secKey];

              return (
                <div key={secKey} className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{title}</span>
                    <button
                      type="button"
                      onClick={() => addBlock(secKey)}
                      className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  </div>

                  {list.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No blocks in this section.</p>
                  ) : (
                    list.map((block, qIdx) => (
                      <div key={qIdx} className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                        <div className="flex items-center gap-1.5">
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={qIdx === 0}
                              onClick={() => moveBlock(secKey, qIdx, -1)}
                              className="text-slate-400 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={qIdx === list.length - 1}
                              onClick={() => moveBlock(secKey, qIdx, 1)}
                              className="text-slate-400 hover:text-indigo-600 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                          <input
                            type="text"
                            dir="auto"
                            value={block.prompt}
                            onChange={(e) => updateBlock(secKey, qIdx, (b) => ({ ...b, prompt: e.target.value }))}
                            placeholder="Question prompt..."
                            className="flex-1 px-2 py-1.5 text-xs font-medium border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={block.marks}
                            onChange={(e) => updateBlock(secKey, qIdx, (b) => ({ ...b, marks: e.target.value }))}
                            placeholder="Marks"
                            className="w-12 px-1.5 py-1.5 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setPaper((prev) => ({
                                ...prev,
                                [secKey]: prev[secKey].filter((_, i) => i !== qIdx),
                              }))
                            }
                            className="p-1.5 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1.5 pl-3 border-l border-slate-200">
                          {block.items.map((item, sIdx) => (
                            <div key={sIdx} className="space-y-1 bg-slate-50 p-2 rounded border border-slate-200">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-mono-tabular font-bold text-slate-500 w-6">
                                  {toRoman(sIdx + 1)}.
                                </span>
                                <input
                                  type="text"
                                  dir="auto"
                                  value={item.text}
                                  onChange={(e) =>
                                    updateBlock(secKey, qIdx, (b) => {
                                      const items = [...b.items];
                                      items[sIdx] = { ...items[sIdx], text: e.target.value };
                                      return { ...b, items };
                                    })
                                  }
                                  placeholder="Sub-question text..."
                                  className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(secKey, qIdx, (b) => ({
                                      ...b,
                                      items: b.items.filter((_, i) => i !== sIdx),
                                    }))
                                  }
                                  className="text-rose-600 text-xs font-bold px-1 cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                              {secKey === 'sectionA' && (
                                <div className="grid grid-cols-2 gap-1.5 pt-1">
                                  {[0, 1, 2, 3].map((oIdx) => (
                                    <div key={oIdx} className="flex items-center gap-1">
                                      <input
                                        type="radio"
                                        name={`ans_${qIdx}_${sIdx}`}
                                        checked={(item.answerIndex ?? 0) === oIdx}
                                        onChange={() =>
                                          updateBlock(secKey, qIdx, (b) => {
                                            const items = [...b.items];
                                            items[sIdx] = { ...items[sIdx], answerIndex: oIdx };
                                            return { ...b, items };
                                          })
                                        }
                                        title="Mark as correct answer"
                                      />
                                      <input
                                        type="text"
                                        dir="auto"
                                        value={item.options?.[oIdx] || ''}
                                        onChange={(e) =>
                                          updateBlock(secKey, qIdx, (b) => {
                                            const items = [...b.items];
                                            const opts = [...(items[sIdx].options || ['', '', '', ''])];
                                            opts[oIdx] = e.target.value;
                                            items[sIdx] = { ...items[sIdx], options: opts };
                                            return { ...b, items };
                                          })
                                        }
                                        placeholder={`Opt ${['A', 'B', 'C', 'D'][oIdx]}`}
                                        className="flex-1 px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}

                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(secKey, qIdx, (b) => ({
                                ...b,
                                items: [
                                  ...b.items,
                                  {
                                    text: '',
                                    options: secKey === 'sectionA' ? ['', '', '', ''] : [],
                                    answerIndex: 0,
                                  },
                                ],
                              }))
                            }
                            className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
                          >
                            + Add Sub-part ({toRoman(block.items.length + 1)})
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Header & Typography Settings */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Header & Typography</h3>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <span>Show Header</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              type="text"
              dir="auto"
              value={paper.meta.school}
              onChange={(e) => setPaper((p) => ({ ...p, meta: { ...p.meta, school: e.target.value } }))}
              placeholder="School / Institution"
              className="col-span-2 px-3 py-1.5 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              dir="auto"
              value={paper.meta.title}
              onChange={(e) => setPaper((p) => ({ ...p, meta: { ...p.meta, title: e.target.value } }))}
              placeholder="Exam Title"
              className="col-span-2 px-3 py-1.5 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              dir="auto"
              value={paper.meta.subject}
              onChange={(e) => setPaper((p) => ({ ...p, meta: { ...p.meta, subject: e.target.value } }))}
              placeholder="Subject"
              className="px-3 py-1.5 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              dir="auto"
              value={paper.meta.grade}
              onChange={(e) => setPaper((p) => ({ ...p, meta: { ...p.meta, grade: e.target.value } }))}
              placeholder="Class / Grade"
              className="px-3 py-1.5 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              dir="auto"
              value={paper.meta.time}
              onChange={(e) => setPaper((p) => ({ ...p, meta: { ...p.meta, time: e.target.value } }))}
              placeholder="Time Allowed"
              className="px-3 py-1.5 border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              dir="auto"
              value={paper.meta.marks}
              onChange={(e) => setPaper((p) => ({ ...p, meta: { ...p.meta, marks: e.target.value } }))}
              placeholder="Total Marks"
              className="px-3 py-1.5 border border-slate-300 rounded-lg font-mono-tabular"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
            <select
              value={directionOverride}
              onChange={(e) => setDirectionOverride(e.target.value as 'auto' | 'rtl' | 'ltr')}
              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
            >
              <option value="auto">Dir: Auto</option>
              <option value="rtl">RTL</option>
              <option value="ltr">LTR</option>
            </select>
            <select
              value={rtlFont}
              onChange={(e) => setRtlFont(e.target.value as RtlFontStyle)}
              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
            >
              <option value="naskh">Naskh</option>
              <option value="nastaliq">Nastaliq</option>
            </select>
            <select
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-mono-tabular"
            >
              <option value={14}>14px</option>
              <option value={16}>16px</option>
              <option value={18}>18px</option>
              <option value={20}>20px</option>
            </select>
          </div>
        </section>

        {/* Export Actions */}
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleCopyPlainText}
              className="py-2 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              onClick={handleExportWordDoc}
              className="py-2 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>.DOC</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleSendKey}
            className="w-full py-2 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Save Paper & Send Answer Key to Auto-Grader</span>
          </button>
        </div>
      </aside>

      {/* Right Paginated A4 Preview */}
      <section className="print-stage xl:col-span-7 flex flex-col items-center">
        <div className="no-print w-full max-w-[210mm] mb-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold text-slate-900 font-mono-tabular">
              {pagination.pages.length} {pagination.pages.length === 1 ? 'Page' : 'Pages'} A4 (Max 4)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {paper.language || 'Auto'} ({effectiveDir.toUpperCase()})
            </span>
            {pagination.autoCompacted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">
                  Auto-scaled ({pagination.effectiveFontPx}px) to stay ≤ 4 pages
                </span>
              </>
            )}
          </div>
          <span className="text-slate-500">Auto-paginated for PDF & .DOC</span>
        </div>

        <div className="w-full overflow-x-auto pb-6 flex flex-col items-center gap-5">
          {pagination.pages.map((nodes, pageIdx) => (
            <article
              key={pageIdx}
              dir={effectiveDir}
              style={{ fontSize: `${pagination.effectiveFontPx}px`, lineHeight: pagination.lineHeight }}
              className={`a4-sheet p-[10mm_13mm] ${sheetFontClass}`}
            >
              <div className="flex-1 min-h-0 overflow-hidden">
                {pageIdx === 0 && showHeader && (
                  <div className="border-b-2 border-slate-800 pb-3 mb-4 text-center">
                    {paper.meta.school && (
                      <div className="font-bold text-xl text-slate-950">{paper.meta.school}</div>
                    )}
                    {paper.meta.title && (
                      <div className="font-bold text-lg text-slate-900 mt-0.5">{paper.meta.title}</div>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs sm:text-sm text-slate-700 pt-1.5">
                      {paper.meta.subject && (
                        <span>
                          {isRTL ? 'مضمون:' : 'Subject:'} <strong>{paper.meta.subject}</strong>
                        </span>
                      )}
                      {paper.meta.grade && (
                        <span>
                          {isRTL ? 'جماعت:' : 'Class:'} <strong>{paper.meta.grade}</strong>
                        </span>
                      )}
                      {paper.meta.time && (
                        <span>
                          {isRTL ? 'وقت:' : 'Time:'} <strong>{paper.meta.time}</strong>
                        </span>
                      )}
                      {paper.meta.marks && (
                        <span>
                          {isRTL ? 'کل نمبر:' : 'Total Marks:'} <strong className="font-mono-tabular">{paper.meta.marks}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {pageIdx > 0 && (
                  <div className="flex items-center justify-between border-b border-slate-300 pb-1.5 mb-3 text-xs font-semibold text-slate-600">
                    <span>{paper.meta.title || paper.meta.subject}</span>
                    <span>{isRTL ? 'رول نمبر: _________' : 'Roll No: _________'}</span>
                  </div>
                )}

                <div className={pagination.twoColumnMcqs ? 'space-y-1.5' : 'space-y-2'}>
                  {(() => {
                    const labels = ['A', 'B', 'C', 'D'];
                    const elements: React.ReactNode[] = [];
                    for (let i = 0; i < nodes.length; i++) {
                      const node = nodes[i];
                      if (node.kind === 'section-header') {
                        elements.push(
                          <div key={i} className="border-b border-slate-400 pb-1 mt-3 mb-2">
                            <h2 dir="ltr" className="font-bold text-sm sm:text-base uppercase tracking-wide text-slate-950 font-sans">
                              {node.sectionTitle}
                            </h2>
                          </div>
                        );
                        continue;
                      }
                      if (node.kind === 'question-block') {
                        elements.push(
                          <div key={i} className="flex items-baseline justify-between gap-3 font-bold text-slate-950 pt-1">
                            <div>
                              <span dir="ltr" className="font-mono-tabular mr-1.5">
                                {node.qNumberLabel}.
                              </span>
                              <span>{node.prompt}</span>
                            </div>
                            {node.marks && (
                              <span dir="ltr" className="text-xs font-mono-tabular text-slate-700 shrink-0">
                                ({node.marks})
                              </span>
                            )}
                          </div>
                        );
                        continue;
                      }

                      if (pagination.twoColumnMcqs && node.sectionKey === 'A') {
                        const group = [node];
                        while (i + 1 < nodes.length && nodes[i + 1].kind === 'sub-item' && nodes[i + 1].sectionKey === 'A') {
                          i++;
                          group.push(nodes[i]);
                        }
                        elements.push(
                          <div key={`grid_${i}`} className={`grid grid-cols-2 gap-x-4 gap-y-1.5 ${isRTL ? 'pr-2' : 'pl-2'}`}>
                            {group.map((g, gIdx) => (
                              <div key={gIdx}>
                                <div className="text-slate-900">
                                  <span dir="ltr" className="font-semibold font-mono-tabular inline-block min-w-[1.5rem]">
                                    {g.subLabel}.
                                  </span>
                                  <span>{g.subText}</span>
                                </div>
                                {g.options && g.options.length > 0 && (
                                  <div className={`${isRTL ? 'pr-4' : 'pl-4'} flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-800 text-[0.9em]`}>
                                    {g.options.slice(0, 4).map((opt, oIdx) => (
                                      <span key={oIdx} className="inline-flex items-baseline gap-1 whitespace-nowrap">
                                        <strong dir="ltr">{labels[oIdx]})</strong>
                                        <span>{opt}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                        continue;
                      }

                      elements.push(
                        <div key={i} className={isRTL ? 'pr-4' : 'pl-4'}>
                          <div className="text-slate-900">
                            <span dir="ltr" className="font-semibold font-mono-tabular inline-block min-w-[1.6rem]">
                              {node.subLabel}.
                            </span>
                            <span>{node.subText}</span>
                          </div>
                          {node.options && node.options.length > 0 && (
                            <div className={`${isRTL ? 'pr-6' : 'pl-6'} flex flex-wrap items-center gap-x-5 gap-y-0.5 text-slate-800 text-[0.92em]`}>
                              {node.options.slice(0, 4).map((opt, oIdx) => (
                                <span key={oIdx} className="inline-flex items-baseline gap-1 whitespace-nowrap">
                                  <strong dir="ltr">{labels[oIdx]})</strong>
                                  <span>{opt}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }
                    return elements;
                  })()}
                </div>
              </div>

              <footer className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-sans shrink-0">
                <span>{paper.meta.school || paper.meta.subject}</span>
                <span className="font-mono-tabular font-semibold text-slate-700">
                  Page {pageIdx + 1} of {pagination.pages.length}
                </span>
              </footer>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
