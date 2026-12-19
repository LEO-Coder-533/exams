/* بيانات الموقع — كل امتحان جديد بيتضاف هنا بسطر واحد.

   عشان تضيف امتحان: انسخ آخر سطر في exams وحطّه مكانه بالسطر الجديد،
   وغيّر المادة (subject) والعنوان (title) والنوع (type) والعدد (count) واللينك (url).

   المواد المتاحة: science (علوم) · social (دراسات) · arabic (عربي) · english (إنجليزي)
   النوع: "اختياري" أو "تكملة"
   id: معرّف ثابت للامتحان، بيتسجل مع كل محاولة عشان نعرف مين دخل نفس الامتحان تاني
   countWord: الوحدة اللي بتتعد بيها (سؤال / معادلة / خانة) — لو سبتها فاضي تبقى "سؤال".
*/

window.EXAM_DATA = {
  subjects: [
    { id: "science", name: "علوم", color: "#0284c7" },
    { id: "social",  name: "دراسات", color: "#b45309" },
    { id: "arabic",  name: "عربي", color: "#7c3aed" },
    { id: "english", name: "إنجليزي", color: "#047857" }
  ],

  exams: [
    { id: "english-u4", subject: "english", title: "الوحدة الرابعة", type: "اختياري", count: 88, url: "https://files.instinct.com/fjxo9wzqis5f" },
    { id: "science-equations", subject: "science", title: "معادلات الكيمياء والتكافؤات", type: "تكملة", count: 18, countWord: "معادلة", url: "https://leo-coder-533.github.io/science-equations-worksheet/" }
  ]
};
