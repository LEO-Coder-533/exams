# امتحاناتي

موقع واحد بيجمع كل امتحانات تالتة إعدادي.

## تعديل الموقع

- `exams.js` — المواد، عناوين الامتحانات، وعدد الأسئلة الظاهر في القائمة.
- `papers.js` — أسئلة كل امتحان واختياراته (من غير أي إجابة صح). بيتولد من
  `papers-meta.json` + ورقة «أوراق» اللي في الشيت بـ `node scripts/build-papers.js`.
  قيمة `count` هنا لازم تطابق عدد أسئلة الورقة و`count` في `exams.js`.
  **الإجابة الصح مالهاش وجود في أي ملف الموقع بيحمّله** — التصحيح كله في السكريبت.
- `index.html` و`style.css` و`app.js` — الصفحة الرئيسية وصندوق النتائج.
- `exam.html` و`exam.css` و`exam.js` — صفحة حل الامتحان.
- `admin.html` و`admin.js` — لوحة المعلّم (نسخة الموقع).
- `teacher/` — لوحة المعلّم كتطبيق بيتثبت على الشاشة (manifest وأيقونة خاصة).
  مفيش أي لينك في الموقع بيودّي عليها؛ اللي يعرف اللينك بس هو اللي يفتحها.
- `messages.html` و`messages.js` — صفحة «ابعت رسالة» للطلبة.
- `code.gs` — كود Apps Script. بعد أي تعديل فيه شغّل
  `node scripts/build-code-page.js` عشان `code.html` و`code.txt` يتحدّثوا.
- `scripts/build-teacher-app.js` — بيطلع نسخة ملف واحد من لوحة المعلّم (احتياطي،
  لو حبينا نبعت الملف نفسه بدل اللينك).
- الأيقونات: `node scripts/build-icons.js` بيبنيها من `icons/logo-source.jpg`
  (أيقونات الموقع على أبيض، وأيقونات تطبيق المعلم على أخضر الموقع).

لإضافة امتحان:
1. ضيف بياناته في `exams.js` وبيانات الورقة (عنوان، مادة، مقاطع) في `papers-meta.json` بنفس `id`.
2. اكتب أسئلته وإجاباته الصح في ورقة «أوراق» جوه الشيت (الأعمدة في `code.gs`: `PAPER_HEADER`).
3. نزّل الورقة من الشيت وابني `papers.js`:
   ```sh
   tools google-sheets read-range --spreadsheet-id <id> --range "أوراق!A2:I2000" --include values --json > /tmp/papers-sheet.json
   node scripts/build-papers.js /tmp/papers-sheet.json
   ```
4. شغّل الفحوص:
   ```sh
   node scripts/check-exams.js      # الأعداد والترقيم والاختيارات
   node scripts/check-papers.js     # مفيش إجابة في أي ملف + السيرفر مطابق للموقع
   node test/mock-run.js            # كود Apps Script على شيت محاكي
   ```

الخطوط مضبوطة من `--font-family` في `style.css` و`exam.css`. بعد تعديل CSS أو JavaScript، غيّر رقم `?v=` في ملفات HTML الثلاثة لتحديث النسخة المخزنة في المتصفح.

الموقع بيتنشر على GitHub Pages من فرع `main`.
