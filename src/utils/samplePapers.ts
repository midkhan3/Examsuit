import { ComposerPaperData, GeneratedPaperData } from '../types/exam';

export const SAMPLE_GENERATOR_ENGLISH: GeneratedPaperData = {
  detectedLanguage: 'English',
  isRTL: false,
  mcqSectionTitle: 'Q.1 Choose the correct option.',
  shortSectionTitle: 'Q.2 Answer the following short questions.',
  longSectionTitle: 'Q.3 Answer the following detailed / long questions.',
  mcqs: [
    { q: 'The basic structural and functional unit of the nervous system is the:', options: ['nerve', 'neuron', 'brain', 'spinal cord'], answerIndex: 1 },
    { q: 'The central nervous system (CNS) consists of:', options: ['brain and nerves', 'brain and spinal cord', 'cranial and spinal nerves', 'spinal cord and nerves'], answerIndex: 1 },
    { q: 'Neuron fibres which carry nerve impulses toward the cell body are:', options: ['axons', 'dendrites', 'axon terminals', 'myelin sheaths'], answerIndex: 1 },
    { q: 'An axon transmits nerve impulses:', options: ['toward the cell body', 'away from the cell body', 'only to the brain', 'only to the muscles'], answerIndex: 1 },
    { q: 'Neurons that carry impulses from receptors to the CNS are:', options: ['motor neurons', 'interneurons', 'sensory neurons', 'cranial neurons'], answerIndex: 2 },
    { q: 'The number of pairs of cranial nerves in humans is:', options: ['12', '31', '10', '21'], answerIndex: 0 },
    { q: 'The number of pairs of spinal nerves in humans is:', options: ['12', '21', '13', '31'], answerIndex: 3 },
    { q: 'The largest part of the human brain is the:', options: ['cerebellum', 'thalamus', 'cerebrum', 'brain stem'], answerIndex: 2 },
    { q: 'Which part of the brain regulates body temperature, appetite and water balance?', options: ['Thalamus', 'Hypothalamus', 'Pons', 'Midbrain'], answerIndex: 1 },
    { q: 'Which part acts as a bridge between the cerebellum and other parts of the brain?', options: ['Pons', 'Thalamus', 'Medulla', 'Cerebrum'], answerIndex: 0 },
    { q: 'The control and precision of voluntary muscle movements is the work of the:', options: ['cerebrum', 'midbrain', 'thalamus', 'cerebellum'], answerIndex: 3 },
    { q: 'Brain stem includes all of these EXCEPT:', options: ['midbrain', 'pons', 'cerebellum', 'medulla oblongata'], answerIndex: 2 },
    { q: 'Breathing continues even during sleep because it is controlled by the:', options: ['cerebrum', 'medulla oblongata', 'cerebellum', 'hypothalamus'], answerIndex: 1 },
    { q: 'Which of the following is an immediate reflex action?', options: ['Riding a bicycle', 'Reading a book', 'Walking to school', 'Withdrawing hand from hot object'], answerIndex: 3 },
    { q: 'The correct pathway of a reflex arc is:', options: ['receptor → sensory → inter → motor → effector', 'receptor → motor → inter → sensory → effector', 'effector → sensory → inter → motor → receptor', 'receptor → inter → sensory → motor → effector'], answerIndex: 0 },
    { q: 'The right cerebral hemisphere controls the:', options: ['right side of body', 'left side of body', 'both sides equally', 'heart rate only'], answerIndex: 1 },
    { q: 'Which of these is an involuntary action?', options: ['Swimming', 'Eating', 'Heartbeat', 'Reading'], answerIndex: 2 },
    { q: 'Interneurons are exclusively found inside the:', options: ['muscles', 'glands', 'receptors', 'central nervous system'], answerIndex: 3 },
    { q: 'After an accident, a boy cannot keep balance while walking. Which part is injured?', options: ['Cerebellum', 'Cerebrum', 'Thalamus', 'Hypothalamus'], answerIndex: 0 },
    { q: 'If a motor nerve of a person’s arm is cut, he will experience:', options: ['loss of movement', 'increase in memory', 'faster heartbeat', 'loss of vision'], answerIndex: 0 },
  ],
  shortQuestions: [
    { q: 'Differentiate between sensory neurons, interneurons, and motor neurons.', marks: 3 },
    { q: 'Define receptors and effectors with one clear example of each from daily life.', marks: 3 },
    { q: 'Why does breathing and heartbeat continue smoothly even while we are fast asleep?', marks: 3 },
    { q: 'What is a reflex action? How does it protect our body from sudden harm?', marks: 3 },
    { q: 'Write two major functions of the cerebrum and one function of the cerebellum.', marks: 3 },
    { q: 'How many pairs of cranial and spinal nerves are present in the human peripheral nervous system?', marks: 3 },
  ],
  longQuestions: [
    { q: 'Draw and explain the complete pathway followed by a nerve impulse in a reflex arc when you accidentally touch a hot iron.', marks: 4 },
    { q: 'Describe the three main parts of the human hindbrain (cerebellum, pons, and medulla oblongata) and their vital roles.', marks: 4 },
    { q: 'Brain stem is made of medulla oblongata, pons, and midbrain. Predict what will happen if the brain stem is severely damaged. Give scientific reasons.', marks: 4 },
  ],
};

