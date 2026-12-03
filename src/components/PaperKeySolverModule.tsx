import React, { useRef, useState } from 'react';
import {
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  FileUp,
  KeyRound,
  PenTool,
  Printer,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { SavedExamRecord, SolvedSheetPage, SolverAnnotation } from '../types/exam';
import { parseApiJsonResponse, readFileAsDataUrl, renderPdfToPageImages } from '../utils/documentHelpers';
import { SAMPLE_GENERATOR_ENGLISH } from '../utils/samplePapers';

interface PaperKeySolverModuleProps {
  onSendKeyToGrader: (keyText: string, examTitle: string, subject: string, grade: string) => void;
  onSaveExamToPortal: (exam: Omit<SavedExamRecord, 'id' | 'createdAt'>) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const SAMPLE_SOLVER_MCQS = [
  { num: 1, q: "The study of the interrelationship between organisms and their environment is called", options: ["a) ecology", "b) geology", "c) physiology", "d) taxonomy"], ans: 0 },
  { num: 2, q: "Today the earth's atmosphere has about ______ oxygen.", options: ["a) 0.04%", "b) 21%", "c) 50%", "d) 78%"], ans: 1 },
  { num: 3, q: "The amount of carbon dioxide in the atmosphere is about", options: ["a) 0.04%", "b) 0.4%", "c) 4%", "d) 21%"], ans: 0 },
  { num: 4, q: "Organisms that make their own food by photosynthesis are called", options: ["a) producers", "b) consumers", "c) decomposers", "d) predators"], ans: 0 },
  { num: 5, q: "A series of organisms through which energy is transferred in the form of food is a", options: ["a) food web", "b) food chain", "c) carbon cycle", "d) pyramid"], ans: 1 },
  { num: 6, q: "Which of the following is a decomposer?", options: ["a) Mouse", "b) Snake", "c) Fungi", "d) Owl"], ans: 2 },
  { num: 7, q: "The interaction in which one organism attacks and kills another for food is", options: ["a) competition", "b) predation", "c) mutualism", "d) commensalism"], ans: 1 },
  { num: 8, q: "The increase in the average temperature of the earth is called", options: ["a) deforestation", "b) global warming", "c) afforestation", "d) pollution"], ans: 1 },
  { num: 9, q: "Which gas is a leading greenhouse gas because it traps heat radiation?", options: ["a) Oxygen", "b) Nitrogen", "c) Carbon dioxide", "d) Hydrogen"], ans: 2 },
  { num: 10, q: "A pyramid of energy is always broad at the base because", options: ["a) producers have the most energy", "b) consumers have the most energy", "c) decomposers are fewer", "d) energy increases upward"], ans: 0 },
  { num: 11, q: "A mosquito feeding on human blood is an example of", options: ["a) mutualism", "b) parasitism", "c) commensalism", "d) predation"], ans: 1 },
  { num: 12, q: "Bacteria in human intestine get food and provide vitamins in return. This is", options: ["a) parasitism", "b) mutualism", "c) competition", "d) predation"], ans: 1 },
  { num: 13, q: "A bird building a nest on a tree is an example of", options: ["a) commensalism", "b) mutualism", "c) parasitism", "d) competition"], ans: 0 },
  { num: 14, q: "Pitcher plant traps insects to fulfil its deficiency of", options: ["a) nitrogen", "b) water", "c) light", "d) carbon"], ans: 0 },
  { num: 15, q: "Energy decreases along a food chain mainly because it is lost as", options: ["a) sunlight", "b) heat and waste", "c) water", "d) oxygen"], ans: 1 },
  { num: 16, q: "Reforestation reduces global warming because trees", options: ["a) release more carbon dioxide", "b) absorb carbon dioxide", "c) produce methane", "d) trap heat"], ans: 1 },
  { num: 17, q: "A greenhouse keeps the temperature higher than the surroundings because glass or plastic", options: ["a) traps heat energy", "b) absorbs oxygen", "c) cools the air", "d) stops sunlight"], ans: 0 },
  { num: 18, q: "A frog eats grasshoppers and is eaten by snakes. The frog is", options: ["a) only a predator", "b) only prey", "c) both predator and prey", "d) a decomposer"], ans: 2 },
  { num: 19, q: "Hunters kill most of the hawks and owls in a forest. What will happen to the number of mice?", options: ["a) Increase", "b) Decrease", "c) Remain same", "d) Become zero"], ans: 0 },
  { num: 20, q: "A farmer wants to grow vegetables that cannot withstand cold in a cold region. He should use a", options: ["a) open field", "b) greenhouse", "c) dam", "d) dry land"], ans: 1 },
  { num: 21, q: "A town wants to reduce air pollution. The best step is to", options: ["a) use solar and wind energy", "b) burn more coal", "c) cut more trees", "d) use more plastic"], ans: 0 },
  { num: 22, q: "Planting a forest on land where there was no forest before is", options: ["a) reforestation", "b) afforestation", "c) deforestation", "d) migration"], ans: 1 },
  { num: 23, q: "A village stream is polluted with sewage and plastic bags. The best solution is to", options: ["a) treat sewage and use less plastic", "b) dump more waste", "c) dig more wells", "d) cut trees nearby"], ans: 0 },
  { num: 24, q: "A thermometer is kept in a closed glass jar in the sun for 20 minutes. Its temperature will be", options: ["a) lower than outside", "b) same as outside", "c) higher than outside", "d) zero"], ans: 2 },
  { num: 25, q: "Rain and floods change the water supply of an area. Which action is best to keep the ecosystem healthy?", options: ["a) Wise use of water and treating sewage", "b) Wasting water", "c) Dumping waste in rivers", "d) Cutting wetlands"], ans: 0 },
];

const SAMPLE_KEY_SUMMARY = `OFFICIAL ANSWER KEY — Unit 1: Ecology (Total: 50 Marks)
Q.1 MCQs (25): 1-a, 2-b, 3-a, 4-a, 5-b, 6-c, 7-b, 8-b, 9-c, 10-a, 11-b, 12-b, 13-a, 14-a, 15-b, 16-b, 17-a, 18-c, 19-a, 20-b, 21-a, 22-b, 23-a, 24-c, 25-a
Q.2 True/False (5): 1-T, 2-F, 3-F, 4-T, 5-T
Q.3 Word Bank (5): 1-Decomposers, 2-mutualism, 3-afforestation, 4-sink, 5-carnivorous
Q.4 Short Answers (15): 1. Ecology definition; 2. Predator vs Prey; 3. Mutualism + example; 4. 3 causes of deforestation; 5. 3 ways to control air pollution.`;

export const PaperKeySolverModule: React.FC<PaperKeySolverModuleProps> = ({
  onSendKeyToGrader,
  onSaveExamToPortal,
  onNotify,
}) => {
  const [uploadedPages, setUploadedPages] = useState<SolvedSheetPage[]>([]);
  const [inkVisible, setInkVisible] = useState(true);
  const [placementMode, setPlacementMode] = useState<'text' | 'bubble'>('text');
  const [isSolving, setIsSolving] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [solveProgress, setSolveProgress] = useState('');
  const [extractedKeyText, setExtractedKeyText] = useState(SAMPLE_KEY_SUMMARY);
  const [activeFileName, setActiveFileName] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const extractKeyForPages = async (targetPages: SolvedSheetPage[]) => {
    if (targetPages.length === 0) return;
    setIsSolving(true);
    setExtractedKeyText('');
    const keySummaries: string[] = [];

    try {
      for (let i = 0; i < targetPages.length; i++) {
        setSolveProgress(`Extracting Answer Key: Page ${i + 1} of ${targetPages.length}...`);
        const base64 = targetPages[i].imageDataUrl.split(',')[1];
        const res = await fetch('/api/ai/extract-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: 'image/jpeg',
            pageIndex: i,
            totalPages: targetPages.length,
          }),
        });
        const data = await parseApiJsonResponse<{ answerKeySummary?: string }>(
          res,
          `Failed to extract key on page ${i + 1}`
        );
        if (data.answerKeySummary) {
          keySummaries.push(
            targetPages.length > 1 ? `Page ${i + 1}:\n${data.answerKeySummary}` : data.answerKeySummary
          );
          setExtractedKeyText(keySummaries.join('\n\n'));
        }
      }
      onNotify(
        `Official Answer Key ready (${targetPages.length} page${targetPages.length > 1 ? 's' : ''}). Now fill manually on the sheet or click "Auto-Fill Paper with AI".`,
        'success'
      );
    } catch (err) {
      onNotify(
        `${err instanceof Error ? err.message : 'Answer key extraction failed.'} You can still type the key or annotate manually on the sheet.`,
        'error'
      );
    } finally {
      setIsSolving(false);
      setSolveProgress('');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsSolving(true);
    setSolveProgress(`Loading "${file.name}" (max 4 pages)...`);
    setActiveFileName(file.name);
    setExtractedKeyText('');

    try {
      let rawPages: Array<{ pageNum: number; dataUrl: string; width: number; height: number }> = [];
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        rawPages = await renderPdfToPageImages(file, 4, 1.9);
      } else if (file.type.startsWith('image/')) {
        const dataUrl = await readFileAsDataUrl(file);
        rawPages = [{ pageNum: 1, dataUrl, width: 900, height: 1200 }];
      } else {
        throw new Error('Please upload a valid PDF or image file.');
      }

      const initialPages: SolvedSheetPage[] = rawPages.map((p) => ({
        pageNum: p.pageNum,
        imageDataUrl: p.dataUrl,
        width: p.width,
        height: p.height,
        annotations: [],
      }));
      setUploadedPages(initialPages);
      e.target.value = '';
      await extractKeyForPages(initialPages);
    } catch (err) {
      onNotify(
        `${err instanceof Error ? err.message : 'Could not load paper.'} You can still type the key or annotate manually.`,
        'error'
      );
      setIsSolving(false);
      setSolveProgress('');
      e.target.value = '';
    }
  };

  const handleAutoFillWithAI = async () => {
    if (uploadedPages.length === 0) return;
    setIsFilling(true);
    setInkVisible(true);

    try {
      for (let i = 0; i < uploadedPages.length; i++) {
        setSolveProgress(`Auto-Filling Page ${i + 1} of ${uploadedPages.length} from Key...`);
        const base64 = uploadedPages[i].imageDataUrl.split(',')[1];
        const res = await fetch('/api/ai/solve-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: 'image/jpeg',
            pageIndex: i,
            totalPages: uploadedPages.length,
            answerKeyText: extractedKeyText,
          }),
        });
        const data = await parseApiJsonResponse(res, `Failed on page ${i + 1}`);
        const anns: SolverAnnotation[] = (data.annotations || []).map((a: any, aIdx: number) => ({
          id: `ann_${i}_${aIdx}_${Date.now()}`,
          type: a.type,
          text: a.text || '',
          ymin: a.ymin,
          xmin: a.xmin,
          ymax: a.ymax,
          xmax: a.xmax,
        }));
        setUploadedPages((prev) =>
          prev.map((pg, idx) => (idx === i ? { ...pg, annotations: anns } : pg))
        );
      }
      onNotify(`Auto-filled ${uploadedPages.length} page(s) using the Official Answer Key.`, 'success');
    } catch (err) {
      onNotify(
        `${err instanceof Error ? err.message : 'Auto-fill failed.'} You can still click anywhere on the sheet to fill manually.`,
        'error'
      );
    } finally {
      setIsFilling(false);
      setSolveProgress('');
    }
  };

  const handleClearSheetInk = () => {
    setUploadedPages((prev) => prev.map((pg) => ({ ...pg, annotations: [] })));
    onNotify('Cleared sheet annotations. You can fill manually or run AI Auto-Fill.', 'info');
  };

  const handlePageClick = (pageIdx: number, e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).dataset.overlayItem === 'true') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 1000;
    const yPct = ((e.clientY - rect.top) / rect.height) * 1000;

    const newAnn: SolverAnnotation =
      placementMode === 'bubble'
        ? {
            id: `manual_${Date.now()}`,
            type: 'bubble',
            text: '',
            ymin: yPct - 8,
            xmin: xPct - 8,
            ymax: yPct + 8,
            xmax: xPct + 8,
          }
        : {
            id: `manual_${Date.now()}`,
            type: 'short_text',
            text: 'Ans: ',
            ymin: Math.max(0, yPct - 10),
            xmin: xPct,
            ymax: yPct + 14,
            xmax: Math.min(980, xPct + 180),
          };

    setUploadedPages((prev) =>
      prev.map((pg, idx) =>
        idx === pageIdx ? { ...pg, annotations: [...pg.annotations, newAnn] } : pg
      )
    );
  };

  const handleRemoveAnnotation = (pageIdx: number, annId: string) => {
    setUploadedPages((prev) =>
      prev.map((pg, idx) =>
        idx === pageIdx
          ? { ...pg, annotations: pg.annotations.filter((a) => a.id !== annId) }
          : pg
      )
    );
  };

  const handleUpdateAnnotationText = (pageIdx: number, annId: string, text: string) => {
    setUploadedPages((prev) =>
      prev.map((pg, idx) =>
        idx === pageIdx
          ? {
              ...pg,
              annotations: pg.annotations.map((a) => (a.id === annId ? { ...a, text } : a)),
            }
          : pg
      )
    );
  };

  const handleSendToGrader = async () => {
    const title = activeFileName || 'Unit 1: Ecology Solved Key';
    onSendKeyToGrader(extractedKeyText, title, 'General Science', 'Grade VIII');
    await onSaveExamToPortal({
      title,
      schoolName: 'GHS PARMOLI Swabi',
      subject: 'General Science',
      grade: 'Grade VIII',
      totalMarks: String(SAMPLE_GENERATOR_ENGLISH.mcqs.length ? 50 : 50),
      answerKeyText: extractedKeyText,
      source: 'solver',
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Control Column */}
      <aside className="no-print xl:col-span-4 space-y-4">
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Upload Test Paper (PDF / Image)</h2>
            <span className="text-xs font-mono-tabular text-slate-500">Max 4 pages</span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/*"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            disabled={isSolving || isFilling}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-5 px-4 border border-dashed border-slate-300 hover:border-indigo-500 bg-slate-50 hover:bg-indigo-50/40 rounded-lg flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileUp className="w-6 h-6 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-800">
              {isSolving || isFilling ? solveProgress || 'Processing Sheet...' : 'Upload Test PDF or Image'}
            </span>
            <span className="text-[11px] text-slate-500">
              Generates Official Answer Key first — then fill manually or with AI
            </span>
          </button>

          {uploadedPages.length > 0 && (
            <div className="border-t border-slate-100 pt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-700">Fill Paper Manually (Click-to-Write)</div>
                {uploadedPages.some((p) => p.annotations.length > 0) && (
                  <button
                    type="button"
                    onClick={handleClearSheetInk}
                    className="text-[11px] text-rose-600 hover:underline font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Eraser className="w-3 h-3" />
                    <span>Clear Ink</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPlacementMode('text')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border cursor-pointer ${
                    placementMode === 'text'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Handwritten Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlacementMode('bubble')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border cursor-pointer ${
                    placementMode === 'bubble'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  <CircleDot className="w-3.5 h-3.5" />
                  <span>Shade Bubble</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Click anywhere on a sheet to fill manually, or use &ldquo;Auto-Fill Paper with AI&rdquo; below. Double-click an item to remove it.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setInkVisible((v) => !v)}
              className="py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {inkVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{inkVisible ? 'Hide Ink' : 'Show Ink'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>

          {uploadedPages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setUploadedPages([]);
                setExtractedKeyText(SAMPLE_KEY_SUMMARY);
                setActiveFileName('');
              }}
              className="w-full py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Return to Sample Solved Sheet</span>
            </button>
          )}
        </section>

        {/* Extracted Answer Key Editor */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Official Answer Key</h3>
            {uploadedPages.length > 0 ? (
              <button
                type="button"
                disabled={isSolving || isFilling}
                onClick={() => extractKeyForPages(uploadedPages)}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                title="Re-extract Official Answer Key from uploaded sheet"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSolving ? 'animate-spin' : ''}`} />
                <span>Regenerate Key</span>
              </button>
            ) : (
              <Sparkles className="w-4 h-4 text-indigo-600" />
            )}
          </div>
          <textarea
            rows={8}
            value={extractedKeyText}
            onChange={(e) => setExtractedKeyText(e.target.value)}
            placeholder={
              isSolving
                ? 'Extracting Official Answer Key from uploaded paper...'
                : 'Official Answer Key will appear here first upon upload...'
            }
            className="w-full p-2.5 text-xs font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
          />
          {uploadedPages.length > 0 && (
            <button
              type="button"
              disabled={isSolving || isFilling}
              onClick={handleAutoFillWithAI}
              className="w-full py-2.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isFilling ? solveProgress || 'Auto-Filling Paper...' : 'Auto-Fill Paper with AI (Using Above Key)'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSendToGrader}
            className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>Use as Official Key in Auto-Grader</span>
          </button>
        </section>
      </aside>

      {/* Right Sheet Preview Stage */}
      <section className="print-stage xl:col-span-8 flex flex-col items-center">
        {uploadedPages.length > 0 ? (
          <div className="w-full flex flex-col items-center gap-5 pb-6">
            {uploadedPages.map((pg, pIdx) => (
              <div
                key={pg.pageNum}
                onClick={(e) => handlePageClick(pIdx, e)}
                className="uploaded-print-page relative bg-white border border-slate-200 shadow-sm rounded-lg overflow-hidden w-full max-w-[210mm] cursor-crosshair"
              >
                <img
                  src={pg.imageDataUrl}
                  alt={`Test Page ${pg.pageNum}`}
                  className="w-full h-auto block select-none pointer-events-none"
                />

                {inkVisible &&
                  pg.annotations.map((ann) => {
                    const topPct = (ann.ymin / 1000) * 100;
                    const leftPct = (ann.xmin / 1000) * 100;
                    const widthPct = Math.max(2, ((ann.xmax - ann.xmin) / 1000) * 100);

                    if (ann.type === 'bubble') {
                      const centerTopPct = ((ann.ymin + ann.ymax) / 2 / 1000) * 100;
                      const centerLeftPct = ((ann.xmin + ann.xmax) / 2 / 1000) * 100;
                      return (
                        <div
                          key={ann.id}
                          data-overlay-item="true"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            handleRemoveAnnotation(pIdx, ann.id);
                          }}
                          title="Double-click to remove bubble"
                          style={{
                            top: `${centerTopPct}%`,
                            left: `${centerLeftPct}%`,
                            transform: 'translate(-50%, -50%) rotate(14deg)',
                            background: 'radial-gradient(circle at 40% 40%, #254eb8 20%, #16327a 85%, #0f2357 100%)',
                          }}
                          className="absolute w-3 h-3 rounded-full shadow-sm cursor-pointer z-20"
                        />
                      );
                    }

                    return (
                      <div
                        key={ann.id}
                        data-overlay-item="true"
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => handleUpdateAnnotationText(pIdx, ann.id, e.currentTarget.textContent || '')}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          handleRemoveAnnotation(pIdx, ann.id);
                        }}
                        title="Click to edit • Double-click to remove"
                        style={{
                          top: `${topPct}%`,
                          left: `${leftPct}%`,
                          minWidth: ann.type === 'short_text' ? `${widthPct}%` : undefined,
                          width: ann.type === 'paragraph' ? `${widthPct}%` : undefined,
                          fontSize: ann.type === 'short_text' ? 'clamp(12px, 1.5vw, 16px)' : 'clamp(11px, 1.35vw, 15px)',
                        }}
                        className="absolute z-20 font-ink text-blue-900 font-semibold leading-tight px-1 rounded hover:bg-blue-50/70 focus:bg-white/90 focus:outline focus:outline-1 focus:outline-blue-600 cursor-text"
                      >
                        {ann.text}
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        ) : (
          /* Default Sample Solved 2-Page Sheet */
          <div className="w-full overflow-x-auto pb-6 flex flex-col items-center gap-5">
            {/* Page 1 */}
            <article className="a4-sheet p-[9mm_11mm] font-paper-ltr">
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <header className="border-b-2 border-slate-900 pb-2 mb-3">
                  <div className="text-center">
                    <h1 className="text-lg font-bold tracking-wide uppercase text-slate-950">GHS PARMOLI Swabi</h1>
                    <p className="text-xs font-bold text-slate-800 mt-0.5">
                      Grade VIII &nbsp;|&nbsp; General Science &nbsp;|&nbsp; Unit 1: Ecology &nbsp;|&nbsp; Solved Key
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-3 mt-2.5 text-xs font-semibold">
                    <div className="flex items-baseline">
                      <span>Name:</span>
                      <span className={`flex-1 ml-2 border-b border-slate-800 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>
                        Muhammad Talha
                      </span>
                    </div>
                    <div className="flex items-baseline justify-center">
                      <span>Roll No:</span>
                      <span className={`w-20 ml-2 border-b border-slate-800 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>
                        14
                      </span>
                    </div>
                    <div className="flex items-baseline justify-end">
                      <span>Marks:</span>
                      <span className="w-20 ml-2 border-b border-slate-800 text-right font-bold font-mono-tabular">
                        50 / 50
                      </span>
                    </div>
                  </div>
                </header>

                <div className="flex justify-between items-center mb-2 bg-slate-100 px-2.5 py-1 border border-slate-200 rounded">
                  <h2 className="font-bold text-xs uppercase tracking-wide">Q.1 Choose the correct option.</h2>
                  <span className="font-bold text-xs font-mono-tabular">(25)</span>
                </div>

                <div className="grid grid-cols-2 gap-x-5 text-[9.5px] leading-snug flex-1 min-h-0 overflow-hidden">
                  <div className="space-y-1.5">
                    {SAMPLE_SOLVER_MCQS.slice(0, 13).map((item) => (
                      <div key={item.num}>
                        <p className="font-semibold text-slate-900">
                          {item.num}. {item.q}
                        </p>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pl-2.5 mt-0.5">
                          {item.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1 text-slate-800">
                              <span
                                className={`omr-bubble ${
                                  inkVisible && oIdx === item.ans ? 'omr-shaded' : ''
                                }`}
                              >
                                {['A', 'B', 'C', 'D'][oIdx]}
                              </span>
                              <span>{opt}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {SAMPLE_SOLVER_MCQS.slice(13).map((item) => (
                      <div key={item.num}>
                        <p className="font-semibold text-slate-900">
                          {item.num}. {item.q}
                        </p>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pl-2.5 mt-0.5">
                          {item.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1 text-slate-800">
                              <span
                                className={`omr-bubble ${
                                  inkVisible && oIdx === item.ans ? 'omr-shaded' : ''
                                }`}
                              >
                                {['A', 'B', 'C', 'D'][oIdx]}
                              </span>
                              <span>{opt}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <footer className="pt-1.5 border-t border-slate-300 flex justify-between text-[10px] text-slate-500 font-sans">
                <span>GHS Parmoli Swabi — Science Department</span>
                <span className="font-mono-tabular font-semibold text-slate-700">Page 1 of 2</span>
              </footer>
            </article>

            {/* Page 2 */}
            <article className="a4-sheet p-[9mm_11mm] font-paper-ltr">
              <div className="flex-1 min-h-0 overflow-hidden space-y-4">
                <header className="border-b-2 border-slate-900 pb-2">
                  <div className="text-xs font-bold text-slate-800">
                    GHS PARMOLI Swabi &nbsp;|&nbsp; Grade VIII &nbsp;|&nbsp; Unit 1: Ecology &nbsp;|&nbsp; Solved Key
                  </div>
                </header>

                <section>
                  <div className="flex justify-between items-center mb-2 bg-slate-100 px-2.5 py-1 border border-slate-200 rounded">
                    <h2 className="font-bold text-xs uppercase tracking-wide">Q.2 Write T for true and F for false.</h2>
                    <span className="font-bold text-xs font-mono-tabular">(5)</span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {[
                      { ans: 'T', text: '1. Plants and algae are producers in an ecosystem.' },
                      { ans: 'F', text: '2. A pyramid of energy is broad at the top and narrow at the base.' },
                      { ans: 'F', text: '3. In mutualism, one partner is harmed.' },
                      { ans: 'T', text: '4. Respiration produces carbon dioxide.' },
                      { ans: 'T', text: '5. Aquatic life is about 90% of the total life on earth.' },
                    ].map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="font-mono-tabular font-bold">
                          ( <span className={`font-ink text-sm text-blue-900 inline-block w-4 text-center ${inkVisible ? 'visible' : 'invisible'}`}>{row.ans}</span> )
                        </span>
                        <span>{row.text}</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="flex justify-between items-center mb-2 bg-slate-100 px-2.5 py-1 border border-slate-200 rounded">
                    <h2 className="font-bold text-xs uppercase tracking-wide">Q.3 Supply the missing word from the box.</h2>
                    <span className="font-bold text-xs font-mono-tabular">(5)</span>
                  </div>
                  <div className="border border-slate-400 bg-slate-50 py-1 px-3 text-center font-semibold text-xs mb-2 rounded">
                    sink &nbsp;|&nbsp; mutualism &nbsp;|&nbsp; carnivorous &nbsp;|&nbsp; decomposers &nbsp;|&nbsp; afforestation
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      1. <span className={`inline-block border-b border-slate-800 w-32 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>Decomposers</span> break down dead organisms and waste products.
                    </div>
                    <div>
                      2. In <span className={`inline-block border-b border-slate-800 w-32 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>mutualism</span> both partners get benefit from each other.
                    </div>
                    <div>
                      3. Planting a forest where none existed before is called <span className={`inline-block border-b border-slate-800 w-32 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>afforestation</span>.
                    </div>
                    <div>
                      4. Forests are natural carbon <span className={`inline-block border-b border-slate-800 w-28 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>sink</span>.
                    </div>
                    <div>
                      5. Pitcher plant and Venus fly trap are <span className={`inline-block border-b border-slate-800 w-32 text-center font-ink text-sm text-blue-900 ${inkVisible ? 'visible' : 'invisible'}`}>carnivorous</span> plants.
                    </div>
                  </div>
                </section>

                <section>
                  <div className="flex justify-between items-center mb-2 bg-slate-100 px-2.5 py-1 border border-slate-200 rounded">
                    <h2 className="font-bold text-xs uppercase tracking-wide">Q.4 Answer the following questions.</h2>
                    <span className="font-bold text-xs font-mono-tabular">(5 × 3 = 15)</span>
                  </div>
                  <div className="space-y-3 text-xs">
                    {[
                      {
                        q: '1. Define ecology.',
                        a: 'Ans: The branch of biology that deals with the study of interrelationship between living organisms and their environment is called ecology.',
                      },
                      {
                        q: '2. Differentiate between predator and prey.',
                        a: 'Ans: Predator hunts and kills another organism for food (e.g., Lion). Prey is hunted and eaten by a predator (e.g., Deer).',
                      },
                      {
                        q: '3. What is mutualism? Give one example.',
                        a: 'Ans: A symbiotic relationship where both organisms benefit from each other. Example: Honeybee and flowering plants.',
                      },
                      {
                        q: '4. Write any three causes of deforestation.',
                        a: 'Ans: (i) Cutting trees for timber & fuel. (ii) Clearing forest land for farming. (iii) Urbanization and building roads.',
                      },
                      {
                        q: '5. List any three ways to control air pollution.',
                        a: 'Ans: (i) Afforestation and reforestation. (ii) Using solar and wind energy. (iii) Using public transport and factory chimney filters.',
                      },
                    ].map((qa, i) => (
                      <div key={i}>
                        <p className="font-bold text-slate-900">{qa.q}</p>
                        <div className="border-b border-slate-300 py-1 px-2 bg-slate-50/50">
                          <p className={`font-ink text-sm text-blue-900 leading-snug ${inkVisible ? 'visible' : 'invisible'}`}>
                            {qa.a}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <footer className="pt-1.5 border-t border-slate-300 flex justify-between text-[10px] text-slate-500 font-sans">
                <span>GHS Parmoli Swabi — Science Department</span>
                <span className="font-mono-tabular font-semibold text-slate-700">Page 2 of 2</span>
              </footer>
            </article>
          </div>
        )}
      </section>
    </div>
  );
};
