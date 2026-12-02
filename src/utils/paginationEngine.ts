import { ComposerPaperData, ComposerQuestionBlock, GeneratedPaperData, McqItem } from '../types/exam';

export type GeneratorPageBlock =
  | {
      type: 'mcq-header';
      title: string;
      marksText: string;
      estHeightMm: number;
    }
  | {
      type: 'mcq-row';
      left: { index: number; number: number; item: McqItem };
      right: { index: number; number: number; item: McqItem } | null;
      estHeightMm: number;
    }
  | {
      type: 'section-header';
      section: 'short' | 'long';
      title: string;
      marksText: string;
      estHeightMm: number;
    }
  | {
      type: 'question';
      section: 'short' | 'long';
      index: number;
      number: number;
      q: string;
      marks: number;
      lines: number;
      isContinuation?: boolean;
      estHeightMm: number;
    };

export interface GeneratorPaginationResult {
  mcqTotalMarks: number;
  shortTotalMarks: number;
  longTotalMarks: number;
  effectiveShortLines: number;
  effectiveLongLines: number;
  lineHeightMm: number;
  questionFontPt: number;
  mcqFontPt: number;
  pages: GeneratorPageBlock[][];
  totalPages: number;
  autoCompacted: boolean;
}

function estimateMcqCellHeightMm(item: McqItem, fontPt: number, isRTL: boolean): number {
  const charsPerStemLine = Math.max(32, Math.floor((isRTL ? 50 : 60) * (9.0 / fontPt)));
  const stemLines = Math.max(1, Math.ceil(((item.q?.length || 20) + 4) / charsPerStemLine));
  const stemLineMm = fontPt * 0.3527 * (isRTL ? 1.42 : 1.2);

  const charsPerOptLine = Math.max(15, Math.floor((isRTL ? 22 : 27) * (9.0 / fontPt)));
  const opts = (item.options || []).slice(0, 4);
  const opt0 = Math.max(1, Math.ceil((opts[0]?.length || 3) / charsPerOptLine));
  const opt1 = Math.max(1, Math.ceil((opts[1]?.length || 3) / charsPerOptLine));
  const row1Lines = Math.max(opt0, opt1);

  let row2Lines = 0;
  if (opts.length > 2) {
    const opt2 = Math.max(1, Math.ceil((opts[2]?.length || 3) / charsPerOptLine));
    const opt3 = opts.length > 3 ? Math.max(1, Math.ceil((opts[3]?.length || 3) / charsPerOptLine)) : 1;
    row2Lines = Math.max(opt2, opt3);
  }

  const optLineMm = fontPt * 0.3527 * (isRTL ? 1.38 : 1.16);
  return stemLines * stemLineMm + (row1Lines + row2Lines) * optLineMm + 1.8;
}