export const SAMPLE_GENERATOR_URDU: GeneratedPaperData = {
  detectedLanguage: 'Urdu',
  isRTL: true,
  mcqSectionTitle: 'سوال نمبر 1: درست جواب کا انتخاب کریں۔',
  shortSectionTitle: 'سوال نمبر 2: درج ذیل مختصر سوالات کے جوابات تحریر کریں۔',
  longSectionTitle: 'سوال نمبر 3: درج ذیل تفصیلی سوالات کے جوابات تحریر کریں۔',
  mcqs: [
    { q: 'انسانی اعصابی نظام کی بنیادی ساختی اور فعلی اکائی کیا ہے؟', options: ['نرو', 'نیوران', 'دماغ', 'حرام مغز'], answerIndex: 1 },
    { q: 'مرکزی اعصابی نظام (CNS) کن حصوں پر مشتمل ہوتا ہے؟', options: ['دماغ اور اعصاب', 'دماغ اور حرام مغز', 'کرینیل اعصاب', 'پٹھے اور غدود'], answerIndex: 1 },
    { q: 'نیوران کے وہ ریشے جو پیغامات کو سیل باڈی کی طرف لاتے ہیں:', options: ['ایگزون', 'ڈینڈرائٹس', 'مائیلین شیتھ', 'سائناپس'], answerIndex: 1 },
    { q: 'ایگزون اعصابی پیغامات کو کس طرف منتقل کرتا ہے؟', options: ['سیل باڈی کی طرف', 'سیل باڈی سے دور', 'صرف دل کی طرف', 'صرف معدے کی طرف'], answerIndex: 1 },
    { q: 'حسی اعضاء سے مرکزی اعصابی نظام تک پیغام لے جانے والے نیورانز ہیں:', options: ['موٹر نیورانز', 'انٹر نیورانز', 'سینسری نیورانز', 'کرینیل نیورانز'], answerIndex: 2 },
    { q: 'انسان میں کرینیل اعصاب کے کتنے جوڑے پائے جاتے ہیں؟', options: ['12 جوڑے', '31 جوڑے', '10 جوڑے', '21 جوڑے'], answerIndex: 0 },
    { q: 'انسان میں اسپائنل اعصاب کے کتنے جوڑے ہوتے ہیں؟', options: ['12 جوڑے', '21 جوڑے', '13 جوڑے', '31 جوڑے'], answerIndex: 3 },
    { q: 'انسانی دماغ کا سب سے بڑا حصہ کون سا ہے؟', options: ['سیریبیلم', 'تھیلامس', 'سیریبرم', 'برین اسٹیم'], answerIndex: 2 },
    { q: 'دماغ کا کون سا حصہ جسم کے درجہ حرارت اور بھوک پیاس کو کنٹرول کرتا ہے؟', options: ['تھیلامس', 'ہائپوتھیلامس', 'پونز', 'مڈ برین'], answerIndex: 1 },
    { q: 'کون سا حصہ سیریبیلم اور دماغ کے دیگر حصوں کے درمیان پل کا کام دیتا ہے؟', options: ['پونز', 'تھیلامس', 'میڈولا', 'سیریبرم'], answerIndex: 0 },
    { q: 'جسم کا توازن برقرار رکھنا اور عضلات کی درست حرکت کس کا کام ہے؟', options: ['سیریبرم', 'مڈ برین', 'تھیلامس', 'سیریبیلم'], answerIndex: 3 },
    { q: 'برین اسٹیم میں درج ذیل میں سے کون سا حصہ شامل نہیں ہے؟', options: ['مڈ برین', 'پونز', 'سیریبیلم', 'میڈولا اوبلونگیٹا'], answerIndex: 2 },
    { q: 'نیند کے دوران بھی سانس لینے کا عمل کس حصے کے کنٹرول میں جاری رہتا ہے؟', options: ['سیریبرم', 'میڈولا اوبلونگیٹا', 'سیریبیلم', 'ہائپوتھیلامس'], answerIndex: 1 },
    { q: 'درج ذیل میں سے کون سا عمل ریفلیکس ایکشن کی مثال ہے؟', options: ['سائیکل چلانا', 'کتاب پڑھنا', 'گرم چیز سے فوراً ہاتھ پیچھے کھینچنا', 'پیدل چلنا'], answerIndex: 2 },
    { q: 'دماغ کا دایاں نصف کرہ جسم کے کس حصے کو کنٹرول کرتا ہے؟', options: ['دائیں حصے کو', 'بائیں حصے کو', 'صرف دل کو', 'صرف آنکھوں کو'], answerIndex: 1 },
    { q: 'ان میں سے کون سا عمل غیر ارادی (Involuntary) ہے؟', options: ['تیرنا', 'کھانا کھانا', 'دل کی دھڑکن', 'لکھنا'], answerIndex: 2 },
    { q: 'انٹر نیورانز کہاں پائے جاتے ہیں؟', options: ['پٹھوں میں', 'غدود میں', 'ریسپٹرز میں', 'مرکزی اعصابی نظام میں'], answerIndex: 3 },
    { q: 'حادثے کے بعد ایک لڑکا چلتے ہوئے توازن برقرار نہیں رکھ سکتا، اس کا کون سا حصہ متاثر ہوا؟', options: ['سیریبیلم', 'سیریبرم', 'تھیلامس', 'پونز'], answerIndex: 0 },
    { q: 'ماحول میں ہونے والی کسی بھی تبدیلی کو کیا کہتے ہیں؟', options: ['ردعمل', 'اسٹیمولس (محرک)', 'ایفیکٹر', 'ریفلیکس آرک'], answerIndex: 1 },
    { q: 'سوچنے، سمجھنے اور یادداشت کا مرکز دماغ کا کون سا حصہ ہے؟', options: ['سیریبرم', 'میڈولا', 'پونز', 'حرام مغز'], answerIndex: 0 },
  ],
  shortQuestions: [
    { q: 'سینسری نیوران، انٹر نیوران اور موٹر نیوران کے افعال میں فرق بیان کریں۔', marks: 3 },
    { q: 'ریسپٹرز اور ایفیکٹرز کی تعریف کریں اور ہر ایک کی ایک مثال دیں۔', marks: 3 },
    { q: 'سوتے وقت بھی ہمارے دل کی دھڑکن اور سانس لینے کا عمل کیوں جاری رہتا ہے؟', marks: 3 },
    { q: 'ریفلیکس ایکشن سے کیا مراد ہے؟ یہ ہمارے جسم کو اچانک نقصان سے کیسے بچاتا ہے؟', marks: 3 },
    { q: 'سیریبرم کے دو اہم افعال اور سیریبیلم کا ایک فعل تحریر کریں۔', marks: 3 },
    { q: 'انسانی پیریفرل اعصابی نظام میں کرینیل اور اسپائنل اعصاب کے کتنے جوڑے ہوتے ہیں؟', marks: 3 },
  ],
  longQuestions: [
    { q: 'گرم استری کو ہاتھ لگنے کی صورت میں ریفلیکس آرک میں اعصابی پیغام کے راستے کی وضاحت کریں۔', marks: 4 },
    { q: 'انسانی دماغ کے پچھلے حصے (Hindbrain) کے تین حصوں کی ساخت اور افعال تفصیل سے بیان کریں۔', marks: 4 },
    { q: 'اگر کسی انسان کا برین اسٹیم شدید متاثر ہو جائے تو کیا نتائج برآمد ہوں گے؟ سائنسی وجوہات بیان کریں۔', marks: 4 },
  ],
};

