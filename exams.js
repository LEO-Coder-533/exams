/* بيانات الموقع — كل امتحان جديد بيتضاف هنا بسطر واحد.

   عشان تضيف امتحان: انسخ آخر سطر في exams وحطّه مكانه بالسطر الجديد،
   وغيّر المادة (subject) والعنوان (title) والنوع (type) والعدد (count) واللينك (url).

   المواد المتاحة: science (علوم) · social (دراسات) · arabic (عربي) · math (رياضة) · english (إنجليزي)
   النوع: "اختياري" أو "تكملة"
   id: معرّف ثابت للامتحان، بيتسجل مع كل محاولة عشان نعرف مين دخل نفس الامتحان تاني
   countWord: الوحدة اللي بتتعد بيها (سؤال / معادلة / خانة) — لو سبتها فاضي تبقى "سؤال".
   written: اختياري — حطها true بس لو الامتحان فيه أسئلة مقالية بتتصحح بعدين.
            أي امتحان كله اختياري سيبها فاضية، ودرجته بتظهر على طول ومفيش أي كلام عن تصحيح ٩ مساءً.
*/

/* لينك نشر سكريبت النتايج (بينتهي بـ /exec). سيبها فاضية لحد ما النشر يتم. */
window.RESULTS_ENDPOINT = "https://script.google.com/macros/s/AKfycbzvKxYbUy0GKmr_RopTiYhov9cI633Hbmnq96eDIVfFyZVUry4eWFtsYZ3YRGIiEbgQqA/exec";