export function paginateGeneratorExam(
  data: GeneratedPaperData,
  totalMarksStr: string,
  requestedShortLines: number,
  requestedLongLines: number,
  isRTL: boolean,
  showHeaderSeal = true
): GeneratorPaginationResult {
  const totalM = parseInt(totalMarksStr, 10) || 50;
  const mcqs = data.mcqs || [];
  const mcqCount = mcqs.length;
  const mcqTotalMarks = Math.min(mcqCount, Math.round(totalM * 0.4));
  const remainingMarks = Math.max(0, totalM - mcqTotalMarks);
  const shortTotalMarks = Math.round(remainingMarks * 0.6);
  const longTotalMarks = Math.max(0, remainingMarks - shortTotalMarks);

  const shortQs = data.shortQuestions || [];
  const longQs = data.longQuestions || [];

  let effectiveShortLines = requestedShortLines;
  let effectiveLongLines = requestedLongLines;
  let lineHeightMm = 7.2;
  let questionFontPt = isRTL ? 11 : 10.5;
  let mcqFontPt = isRTL ? 9.5 : 9.2;
  if (mcqCount >= 24) mcqFontPt = isRTL ? 8.3 : 8.0;
  else if (mcqCount >= 18) mcqFontPt = isRTL ? 8.9 : 8.7;
  else if (mcqCount <= 12) mcqFontPt = isRTL ? 10.0 : 9.8;

  let autoCompacted = false;

  const MAX_TOTAL_PAGES = 4;
  // A4 = 297mm, top/bottom padding = 18mm, footer = 7mm -> 272mm total body
  // Page 1 header box is ~27mm (or ~26mm without seal) -> ~244mm usable body height
  const PAGE_1_MAX_MM = showHeaderSeal ? 244 : 245;
  // Pages 2..4 slim roll-no bar is ~7mm -> ~263mm usable body height
  const PAGE_N_MAX_MM = 263;

  const buildAllBlocks = (
    mFontPt: number,
    qFontPt: number,
    sLines: number,
    lLines: number,
    lHeight: number,
    qGap: number
  ): GeneratorPageBlock[] => {
    const blocks: GeneratorPageBlock[] = [];

    if (mcqs.length > 0) {
      blocks.push({
        type: 'mcq-header',
        title: data.mcqSectionTitle || 'Q.1 Choose the correct option.',
        marksText: `(${mcqTotalMarks} Marks)`,
        estHeightMm: isRTL ? 9.0 : 8.0,
      });

      for (let i = 0; i < mcqs.length; i += 2) {
        const leftItem = mcqs[i];
        const rightItem = mcqs[i + 1] || null;
        const leftH = estimateMcqCellHeightMm(leftItem, mFontPt, isRTL);
        const rightH = rightItem ? estimateMcqCellHeightMm(rightItem, mFontPt, isRTL) : 0;
        blocks.push({
          type: 'mcq-row',
          left: { index: i, number: i + 1, item: leftItem },
          right: rightItem ? { index: i + 1, number: i + 2, item: rightItem } : null,
          estHeightMm: Math.max(leftH, rightH),
        });
      }
    }

    const charsPerFullLine = Math.max(60, Math.floor((isRTL ? 78 : 92) * (10.5 / qFontPt)));
    const qLineMm = qFontPt * 0.3527 * (isRTL ? 1.48 : 1.25);

    if (shortQs.length > 0) {
      blocks.push({
        type: 'section-header',
        section: 'short',
        title: data.shortSectionTitle || 'Q.2 Answer the following short questions.',
        marksText: `(${shortTotalMarks} Marks)`,
        estHeightMm: isRTL ? 12.0 : 10.5,
      });
      shortQs.forEach((sq, idx) => {
        const textLines = Math.max(1, Math.ceil(((sq.q?.length || 40) + 6) / charsPerFullLine));
        blocks.push({
          type: 'question',
          section: 'short',
          index: idx,
          number: idx + 1,
          q: sq.q,
          marks: sq.marks || Math.max(2, Math.round(shortTotalMarks / shortQs.length)),
          lines: sLines,
          estHeightMm: textLines * qLineMm + sLines * lHeight + qGap,
        });
      });
    }

    if (longQs.length > 0) {
      blocks.push({
        type: 'section-header',
        section: 'long',
        title: data.longSectionTitle || 'Q.3 Answer the following detailed questions.',
        marksText: `(${longTotalMarks} Marks)`,
        estHeightMm: isRTL ? 12.5 : 11.0,
      });
      longQs.forEach((lq, idx) => {
        const textLines = Math.max(1, Math.ceil(((lq.q?.length || 50) + 6) / charsPerFullLine));
        blocks.push({
          type: 'question',
          section: 'long',
          index: idx,
          number: idx + 1,
          q: lq.q,
          marks: lq.marks || Math.max(4, Math.round(longTotalMarks / longQs.length)),
          lines: lLines,
          estHeightMm: textLines * qLineMm + lLines * lHeight + qGap,
        });
      });
    }

    return blocks;
  };

  const tryPackPages = (blocks: GeneratorPageBlock[], currentLineH: number): { pages: GeneratorPageBlock[][]; fits: boolean } => {
    const pages: GeneratorPageBlock[][] = [[]];
    let currentH = 0;

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const pageIdx = pages.length - 1;
      const limit = pageIdx === 0 ? PAGE_1_MAX_MM : PAGE_N_MAX_MM;

      // Never orphan a section header at the bottom of a page, but allow the first question
      // of the next section to start as soon as at least 2 (short) or 3 (long) ruled lines fit.
      if (b.type === 'mcq-header' || b.type === 'section-header') {
        const nextB = blocks[i + 1];
        let minNeeded = b.estHeightMm;
        if (nextB) {
          if (nextB.type === 'question') {
            const minLines = nextB.section === 'short' ? Math.min(2, nextB.lines) : Math.min(3, nextB.lines);
            const promptAndGap = nextB.estHeightMm - nextB.lines * currentLineH;
            minNeeded += promptAndGap + minLines * currentLineH;
          } else {
            minNeeded += nextB.estHeightMm;
          }
        }
        if (currentH > 8 && currentH + minNeeded > limit) {
          pages.push([]);
          currentH = 0;
        }
        pages[pages.length - 1].push(b);
        currentH += b.estHeightMm;
        continue;
      }

      if (b.type === 'question') {
        if (currentH + b.estHeightMm <= limit) {
          pages[pages.length - 1].push(b);
          currentH += b.estHeightMm;
        } else {
          const remaining = limit - currentH;
          const promptAndGap = b.estHeightMm - b.lines * currentLineH;
          const minLinesHere = b.section === 'short' ? Math.min(2, b.lines) : Math.min(3, b.lines);
          const linesThatFit = Math.floor((remaining - promptAndGap) / currentLineH);

          if (currentH > 8 && linesThatFit >= minLinesHere && linesThatFit < b.lines) {
            const headH = promptAndGap + linesThatFit * currentLineH;
            pages[pages.length - 1].push({
              ...b,
              lines: linesThatFit,
              estHeightMm: headH,
            });
            const remLines = b.lines - linesThatFit;
            const contH = 5.5 + remLines * currentLineH + 2.5;
            pages.push([
              {
                ...b,
                lines: remLines,
                isContinuation: true,
                estHeightMm: contH,
              },
            ]);
            currentH = contH;
          } else {
            if (currentH > 8) {
              pages.push([]);
              currentH = 0;
            }
            pages[pages.length - 1].push(b);
            currentH += b.estHeightMm;
          }
        }
        continue;
      }

      if (currentH > 8 && currentH + b.estHeightMm > limit) {
        pages.push([]);
        currentH = 0;
      }
      pages[pages.length - 1].push(b);
      currentH += b.estHeightMm;
    }

    const nonEmpty = pages.filter((p) => p.length > 0);
    return {
      pages: nonEmpty,
      fits: nonEmpty.length <= MAX_TOTAL_PAGES,
    };
  };

  let qGap = 3.0;
  let blocks = buildAllBlocks(mcqFontPt, questionFontPt, effectiveShortLines, effectiveLongLines, lineHeightMm, qGap);
  let packed = tryPackPages(blocks, lineHeightMm);

  // Auto-compact loop so output strictly stays within 1..4 pages
  let guard = 0;
  while (!packed.fits && guard < 28) {
    guard++;
    autoCompacted = true;
    if (effectiveLongLines > 5) {
      effectiveLongLines--;
    } else if (effectiveShortLines > 2) {
      effectiveShortLines--;
    } else if (lineHeightMm > 5.4) {
      lineHeightMm = Number((lineHeightMm - 0.4).toFixed(2));
      qGap = Math.max(1.5, qGap - 0.4);
    } else if (mcqFontPt > 7.5 || questionFontPt > 8.5) {
      if (mcqFontPt > 7.5) mcqFontPt = Number(Math.max(7.5, mcqFontPt - 0.3).toFixed(1));
      if (questionFontPt > 8.5) questionFontPt = Number(Math.max(8.5, questionFontPt - 0.5).toFixed(1));
      lineHeightMm = Math.max(4.6, Number((lineHeightMm - 0.3).toFixed(2)));
    } else {
      break;
    }
    blocks = buildAllBlocks(mcqFontPt, questionFontPt, effectiveShortLines, effectiveLongLines, lineHeightMm, qGap);
    packed = tryPackPages(blocks, lineHeightMm);
  }

  // Hard cap to max 4 pages if an extreme edge case still spills
  let finalPages = packed.pages.slice(0, MAX_TOTAL_PAGES);
  if (packed.pages.length > MAX_TOTAL_PAGES) {
    const overflow = packed.pages.slice(MAX_TOTAL_PAGES).flat();
    finalPages[MAX_TOTAL_PAGES - 1].push(...overflow);
    autoCompacted = true;
  }

  if (finalPages.length === 0) {
    finalPages = [[]];
  }

  return {
    mcqTotalMarks,
    shortTotalMarks,
    longTotalMarks,
    effectiveShortLines,
    effectiveLongLines,
    lineHeightMm,
    questionFontPt,
    mcqFontPt,
    pages: finalPages,
    totalPages: Math.min(MAX_TOTAL_PAGES, Math.max(1, finalPages.length)),
    autoCompacted,
  };
}

