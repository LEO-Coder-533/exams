/* بيانات الموقع — كل امتحان جديد بيتضاف هنا بسطر واحد.

   عشان تضيف امتحان: انسخ آخر سطر في exams وحطّه مكانه بالسطر الجديد،
   وغيّر المادة (subject) والعنوان (title) والنوع (type) والعدد (count) واللينك (url).

   المواد المتاحة: science (علوم) · social (دراسات) · arabic (عربي) · math (رياضة) · english (إنجليزي)
   النوع: "اختياري" أو "تكملة"
   id: معرّف ثابت للامتحان، بيتسجل مع كل محاولة عشان نعرف مين دخل نفس الامتحان تاني
   countWord: الوحدة اللي بتتعد بيها (سؤال / معادلة / خانة) — لو سبتها فاضي تبقى "سؤال".
   section: اختياري — "full" للامتحان الشامل على المنهج كله، وأي حاجة تانية (أو مفيش) تبقى "وحدات".
            صفحة المادة بتقسم الامتحانات على قسمين: «الوحدات» و«شامل»، والقسم الفاضي مش بيظهر.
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

    /* امتحان شامل على المنهج كله — علوم: الوحدات ١–٤ في ورقة واحدة (من كتاب الطالب والتقييمات). */
    { id: "science-full", subject: "science", title: "المنهج كله: علوم — الوحدات ١–٤", type: "اختياري", count: 50, section: "full", url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* امتحان شامل على المنهج كله — دراسات: الوحدات ١–٤ في ورقة واحدة. */
    { id: "social-full", subject: "social", title: "المنهج كله: دراسات — الوحدات ١–٤", type: "اختياري", count: 44, section: "full", url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* امتحان شامل على المنهج كله — عربي: نحو الوحدات ١–٣ في ورقة واحدة. */
    { id: "arabic-full", subject: "arabic", title: "المنهج كله: عربي — نحو الوحدات ١–٣", type: "اختياري", count: 28, section: "full", url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الرابعة إنجليزي — مراجعة شاملة في المفردات والمواقف والقراءة. */
    { id: "english-u4-comprehensive", subject: "english", title: "مراجعة شاملة — الوحدة الرابعة (70 سؤال)", type: "اختياري", count: 70, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة إنجليزي — ٦٠ سؤال مفردات بنمط مستر مايكل (المعاصر + كتاب المدرسة). */
    { id: "english-u3-comprehensive", subject: "english", title: "الوحدة الثالثة: الذكاء الاصطناعي (60 سؤال)", type: "اختياري", count: 60, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية إنجليزي — ٦٠ سؤال مفردات بنمط مستر مايكل (المعاصر + كتاب المدرسة). */
    { id: "english-u2-comprehensive", subject: "english", title: "الوحدة الثانية: التواصل مع الأسرة والأصدقاء (60 سؤال)", type: "اختياري", count: 60, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى إنجليزي — ٦٠ سؤال مفردات بنمط مستر مايكل (المعاصر + كتاب المدرسة). */
    { id: "english-u1-comprehensive", subject: "english", title: "الوحدة الأولى: من أنا؟ هويتي (60 سؤال)", type: "اختياري", count: 60, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الخامسة إنجليزي — مراجعة شاملة في المفردات والمواقف والقراءة. */
    { id: "english-u5-comprehensive", subject: "english", title: "مراجعة شاملة — الوحدة الخامسة (73 سؤال)", type: "اختياري", count: 73, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الرابعة رياضة — الإحصاء (مقاييس التشتت): ١٨ اختيار من متعدد من كتاب الرياضة. */
    { id: "math-u4-stats", subject: "math", title: "الوحدة الرابعة: الإحصاء — مقاييس التشتت", type: "اختياري", count: 18, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة رياضة — الهندسة. */
    { id: "math-u3-geometry", subject: "math", title: "الوحدة الثالثة: الهندسة", type: "اختياري", count: 26, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية رياضة — الدالة التربيعية والكسور الجبرية: 22 اختيار من متعدد. */
    { id: "math-u2-algebra", subject: "math", title: "الوحدة الثانية: الدالة التربيعية والكسور الجبرية", type: "اختياري", count: 22, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى رياضة — الأعداد والقوى: 18 اختيار من متعدد. */
    { id: "math-u1-powers", subject: "math", title: "الوحدة الأولى: الأعداد والقوى", type: "اختياري", count: 18, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى عربي — قطعة من كتاب الأداءات + ٣ كلمات للإعراب + استخراج + اختياري (أسئلة كتابة بتتصحح). */
    { id: "arabic-u1-parse", subject: "arabic", title: "الوحدة الأولى: إعراب واستخراج", type: "اختياري", count: 9, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية عربي — قطعة من كتاب الأداءات + ٣ كلمات للإعراب + استخراج + اختياري (أسئلة كتابة بتتصحح). */
    { id: "arabic-u2-parse", subject: "arabic", title: "الوحدة الثانية: إعراب واستخراج", type: "اختياري", count: 9, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة عربي — قطعة من كتاب الأداءات + ٣ كلمات للإعراب + استخراج + اختياري (أسئلة كتابة بتتصحح). */
    { id: "arabic-u3-parse", subject: "arabic", title: "الوحدة الثالثة: إعراب واستخراج", type: "اختياري", count: 9, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة عربي — أنا والمستقبل. */
    { id: "arabic-u3-future", subject: "arabic", title: "الوحدة الثالثة: أنا والمستقبل (نحو)", type: "اختياري", count: 9, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية عربي — نحو تفكير سليم. */
    { id: "arabic-u2-thinking", subject: "arabic", title: "الوحدة الثانية: نحو تفكير سليم (نحو)", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الأولى عربي — قيم تحمي شبابنا. */
    { id: "arabic-u1-values", subject: "arabic", title: "الوحدة الأولى: قيم تحمي شبابنا (نحو)", type: "اختياري", count: 8, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الرابعة دراسات — الحركة الوطنية في مواجهة الاحتلال البريطاني: ٧ اختيار + ٤ صح/خطأ. */
    { id: "social-u4-national-movement", subject: "social", title: "الوحدة الرابعة: الحركة الوطنية في مواجهة الاحتلال البريطاني", type: "اختياري", count: 10, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة دراسات — النظم البيئية في قارات العالم الجديد. */
    { id: "social-u3-ecosystems", subject: "social", title: "الوحدة الثالثة: النظم البيئية في قارات العالم الجديد", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثانية دراسات — مصر في عصر محمد علي وخلفائه. */
    { id: "social-u2-mohamed-ali", subject: "social", title: "الوحدة الثانية: مصر في عصر «محمد علي» وخلفائه", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "social-u1-new-world", subject: "social", title: "الوحدة الأولى: الملاحم الطبيعية والحضارية لقارات العالم الجديد", type: "اختياري", count: 12, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الرابعة — تاريخ كوكب الأرض (السجل الحفري + الأزمنة الجيولوجية): الورقة في papers.js. */
    { id: "science-u4-geo", subject: "science", title: "الوحدة الرابعة: تاريخ كوكب الأرض", type: "اختياري", count: 11, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة الثالثة علوم — تنوع الصفات في الكائنات الحية: ١٣ اختيار من متعدد (١٢ من الكتاب + ١ من النموذج). */
    { id: "science-u3-variation", subject: "science", title: "الوحدة الثالثة: تنوع الصفات في الكائنات الحية", type: "اختياري", count: 12, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "science-u2-elec", subject: "science", title: "الوحدة الثانية: الكهربية والمغناطيسية", type: "اختياري", count: 12, url: "https://leo-coder-533.github.io/exams/exam.html" },

    /* الوحدة السادسة إنجليزي — امتحان شامل على نمط امتحان مستر مايكل: ٥٦ سؤال اختياري (مفردات + لواحق + حروف جر). */
    { id: "english-u6-michael", subject: "english", title: "الوحدة السادسة: امتحان شامل (93 سؤال)", type: "اختياري", count: 93, url: "https://leo-coder-533.github.io/exams/exam.html" },

    { id: "science-u1-chem", subject: "science", title: "الوحدة الأولى: التفاعلات الكيميائية وأثرها البيئية", type: "اختياري", count: 15, url: "https://leo-coder-533.github.io/exams/exam.html" },



    /* مثال لامتحان جديد — شيل علامة // من السطرين اللي تحت وغيّر البيانات:

    { id: "science-u1", subject: "science", title: "الوحدة الأولى", type: "اختياري", count: 30, url: "https://leo-coder-533.github.io/example/" }

    */
  ]
};