window.EXAM_DATA = {
  subjects: [
    { id: "science", name: "علوم", color: "#0369a1" },
    { id: "social",  name: "دراسات", color: "#92400e" },
    { id: "arabic",  name: "عربي", color: "#7c3aed" },
    { id: "math",    name: "رياضة", color: "#be123c" },
    { id: "english", name: "إنجليزي", color: "#047857" }
  ],

  exams: [

    /* الوحدة الرابعة إنجليزي — مراجعة شاملة: ٦٤ سؤال اختياري (مفردات ومواقف وقراءة). */
    { id: "english-u4-comprehensive", subject: "english", title: "مراجعة شاملة — الوحدة الرابعة (70 سؤال)", type: "اختياري", count: 70, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الخامسة إنجليزي — مراجعة شاملة: ٦٣ سؤال اختياري (مفردات ومواقف وقراءة). */
    { id: "english-u5-comprehensive", subject: "english", title: "مراجعة شاملة — الوحدة الخامسة (73 سؤال)", type: "اختياري", count: 73, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية رياضة — الدالة التربيعية والكسور الجبرية: 26 اختيار من متعدد. */
    { id: "math-u3-geometry", subject: "math", title: "الوحدة الثالثة: الهندسة", type: "اختياري", count: 26, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية رياضة — الدالة التربيعية والكسور الجبرية: 22 اختيار من متعدد. */
    { id: "math-u2-algebra", subject: "math", title: "الوحدة الثانية: الدالة التربيعية والكسور الجبرية", type: "اختياري", count: 22, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى رياضة — الأعداد والقوى: 18 اختيار من متعدد. */
    { id: "math-u1-powers", subject: "math", title: "الوحدة الأولى: الأعداد والقوى", type: "اختياري", count: 18, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى عربي — قطعة من كتاب الأداءات + ٣ كلمات للإعراب + استخراج + اختياري (أسئلة كتابة بتتصحح). */
    { id: "arabic-u1-parse", subject: "arabic", title: "الوحدة الأولى: إعراب واستخراج", type: "قطعة وإعراب", count: 9, written: true, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية عربي — قطعة من كتاب الأداءات + ٣ كلمات للإعراب + استخراج + اختياري (أسئلة كتابة بتتصحح). */
    { id: "arabic-u2-parse", subject: "arabic", title: "الوحدة الثانية: إعراب واستخراج", type: "قطعة وإعراب", count: 9, written: true, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة عربي — قطعة من كتاب الأداءات + ٣ كلمات للإعراب + استخراج + اختياري (أسئلة كتابة بتتصحح). */
    { id: "arabic-u3-parse", subject: "arabic", title: "الوحدة الثالثة: إعراب واستخراج", type: "قطعة وإعراب", count: 9, written: true, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة عربي — أنا والمستقبل: 13 اختيار من متعدد. */
    { id: "arabic-u3-future", subject: "arabic", title: "الوحدة الثالثة: أنا والمستقبل (نحو)", type: "اختياري", count: 9, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى عربي — قيم تحمي شبابنا: 13 اختيار من متعدد. */
    { id: "arabic-u2-thinking", subject: "arabic", title: "الوحدة الثانية: نحو تفكير سليم (نحو)", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى عربي — قيم تحمي شبابنا: 16 اختيار من متعدد. */
    { id: "arabic-u1-values", subject: "arabic", title: "الوحدة الأولى: قيم تحمي شبابنا (نحو)", type: "اختياري", count: 8, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الرابعة دراسات — الحركة الوطنية في مواجهة الاحتلال البريطاني: ٧ اختيار + ٤ صح/خطأ. */
    { id: "social-u4-national-movement", subject: "social", title: "الوحدة الرابعة: الحركة الوطنية في مواجهة الاحتلال البريطاني", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة دراسات — النظم البيئية في قارات العالم الجديد: ١٢ اختيار من متعدد. */
    { id: "social-u3-ecosystems", subject: "social", title: "الوحدة الثالثة: النظم البيئية في قارات العالم الجديد", type: "اختياري", count: 15, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية دراسات — مصر في عصر محمد علي وخلفائه: ١٦ اختيار + ٦ صح/خطأ. */
    { id: "social-u2-mohamed-ali", subject: "social", title: "الوحدة الثانية: مصر في عصر «محمد علي» وخلفائه", type: "اختياري", count: 20, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "social-u1-new-world", subject: "social", title: "الوحدة الأولى: الملاحم الطبيعية والحضارية لقارات العالم الجديد", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الرابعة — تاريخ كوكب الأرض (السجل الحفري + الأزمنة الجيولوجية): الورقة في papers.js. */
    { id: "science-u4-geo", subject: "science", title: "الوحدة الرابعة: تاريخ كوكب الأرض", type: "اختياري", count: 19, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة علوم — تنوع الصفات في الكائنات الحية: ١٣ اختيار من متعدد (١٢ من الكتاب + ١ من النموذج). */
    { id: "science-u3-variation", subject: "science", title: "الوحدة الثالثة: تنوع الصفات في الكائنات الحية", type: "اختياري", count: 13, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "science-u2-elec", subject: "science", title: "الوحدة الثانية: الكهربية والمغناطيسية", type: "اختياري", count: 23, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* Unit 6 — Stories: ٢٠ اختيار من متعدد من كتاب المعاصر (Lessons 1–6 + Exercise on Vocabulary). */
    { id: "english-u6-stories", subject: "english", title: "Unit 6: Stories", type: "اختياري", count: 20, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* Unit 5 — Design Thinking: ٢٣ اختيار من متعدد من كتاب المعاصر (Lessons 1–6 + Exercise on Vocabulary). */
    { id: "english-u5-design", subject: "english", title: "Unit 5: Design Thinking", type: "اختياري", count: 23, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* Unit 3 — Artificial Intelligence: ١٧ اختيار من متعدد من كتاب المعاصر (General Exercises + Sample Tests 5 و6). */
    { id: "english-u3-ai", subject: "english", title: "Unit 3: Artificial Intelligence", type: "اختياري", count: 17, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "english-u4-screen", subject: "english", title: "Unit 4: Screen Time", type: "اختياري", count: 26, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "science-u1-chem", subject: "science", title: "الوحدة الأولى: التفاعلات الكيميائية وأثرها البيئية", type: "اختياري", count: 19, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "english-u1-identity", subject: "english", title: "Unit 1: Personal Identity", type: "اختياري", count: 26, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "english-u2-communication", subject: "english", title: "Unit 2: Communication", type: "اختياري", count: 27, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* مثال لامتحان جديد — شيل علامة // من السطرين اللي تحت وغيّر البيانات:

    { id: "science-u1", subject: "science", title: "الوحدة الأولى", type: "اختياري", count: 30, url: "https://leo-coder-533.github.io/example/" }

    */
  ]
};