export const SAMPLE_COMPOSER_DEFAULT: ComposerPaperData = {
  language: 'Pashto',
  direction: 'rtl',
  meta: {
    school: 'Govt High School Parmoli (Swabi)',
    title: 'پرچہ پښتو جماعت اتم دریمه سمستر (2026)',
    subject: 'پښتو',
    grade: 'اتم (8th)',
    time: '2 ساعته',
    marks: '100',
  },
  sectionA: [
    {
      prompt: 'ورکړل شویو سوالونو کښې درست جواب انتخاب وکړئ.',
      marks: '20',
      items: [
        { text: 'هغه په هر څیز ---- دے.', options: ['قادر', 'رازق', 'مالک', 'خالق'], answerIndex: 0 },
        { text: 'حمد ---- لیکلے دے.', options: ['خان بہادر حسرت', 'فیض الوہاب فیض', 'پروفیسر اسیر منگل', 'نور الرحمان سحر'], answerIndex: 1 },
        { text: 'خاتم النبیین ---- دے.', options: ['محمد صلی اللہ علیہ وسلم', 'موسیٰ علیہ السلام', 'عیسیٰ علیہ السلام', 'داؤد علیہ السلام'], answerIndex: 0 },
        { text: 'د حضرت فاطمہ رضی اللہ عنہا ---- بچي وو.', options: ['پنځه', 'څلور', 'شپږ', 'اووه'], answerIndex: 0 },
      ],
    },
  ],
  sectionB: [
    {
      prompt: 'لاندې ورکړے شوو سوالونو کښې د پنځو جوابونه ولیکئ.',
      marks: '25',
      items: [
        { text: 'په حمد کښې د اللہ تعالیٰ کوم صفاتي نومونه راغلي دي؟', options: [] },
        { text: 'د اخلاقو څه معنی ده؟', options: [] },
        { text: 'معاشره څه ته وائي؟', options: [] },
        { text: 'د حضرت عثمان غنی رضی اللہ عنہ د پلار څه نوم ؤ؟', options: [] },
        { text: 'په ګندھارا تہذیب کښې کومې کومې علاقې شاملې دي؟', options: [] },
      ],
    },
  ],
  sectionC: [
    {
      prompt: 'اسم نکره څه ته وائي؟ مثالونه ئے ورکړئ.',
      marks: '10',
      items: [],
    },
    {
      prompt: 'په یو باندې مضمون ولیکئ.',
      marks: '10',
      items: [
        { text: 'زما د خوښې استاد', options: [] },
        { text: 'زما سکول', options: [] },
      ],
    },
    {
      prompt: 'د پرنسپل صیب ته د بیماری دپاره درخواست ولیکئ د چھټۍ دپاره.',
      marks: '10',
      items: [],
    },
  ],
};