export interface ComposerRenderNode {
  kind: 'section-header' | 'question-block' | 'sub-item';
  sectionKey: 'A' | 'B' | 'C';
  sectionTitle?: string;
  qNumberLabel?: string;
  prompt?: string;
  marks?: string;
  subLabel?: string;
  subText?: string;
  options?: string[];
  answerIndex?: number;
  estHeightMm: number;
}

export interface ComposerPaginationResult {
  pages: ComposerRenderNode[][];
  effectiveFontPx: number;
  lineHeight: number;
  twoColumnMcqs: boolean;
  autoCompacted: boolean;
}

const ROMAN_NUMERALS = [
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
  'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX',
];

export function toRoman(num: number): string {
  return ROMAN_NUMERALS[num - 1] || String(num);
}

export function paginateComposerExam(
  paper: ComposerPaperData,
  requestedFontPx: number,
  showHeader: boolean,
  isRTL: boolean
): ComposerPaginationResult {
  const MAX_PAGES = 4;
  let effectiveFontPx = requestedFontPx;
  let lineHeight = isRTL ? 1.85 : 1.5;
  let twoColumnMcqs = false;
  let autoCompacted = false;

  const buildNodes = (fontPx: number, lh: number, twoColMcq: boolean): ComposerRenderNode[] => {
    const nodes: ComposerRenderNode[] = [];
    let qCounter = 1;
    const scale = fontPx / 15;

    const addSection = (
      sectionKey: 'A' | 'B' | 'C',
      title: string,
      blocks: ComposerQuestionBlock[]
    ) => {
      if (!blocks || blocks.length === 0) return;
      nodes.push({
        kind: 'section-header',
        sectionKey,
        sectionTitle: title,
        estHeightMm: 10 * scale,
      });

      blocks.forEach((b) => {
        const qNum = `Q.${qCounter++}`;
        const promptLines = Math.max(1, Math.ceil((b.prompt?.length || 20) / 72));
        nodes.push({
          kind: 'question-block',
          sectionKey,
          qNumberLabel: qNum,
          prompt: b.prompt,
          marks: b.marks,
          estHeightMm: (5 + promptLines * 5.2 * lh) * scale,
        });

        (b.items || []).forEach((item, sIdx) => {
          const textLines = Math.max(1, Math.ceil((item.text?.length || 20) / (twoColMcq && sectionKey === 'A' ? 42 : 76)));
          const hasOpts = Array.isArray(item.options) && item.options.length > 0;
          const optsChars = hasOpts ? item.options.join(' ').length : 0;
          const optRows = hasOpts ? (optsChars > 52 ? 2 : 1) : 0;
          const itemHeight =
            (2.5 + textLines * 4.8 * lh + optRows * 5.2 * lh) * scale * (twoColMcq && sectionKey === 'A' ? 0.56 : 1);

          nodes.push({
            kind: 'sub-item',
            sectionKey,
            subLabel: toRoman(sIdx + 1),
            subText: item.text,
            options: item.options,
            answerIndex: item.answerIndex,
            estHeightMm: itemHeight,
          });
        });
      });
    };

    addSection('A', 'Section A: Multiple Choice Questions (MCQs)', paper.sectionA);
    addSection('B', 'Section B: Short Questions', paper.sectionB);
    addSection('C', 'Section C: Long Questions', paper.sectionC);

    return nodes;
  };

  const packNodes = (nodes: ComposerRenderNode[]): { pages: ComposerRenderNode[][]; fits: boolean } => {
    const pages: ComposerRenderNode[][] = [[]];
    const headerReserveMm = showHeader ? 28 : 4;
    let currentH = headerReserveMm;
    const maxPageMm = 264;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const pageLimit = pages.length === 1 ? maxPageMm : 268;
      const nextH = node.kind === 'section-header' && nodes[i + 1] ? nodes[i + 1].estHeightMm : 0;

      if (currentH > (pages.length === 1 ? headerReserveMm + 10 : 15) && currentH + node.estHeightMm + nextH > pageLimit) {
        pages.push([]);
        currentH = 10;
      }
      pages[pages.length - 1].push(node);
      currentH += node.estHeightMm;
    }

    return {
      pages: pages.filter((p) => p.length > 0),
      fits: pages.filter((p) => p.length > 0).length <= MAX_PAGES,
    };
  };

  let nodes = buildNodes(effectiveFontPx, lineHeight, twoColumnMcqs);
  let packed = packNodes(nodes);

  // Automatic pagination compaction so output never exceeds 4 pages
  let guard = 0;
  while (!packed.fits && guard < 20) {
    guard++;
    autoCompacted = true;
    if (!twoColumnMcqs) {
      twoColumnMcqs = true;
    } else if (effectiveFontPx > 11.5) {
      effectiveFontPx = Number((effectiveFontPx - 0.8).toFixed(1));
    } else if (lineHeight > (isRTL ? 1.45 : 1.22)) {
      lineHeight = Number((lineHeight - 0.08).toFixed(2));
    } else {
      break;
    }
    nodes = buildNodes(effectiveFontPx, lineHeight, twoColumnMcqs);
    packed = packNodes(nodes);
  }

  let finalPages = packed.pages.slice(0, MAX_PAGES);
  if (packed.pages.length > MAX_PAGES) {
    const overflow = packed.pages.slice(MAX_PAGES).flat();
    finalPages[MAX_PAGES - 1].push(...overflow);
    autoCompacted = true;
  }

  if (finalPages.length === 0) {
    finalPages = [[]];
  }

  return {
    pages: finalPages,
    effectiveFontPx,
    lineHeight,
    twoColumnMcqs,
    autoCompacted,
  };
}
