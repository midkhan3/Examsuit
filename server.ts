import express from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'exam_store.json');

interface StoreShape {
  exams: unknown[];
  submissions: unknown[];
}

function ensureStore(): StoreShape {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    const empty: StoreShape = { exams: [], submissions: [] };
    fs.writeFileSync(STORE_FILE, JSON.stringify(empty, null, 2), 'utf-8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    };
  } catch {
    return { exams: [], submissions: [] };
  }
}

function writeStore(store: StoreShape): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('429') || msg.includes('500') || msg.includes('503') || msg.includes('RESOURCE_EXHAUSTED');
      if (attempt < maxRetries && isTransient) {
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
        continue;
      }
      throw err;
    }
  }
  throw new Error('Request failed after retries');
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: msg };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key permission denied or invalid. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return {
      status: 503,
      message: 'Gemini AI model is temporarily busy due to high demand. Please retry in a few seconds.',
    };
  }
  return { status: 500, message: msg || 'Internal server error' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. Exam Paper Generator from Textbook Screenshots
  app.post('/api/ai/generate-paper', async (req, res) => {
    try {
      const {
        images = [],
        schoolName = 'GHS PARMOLI Swabi',
        grade = 'Grade VIII',
        subject = 'General Science',
        unit = 'Unit 1',
        sourceMode = 'mixed',
        languagePref = 'auto',
        mcqCount = 20,
        shortCount = 6,
        longCount = 3,
      } = req.body ?? {};

      if (!Array.isArray(images) || images.length === 0) {
        res.status(400).json({ error: 'Please upload at least one textbook page screenshot.' });
        return;
      }

      const ai = getGeminiClient();

      const sourceInstructions: Record<string, string> = {
        slo: 'Generate 100% SLO-Based (Student Learning Outcomes) conceptual, analytical, and application-oriented questions derived from the textbook content in the screenshots.',
        exercise: 'Extract and adapt questions directly from the end-of-unit exercises, review questions, and activities visible in the textbook screenshots.',
        mixed: 'Generate a balanced combination (50% SLO-Based conceptual/analytical questions + 50% questions directly from the textbook unit exercises shown in the screenshots).',
      };

      const languageRule =
        languagePref === 'auto'
          ? 'CRITICAL LANGUAGE RULE: Automatically detect the exact language of the textbook text inside the uploaded screenshots (e.g., English, Urdu, Pashto, or Arabic). Write EVERY question, option, and section heading in that exact same language and script.'
          : `CRITICAL LANGUAGE RULE: Write EVERY question, MCQ option, and section heading strictly in ${languagePref} language and script.`;

      const promptText = `You are a senior school examination setter for "${schoolName}" (${grade}, Subject: ${subject}, Unit: ${unit}).
Analyze all ${images.length} attached textbook page screenshot(s) carefully.

${languageRule}
${sourceInstructions[sourceMode] || sourceInstructions.mixed}

Generate a complete exam paper in valid JSON matching the schema:
1. Exactly ${Math.min(30, Math.max(5, Number(mcqCount) || 20))} Multiple Choice Questions (MCQs), each with 4 concise options (A, B, C, D) and the 0-based index (0 to 3) of the correct option. Keep option text compact so all MCQs fit cleanly on Page 1 of a 4-page A4 test.
2. Exactly ${Math.min(12, Math.max(1, Number(shortCount) || 6))} Short Answer Questions.
3. Exactly ${Math.min(6, Math.max(1, Number(longCount) || 3))} Long / Detailed Answer Questions.
4. Set "isRTL" to true if the language is Urdu, Pashto, Arabic, or Persian; otherwise false.
5. Extract or refine detectedSubject and detectedUnitTitle if clearly visible in the textbook pages.`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [{ text: promptText }];
      for (const img of images) {
        if (img?.base64) {
          parts.push({
            inlineData: {
              mimeType: img.mimeType || 'image/jpeg',
              data: img.base64,
            },
          });
        }
      }

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedLanguage: { type: Type.STRING },
                isRTL: { type: Type.BOOLEAN },
                detectedSubject: { type: Type.STRING },
                detectedUnitTitle: { type: Type.STRING },
                mcqSectionTitle: { type: Type.STRING },
                shortSectionTitle: { type: Type.STRING },
                longSectionTitle: { type: Type.STRING },
                mcqs: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      q: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      answerIndex: { type: Type.INTEGER },
                    },
                    required: ['q', 'options', 'answerIndex'],
                  },
                },
                shortQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      q: { type: Type.STRING },
                      marks: { type: Type.INTEGER },
                    },
                    required: ['q', 'marks'],
                  },
                },
                longQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      q: { type: Type.STRING },
                      marks: { type: Type.INTEGER },
                    },
                    required: ['q', 'marks'],
                  },
                },
              },
              required: [
                'detectedLanguage',
                'isRTL',
                'mcqSectionTitle',
                'shortSectionTitle',
                'longSectionTitle',
                'mcqs',
                'shortQuestions',
                'longQuestions',
              ],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'Model returned empty content.' });
        return;
      }
      res.json(JSON.parse(text));
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Multilingual Exam Paper Composer (Image OCR or Raw Text)
  app.post('/api/ai/compose-paper', async (req, res) => {
    try {
      const { mode = 'text', images = [], rawText = '', hint = '' } = req.body ?? {};
      const ai = getGeminiClient();

      const systemInstruction = `You are an expert multilingual exam paper composer ("Exam Paper Editor").
Convert input (images of a question paper or raw text questions) into a clean, properly structured question paper JSON.
Core Rules:
1. Faithful Conversion: Transcribe every question, heading, and option accurately without omitting anything.
2. Error Correction: Fix obvious spelling, grammar, and typing mistakes without changing question meaning.
3. Language & Script Handling: Maintain the exact original language (English, Urdu, Arabic, or Pashto). Set "direction" to "rtl" for Urdu, Pashto, or Arabic, and "ltr" for English.
4. Exact Three-Section Structure:
   - sectionA: Multiple Choice Questions (MCQs). Each item MUST have 4 options in "options" and a 0-based "answerIndex" (0-3) indicating the best correct option.
   - sectionB: Short Questions.
   - sectionC: Long Questions. If a question has no sub-parts, place text in "prompt" and leave "items" as [].
5. Keep phrasing concise enough to fit cleanly within a maximum 4-page A4 exam layout.`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (mode === 'image') {
        if (!Array.isArray(images) || images.length === 0) {
          res.status(400).json({ error: 'Please upload at least one question paper image.' });
          return;
        }
        parts.push({
          text: `Transcribe and format the attached question paper image(s) faithfully into Section A (MCQs), Section B (Short Questions), and Section C (Long Questions).${hint ? ` Context: ${hint}` : ''}`,
        });
        for (const img of images) {
          if (img?.base64) {
            parts.push({
              inlineData: {
                mimeType: img.mimeType || 'image/jpeg',
                data: img.base64,
              },
            });
          }
        }
      } else {
        if (!String(rawText).trim()) {
          res.status(400).json({ error: 'Please paste or type raw questions first.' });
          return;
        }
        parts.push({
          text: `Organize and format the following raw questions into a formal exam paper with Section A (MCQs with 4 options each), Section B (Short Questions), and Section C (Long Questions):\n\n${rawText}`,
        });
      }

      const sectionBlockSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            prompt: { type: Type.STRING },
            marks: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  answerIndex: { type: Type.INTEGER },
                },
                required: ['text', 'options'],
              },
            },
          },
          required: ['prompt', 'marks', 'items'],
        },
      };

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                language: { type: Type.STRING },
                direction: { type: Type.STRING, enum: ['ltr', 'rtl'] },
                meta: {
                  type: Type.OBJECT,
                  properties: {
                    school: { type: Type.STRING },
                    title: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    grade: { type: Type.STRING },
                    time: { type: Type.STRING },
                    marks: { type: Type.STRING },
                  },
                  required: ['school', 'title', 'subject', 'grade', 'time', 'marks'],
                },
                sectionA: sectionBlockSchema,
                sectionB: sectionBlockSchema,
                sectionC: sectionBlockSchema,
              },
              required: ['language', 'direction', 'meta', 'sectionA', 'sectionB', 'sectionC'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'Model returned empty content.' });
        return;
      }
      res.json(JSON.parse(text));
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 3a. Extract Official Answer Key First (without overlay coordinates)
  app.post('/api/ai/extract-key', async (req, res) => {
    try {
      const { imageBase64, mimeType = 'image/jpeg', pageIndex = 0, totalPages = 1 } = req.body ?? {};
      if (!imageBase64) {
        res.status(400).json({ error: 'Missing page image data.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = `You are an expert school/college examiner and subject specialist.
Carefully read every question on the uploaded test page (MCQs, True/False, Fill-in-the-blanks, Short Questions, and Long Questions) and produce an accurate, well-organized Official Answer Key.
Formatting guidelines:
- Group by section/question type if present (e.g., "MCQs: 1-c, 2-b, 3-c..." with the option letter and brief value if helpful).
- For True/False, list "1-T, 2-F...".
- For blanks and short questions, provide concise, accurate marking answers.
- Preserve the exact question numbers shown on the page and the original language of the paper.`;

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { text: `Extract and solve all questions on Page ${pageIndex + 1} of ${totalPages} to build the Official Answer Key.` },
              { inlineData: { mimeType, data: imageBase64 } },
            ],
          },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answerKeySummary: { type: Type.STRING },
              },
              required: ['answerKeySummary'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'Model returned empty answer key content.' });
        return;
      }
      res.json(JSON.parse(text));
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 3b. Paper Key Generator / Handwritten Test Solver (Key-Guided or Standalone Overlay)
  app.post('/api/ai/solve-key', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        pageIndex = 0,
        totalPages = 1,
        answerKeyText = '',
      } = req.body ?? {};
      if (!imageBase64) {
        res.status(400).json({ error: 'Missing page image data.' });
        return;
      }

      const ai = getGeminiClient();

      const systemInstruction = `You are an expert school/college exam solver and document layout analyzer.
Examine the uploaded test page image carefully. Solve EVERY question, blank, true/false bracket, MCQ option bubble/checkbox, and header field accurately.
${
  String(answerKeyText).trim()
    ? `CRITICAL: Follow the teacher's Official Answer Key provided below strictly when choosing MCQ options, True/False values, blanks, and written answers.\n\nOFFICIAL ANSWER KEY:\n${String(answerKeyText).trim()}\n`
    : ''
}
Return precise normalized bounding boxes (0 to 1000 scale, where [0,0] is top-left and [1000,1000] is bottom-right) indicating the EXACT location on the sheet where the answer should appear:
- For MCQ bubbles/circles/checkboxes (type: "bubble"): give the exact tight bounding box [ymin, xmin, ymax, xmax] directly around the small option circle/bubble (e.g., the small circle before a), b), c), d)) so its center ((ymin+ymax)/2, (xmin+xmax)/2) lands squarely inside that circle.
- For True/False parentheses/boxes (type: "short_text"): give the exact box inside the "(   )" where "T" or "F" should be written.
- For Fill-in-the-blanks & Header fields (type: "short_text"): give the box directly on top of the blank underline.
- For Short/Long Subjective Questions (type: "paragraph"): give the bounding box [ymin, xmin, ymax, xmax] of the empty answer area / ruled lines below the question prompt where "Ans: ..." should be placed concisely without overlapping the next question.
Also return "answerKeySummary" as a clean plain-text list of correct answers for this page (e.g., "1-a, 2-b...").`;

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                text: `Annotate Page ${pageIndex + 1} of ${totalPages} with exact overlay coordinates${
                  String(answerKeyText).trim() ? ' matching the provided Official Answer Key' : ' and an answer key summary'
                }.`,
              },
              { inlineData: { mimeType, data: imageBase64 } },
            ],
          },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answerKeySummary: { type: Type.STRING },
                annotations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING, enum: ['bubble', 'short_text', 'paragraph'] },
                      text: { type: Type.STRING },
                      ymin: { type: Type.NUMBER },
                      xmin: { type: Type.NUMBER },
                      ymax: { type: Type.NUMBER },
                      xmax: { type: Type.NUMBER },
                    },
                    required: ['type', 'text', 'ymin', 'xmin', 'ymax', 'xmax'],
                  },
                },
              },
              required: ['answerKeySummary', 'annotations'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'Model returned empty content.' });
        return;
      }
      res.json(JSON.parse(text));
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Automated Grading & Instant Feedback Endpoint
  app.post('/api/ai/grade-page', async (req, res) => {
    try {
      const {
        studentImageBase64,
        mimeType = 'image/jpeg',
        pageIndex = 0,
        totalPages = 1,
        answerKeyText = '',
        answerKeyImages = [],
      } = req.body ?? {};

      if (!studentImageBase64) {
        res.status(400).json({ error: 'Missing student sheet image.' });
        return;
      }

      const ai = getGeminiClient();

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      let instructionText = `You are a meticulous, zero-error school exam grader checking Page ${pageIndex + 1} of ${totalPages} of a student's attempted test sheet in red pen.

CRITICAL VISUAL INSPECTION RULES FOR MCQs & BUBBLES:
1. Look closely at EVERY option circle/bubble (a, b, c, d) for each question on the student's paper.
2. Identify which specific option bubble is DARKENED / FILLED / SHADED / TICKED / CIRCLED by the student's pen.
3. Compare the student's chosen option or written answer for each question STRICTLY against the OFFICIAL ANSWER KEY provided below.
4. Double-check every single question one by one before deciding if it is correct or wrong.`;

      if ((Array.isArray(answerKeyImages) && answerKeyImages.length > 0) || String(answerKeyText).trim()) {
        instructionText += '\n\nOFFICIAL ANSWER KEY PROVIDED BY TEACHER:';
        if (String(answerKeyText).trim()) {
          instructionText += `\n${answerKeyText}\n`;
        }
        if (Array.isArray(answerKeyImages) && answerKeyImages.length > 0) {
          instructionText += '\nThe first image(s) attached are the OFFICIAL ANSWER KEY. The LAST image attached is the STUDENT ATTEMPTED PAGE to grade.\n';
          for (const keyImg of answerKeyImages) {
            const cleanBase64 = String(keyImg).includes(',') ? String(keyImg).split(',')[1] : String(keyImg);
            if (cleanBase64) {
              parts.push({ inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } });
            }
          }
        }
      } else {
        instructionText += '\nVerify each question carefully using standard curriculum knowledge.';
      }

      instructionText += `
OUTPUT & COORDINATE RULES (0-1000 scale on the STUDENT'S image):
- Extract detectedStudentName and detectedRollNo if visible at the top of the sheet (otherwise empty string).
- For every question on this page, output an item in 'evaluations' with questionNumber, studentChoice, correctAnswer, isCorrect (boolean), marksAwarded, maxMarks, markX (0-1000), and markY (0-1000).
- If isCorrect is false, provide a concise correctionNote (e.g., "Ans: b) Oxygen") so the student sees the right answer.
- Compute accurate obtainedMarks and totalMarks for this page, plus a concise 1-2 sentence instantFeedbackSummary highlighting strengths and areas to review.`;

      parts.unshift({ text: instructionText });
      parts.push({ inlineData: { mimeType, data: studentImageBase64 } });

      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedStudentName: { type: Type.STRING },
                detectedRollNo: { type: Type.STRING },
                obtainedMarks: { type: Type.NUMBER },
                totalMarks: { type: Type.NUMBER },
                instantFeedbackSummary: { type: Type.STRING },
                evaluations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionNumber: { type: Type.STRING },
                      studentChoice: { type: Type.STRING },
                      correctAnswer: { type: Type.STRING },
                      isCorrect: { type: Type.BOOLEAN },
                      marksAwarded: { type: Type.NUMBER },
                      maxMarks: { type: Type.NUMBER },
                      markX: { type: Type.NUMBER },
                      markY: { type: Type.NUMBER },
                      correctionNote: { type: Type.STRING },
                    },
                    required: [
                      'questionNumber',
                      'studentChoice',
                      'correctAnswer',
                      'isCorrect',
                      'marksAwarded',
                      'maxMarks',
                      'markX',
                      'markY',
                    ],
                  },
                },
              },
              required: ['obtainedMarks', 'totalMarks', 'instantFeedbackSummary', 'evaluations'],
            },
          },
        })
      );

      const text = (response.text ?? '').trim();
      if (!text) {
        res.status(502).json({ error: 'Model returned empty grading response.' });
        return;
      }
      res.json(JSON.parse(text));
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  // 5. Teacher Portal & Persistent Exam Store Routes
  app.get('/api/portal/state', (_req, res) => {
    const store = ensureStore();
    res.json(store);
  });

  app.post('/api/portal/exams', (req, res) => {
    const exam = req.body;
    if (!exam || typeof exam !== 'object' || !exam.title) {
      res.status(400).json({ error: 'Invalid exam record.' });
      return;
    }
    const store = ensureStore();
    const record = {
      ...exam,
      id: exam.id || `exam_${Date.now()}`,
      createdAt: exam.createdAt || new Date().toISOString(),
    };
    store.exams = [record, ...store.exams.filter((e: any) => e.id !== record.id)].slice(0, 50);
    writeStore(store);
    res.json(record);
  });

  app.delete('/api/portal/exams/:id', (req, res) => {
    const { id } = req.params;
    const store = ensureStore();
    const before = store.exams.length;
    store.exams = store.exams.filter((e: any) => e.id !== id);
    if (store.exams.length === before) {
      res.status(404).json({ error: 'Saved exam not found.' });
      return;
    }
    writeStore(store);
    res.json({ deleted: true, id });
  });

  app.post('/api/portal/submissions', (req, res) => {
    const sub = req.body;
    if (!sub || typeof sub !== 'object' || !Array.isArray(sub.pages)) {
      res.status(400).json({ error: 'Invalid submission payload.' });
      return;
    }
    const store = ensureStore();
    const record = {
      ...sub,
      id: sub.id || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      submittedAt: sub.submittedAt || new Date().toISOString(),
    };
    store.submissions = [record, ...store.submissions.filter((s: any) => s.id !== record.id)].slice(0, 100);
    writeStore(store);
    res.json(record);
  });

  app.patch('/api/portal/submissions/:id', (req, res) => {
    const { id } = req.params;
    const updates = req.body ?? {};
    const store = ensureStore();
    const idx = store.submissions.findIndex((s: any) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    const current = store.submissions[idx] as Record<string, unknown>;
    const updated = {
      ...current,
      ...updates,
      id,
      reviewedAt: new Date().toISOString(),
    };
    store.submissions[idx] = updated;
    writeStore(store);
    res.json(updated);
  });

  app.delete('/api/portal/submissions/:id', (req, res) => {
    const { id } = req.params;
    const store = ensureStore();
    const before = store.submissions.length;
    store.submissions = store.submissions.filter((s: any) => s.id !== id);
    if (store.submissions.length === before) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    writeStore(store);
    res.json({ deleted: true, id });
  });

  // Ensure unmatched /api/* routes and Express body-parser/middleware errors always return JSON
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const anyErr = err as { status?: number; type?: string; message?: string };
      if (anyErr?.type === 'entity.too.large' || anyErr?.status === 413) {
        res.status(413).json({ error: 'Uploaded page payload is too large. Please try a lower resolution file.' });
        return;
      }
      if (anyErr?.type === 'entity.parse.failed' || anyErr?.status === 400) {
        res.status(400).json({ error: 'Malformed JSON request payload.' });
        return;
      }
      const { status, message } = extractErrorDetails(err);
      res.status(anyErr?.status && anyErr.status >= 400 ? anyErr.status : status).json({ error: message });
      return;
    }
    next(err);
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
const cspNonce = typeof document !== "undefined" ? document.querySelector("meta[property=csp-nonce]")?.nonce : undefined;
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) style.setAttribute("nonce", cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay {}
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: false,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ExamSuite server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