export const RAW_TEXT_SAMPLES = {
  pashto: `پرچہ پښتو جماعت اتم دریمه سمستر 2026
ورکړل شویو سوالونو کښې درست جواب انتخاب وکړئ (20)
1. هغه په هر څیز ---- دے. قادر، رازق، مالک، خالق
2. حمد ---- لیکلے دے. خان بہادر حسرت، فیض الوہاب فیض، پروفیسر اسیر منگل، نور الرحمان سحر
3. خاتم النبیین ---- دے. محمد صلی اللہ علیہ وسلم، موسیٰ علیہ السلام، عیسیٰ علیہ السلام، داؤد علیہ السلام

مختصر سوالات: لاندې ورکړے شوو سوالونو کښې د دریو جوابونه ولیکئ (15)
- په حمد کښې د اللہ تعالیٰ کوم صفاتي نومونه راغلي دي؟
- د اخلاقو څه معنی ده؟
- معاشره څه ته وائي؟

تفصیلی سوالات:
اسم نکره څه ته وائي؟ مثالونه ئے ورکړئ. (10)
د پرنسپل صیب ته د بیماری دپاره درخواست ولیکئ. (10)`,
  urdu: `سالانہ امتحان 2026 - مضمون: اردو - جماعت نہم - کل نمبر: 75 - وقت: 2 گھنٹے
حصہ معروضی: درست جواب کا انتخاب کریں۔
1. علامہ اقبال کہاں پیدا ہوئے؟ لاہور، سیالکوٹ، کراچی، دہلی
2. نظم حمد کے شاعر کون ہیں؟ الطاف حسین حالی، اسماعیل میرٹھی، حفیظ جالندھری، جوش ملیح آبادی
3. لفظ "خورشید" کے کیا معنی ہیں؟ چاند، سورج، ستارہ، آسمان

مختصر سوالات: درج ذیل سوالات کے مختصر جوابات تحریر کریں۔
- حمد اور نعت میں کیا فرق ہے؟
- مرزا غالب کی نثر کی دو خصوصیات بیان کریں۔
- محنت کی عظمت پر چند سطریں لکھیں۔

تفصیلی سوالات:
کسی ایک عنوان پر جامع مضمون تحریر کریں: (الف) وقت کی پابندی (ب) علم کے فائدے
اپنے اسکول کے پرنسپل کے نام فیس معافی کی درخواست لکھیں۔`,
  english: `Mid-Term Examination 2026 | Subject: General Science | Class: 8th | Time: 2 Hours | Total Marks: 60
Choose the correct option for each statement:
1. Which organelle is known as the powerhouse of the cell? Nucleus, Mitochondria, Ribosome, Golgi body
2. The chemical formula of water is: CO2, H2O, O2, NaCl
3. Which gas is most abundant in Earth's atmosphere? Oxygen, Carbon dioxide, Nitrogen, Hydrogen

Short Questions (Answer any four):
- Define photosynthesis and write its word equation.
- Differentiate between renewable and non-renewable energy resources.
- What is the function of red blood cells in the human body?
- State Newton's first law of motion with one daily life example.

Long Questions:
Explain the structure and working of the human heart with a neat labeled description.
Describe the water cycle in nature and explain its importance for living organisms.`,
};
