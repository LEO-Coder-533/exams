# State at 2026-12-20 17:28 (task agent handoff notes)

## Live
https://leo-coder-533.github.io/exams/ — repo LEO-Coder-533/exams, branch main.
Working copy here: /workspace/exams-hub (git clone, not a git repo with remote creds).
Push: python3 /tmp/push.py "<msg>" file1 file2 ...  (uses vault token file
/home/sandbox/.vault/github-token-2ddc96/password, created with
`tools vault write-file --key password --name "GitHub token" --return-channel app_chat`).
Pages goes live ~25-30s after push; style.css is served with max-age=600, so a
browser may hold the old CSS for 10 min — refresh with
`fetch('style.css',{cache:'reload'})` in the page, then reload.

## Done today
- contrast greys (#8b9099 -> #5f6672, --muted -> #626871, etc.), 5.1-5.8:1
- result label from dueAt: النهارده / بكرة / يوم <date> + الساعة
- wrong sheet: fixed head + .sheet-scroll + pinned «تمام», .sheet height:100dvh
- admin.js rewritten: password gate (show/hide, error, session unlock, lock button)
  -> «الدرجات بتتكتب من الشيت» + link. Password still one line only.
- box head dot green (was dark slate default)

## ChatGPT review (chat https://chatgpt.com/c/6b279e03-f8b8-83ea-807d-ec6f148c8bc0)
- round 3 design: 9.65/10, no redesign. Teacher page as sheet gateway accepted.
- code review: 7.5/10, not approved for launch. Fix list:
  1 match attempts by attemptId (sheet col 9), not examId
  2 refresh all display fields (score/total/wrong) when any changes
  3 LockService around append + duplicate guard on attemptId
  4 one JSON return per path
  5 same attemptId in browser, col 9 and read
  then end-to-end test (needs /exec).
- NOTE: told ChatGPT the wrong column list at first; real nine are
  date, name, exam, score, out of, percent, first-or-repeat, معرّف الطالب(8),
  معرّف المحاولة(9) + عدد الغلط(10), أرقام الأسئلة الغلط(11). Script HEADER matches.
- ChatGPT attachments exhausted until 2026-12-21 11:22; send code as text in the message.

## Blocked
- /exec deployment URL from the user (Apps Script project «امتحاناتي — تسجيل النتائج»).
  Then: put URL in exams.js (window.RESULTS_ENDPOINT), wire box sync (code already drafted
  in the chat message, see msg3), test one synthetic attempt, delete the row.
- /downloads/code-973ceec4.gs (5751 bytes) is the pre-fix script; works, but has the
  5 issues above.

## Screenshots used in round 3
/downloads/r3-1-box-390.png ... r3-7-wrong-desktop.png

## 17:31 update
- Corrected script (5 fixes, syntax-checked): /downloads/code-d015df1c.gs — supersedes code-973ceec4.gs.
  Fixes: attemptId required + duplicate guard (col 9), LockService, single JSON per path
  (doPost/doGet were double-wrapping an already-finished response — real break), input
  validation, and client-side refresh of score+total+wrong together by attemptId.
- Live now: exams.js has `window.RESULTS_ENDPOINT = ""` (fill at deploy); hub passes
  ?student=&exam=&attempt= to the exam page.
- Exam pages must POST {action:"save", name, exam, total, studentId, attemptId, wrong}.
- ChatGPT chat: https://chatgpt.com/c/6b279e03-f8b8-83ea-807d-ec6f148c8bc0
  Browser lease used: L-j7ydr2aruyzyg7sislnof4x4hvajgg6e (config-b, expires 21:07 local).
- Next: /exec from him -> fill RESULTS_ENDPOINT -> synthetic attempt -> check row/score/box
  -> delete the row -> send corrected script as text to ChatGPT for the final verdict.

## 20:20 update — first real exam page
- New files: exam.html, exam.css, exam.js, papers.js. exam.js runs one paper from
  window.EXAM_PAPERS[examId]; papers.js holds science-u4 (15 MCQ, book الوحدة الرابعة).
- questions.js has the science-u4 bank (n/text/answer) so «اعرف غلطك» works.
- exams.js: the science-u4 line is REMOVED on purpose. His new rule (20:13): no exam goes
  in the list until he checks the answers. Page is reachable only by direct link:
  https://leo-coder-533.github.io/exams/exam.html?exam=science-u4
- exam.html and index.html now load assets with ?v=N. BUMP N on both when you change
  a file: GitHub Pages caches assets 600s, and a stale copy looks like a bug.
- Page flow verified in a phone-width browser: all 15 questions, unanswered-confirm sheet,
  submit -> score + wrong list in localStorage, box shows «درجتك ١٢ من ١٥», reload after
  submit shows the done screen (no redo), «اعرف غلطك» shows question + his answer + right one.
- The submit test ran with window.RESULTS_ENDPOINT blanked so no test row went to the sheet.
  The real POST was verified earlier tonight with a real row.
- ChatGPT review loop PAUSED: OpenAI signed alyalysdn@gmail.com out for unusual activity
  (our automated browser). Do not sign in or open ChatGPT until main says so.

## Review rule (his, 20:38)
Every exam review goes to ChatGPT as CONTENT, not as an impression: send the full question
set with the four options and the answer key, and ask it to rule on each question one by one
(right / wrong / ambiguous / wording gives it away / term not the book's). Then fix or drop,
and re-send. Same for every exam after this one.

## 2026-12-20 — science-u4 content review (ChatGPT, 4 rounds)

- Round 1 flagged Q3, Q8, Q14, Q15. Round 2 flagged Q9, Q12, Q15. Round 3 flagged Q13 only. Round 4: 15/15 sound, 0 wrong keys, 0 to delete.
- Book-checked fixes (2025/2026 Ministry edition, pages read as images):
  - Q3 «الخلايا التناسلية لتكوين الأمشاج» (book p.56 — التناسلية divide, الأمشاج are «الخلايا الجنسية»).
  - Q8 option د: «تبادل الجينات بين كروماتيدات الكروموسومين المتماثلين…» (book p.62).
  - Q9 «(اللاتزاوجي)» (book p.63).
  - Q12 option د «عفن الخبز وعيش الغراب» (book p.66); same fix on the Q10 distractor.
  - Q13 stem «بعض صور التكاثر الخضري…».
  - Q15 kept «جزيئات الذهب النانونية»: page ٦٨ of the 2025/2026 print reads «جزيئات نانونية من الذهب» (ChatGPT reviewed a 2019–2020 edition that spells it «نانوية»).
- Keys unchanged; a full attempt still scores ١٢ من ١٥ with three deliberate wrong answers.
- Asset cache version now v9 in exam.html.
- exams.js still has the science-u4 line removed: the exam stays direct-link only until the user approves the answers.

## 2026-12-20 21:05 — science-u4 DELETED (his call, 20:58)
- He said the exam was wrong twice over: the questions must come from HIS كتاب التقييمات,
  not from the Ministry student book, and «التكاثر واستمرار النوع» is الوحدة الثالثة in his
  book, not الرابعة. «Do not build or publish anything from that unit.»
- papers.js and questions.js are now empty (`window.EXAM_PAPERS = {};` /
  `window.EXAM_QUESTIONS = {};`), headers kept. Commit 81c316da20.
- exam.html?exam=science-u4 now shows the «الامتحان مش موجود» card (verified live, phone width).
  Hub list: zero exams in every subject.
- Do not rebuild a replacement until he sends photos of his كتاب التقييمات pages.

## 2026-12-20 21:05 — «اعرف غلطك» number fix
- Bug: the sheet stores wrong numbers as text («'2، 3، 5», apostrophe + Arabic comma). The app
  split on commas but kept the apostrophe on the first token and rendered it through ar(),
  which printed «السؤال ليس رقمًا» (and the count came from string length, so «أخطأت في ٨ أسئلة»).
- Fix in app.js: `questionNumber()` (Arabic-Indic digits -> Latin, strip everything not a digit,
  reject empty / >3 digits / 0), used by `normalizeWrong()`, plus `openWrongSheet()` now
  normalizes `attempt.wrong` before rendering, and `ar()` returns the raw text instead of NaN.
- Commit 7f9f7acc1f. index.html loads app.js?v=7. Verified live with a fabricated attempt
  (wrong = «'2، 3، 5»): «أخطأت في ٣ أسئلة من ١٥» + «السؤال ٢ / ٣ / ٥» with question text.

## 2026-12-20 21:05 — Drive file «تقييمات علوم» (1N7Fdcr5HqFDE104d_yBEmliV1pI1WAy2)
- Ministry «العلوم — الأداءات والتقييمات», الصف الثالث الإعدادي, الفصل الدراسي الأول, 2026/2027,
  © وزارة التربية والتعليم والتعليم الفني. 76-page image-only scan, re-uploaded with a grey
  watermark «مستر رضا نصار ـ عاشق لغة الضاد» over some labels.
- NO unit numbering in it: each sheet carries a topic banner; section dividers read
  «الأداء ... (الرابع)». Topics present (PDF pages): أنواع التفاعلات الكيميائية ٥، تفاعلات
  الاحتراق والتلوث البيئي ١٢-١٤، التدخين وتعاطي المواد الضارة ١٥، التيار الكهربي ٣٠، القوى
  الكهربية والمغناطيسية ٤١، الوراثة وتنوع الصفات ٤٤ و٥٢، الانتخاب الطبيعي والانتخاب الصناعي ٥٦،
  السجل الحفري ٦٢، then answer pages.
- No reproduction sheet anywhere in pages 5-75, so this file cannot supply «التكاثر واستمرار النوع»
  questions. Its items are mixed (أكمل / اختر / صوّب / قارن / احسب / علل / ماذا يحدث), not MCQ only.
- Open question for him: take only the «اختر» items, or convert the other book items to MCQ in
  the book's own wording?

## 2026-12-20 21:44 — science-u4-geo prepared, NOT published
- He chose: convert «أكمل» and «ما المقصود» to four-option MCQ, book wording, distractors from
  the same lesson. Nothing goes live until he approves the answers.
- Source of the 20: 11 official «اختر» items from the ministry student book (Science_AR_Prp3_Tr1.pdf,
  2026/2027) — درس السجل الحفري printed p.94 (PDF 101, 5 items) and درس الأزمنة الجيولوجية
  printed p.102 (PDF 109, 6 items) — plus 9 converted from كتاب الأداءات والتقييمات
  (PDF 65 «أكمل» 1-2, PDF 66 «أكمل» 3-6, PDF 69/70 «ما المقصود»).
- The assessments book has NO «اختر» section anywhere in its unit-4 sheets (PDF 61-75), and no
  answer key at all; the student book has no key either, so every marked answer is reasoned from
  the lesson text.
- Terminology trap: this edition defines القالب = شكل التجويف الداخلي (ملء التجويف بمحاليل معادن)
  and الطابع = انطباع الشكل الخارجي — the reverse of the older edition. He confirmed it himself.
- السجل الصخري uses HIS wording: «جميع طبقات الصخور وتكوينها في القشرة الأرضية».
- The converted «ما المقصود بمقياس الزمن الجيولوجي» duplicated the official lesson-2 Q1, so it was
  swapped for converted «ما المقصود بقانون التعاقب الطبقي» to keep 20 distinct items.
- Files: papers.js (EXAM_PAPERS["science-u4-geo"], count 20), questions.js (same bank for
  «اعرف غلطك»), exams.js has the hub line COMMENTED OUT (nothing in the hub list).
  Asset versions bumped for publish: exam.html papers.js?v=11, index.html questions.js?v=7.
- Verified offline: node --check on all three; a checker mirroring exam.js cleanQuestions
  (20 items, 4 options each, unique n/text/options, bank answer === options[correct]); and a jsdom
  run of the real exam.html + exam.js — 20 questions render in order, all-correct scores ٢٠ من ٢٠,
  attempt saved with wrong: [].
- To publish: push papers.js, questions.js, exams.js (uncomment the science-u4-geo line), and the
  two version bumps in one commit. Direct link will be
  https://leo-coder-533.github.io/exams/exam.html?exam=science-u4-geo

## 2026-12-20 21:55 — his four fixes, then published
- Dropped the converted «تُعرَف ......... بأنها بقايا أو آثار كائنات حية قديمة…» item: it duplicated
  the official lesson-1 Q1 «ماذا يُقصد بالحفرية؟». Official kept. Exam is now 19 questions.
- Confirmed official Q3 is verbatim from the student book, printed p.94 (PDF 101):
  «(3) ماذا نستنتج من تشريح الجناحين لنوعين من الكائنات الطائرة، أحدهما مدعوم بعظام، والآخر يمثل
  امتدادًا للهيكل الخارجي للكائن؟» with options أ) وجود روابط تطورية بينهما ب) لا يوجد أصل مشترك
  قريب بينهما ج) أيهما تطورا من نوع واحد نتيجة انعزال جغرافي د) أيهما تطورا من نوع واحد نتيجة
  طفرات جينية. Nothing in it is ours.
- Fixed the typo: «بالسنيوات» -> «بالسنوات» in that item's stem.
- Mixed the paper: no lesson grouping, questions interleaved from both lessons and both sources.
- Final paper: 19 items, correct-answer spread أ/ب/ج/د = 4/8/5/2.
- Checks before push: node --check on the three files; checker (19 items, 4 options, unique
  n/text/options, bank answer === options[correct]); jsdom run of the real exam.html + exam.js
  (19 questions in order, all-correct = ١٩ من ١٩, attempt saved with wrong: []); hub test (one
  science card, title «الوحدة الرابعة: تاريخ كوكب الأرض»).

## 2026-12-21 14:30 — design pass (remove AI tells) + a publish mistake
- His list of tells: cream background, gradient text, italic word in a heading, tiny dots between
  words, a kicker line above the heading, sparkle icons, three icon cards in a row, invented numbers.
- Changed: --bg #f7f4ee -> #f7f7f6 and every beige line/tint/hover derived from it (incl. the exam
  progress track #eae5db -> #e9e9e7); removed the «تالتة إعدادي» kicker and its green dot; removed
  the «قبل ما تبدأ» kicker from both name gates; visible « · » separators became Arabic commas and
  document titles use «—»; removed the two radial gradient blobs behind the hero.
- Kept: layout, Cairo, the green accent, the five subject tiles and their tints, error/warning tints
  (semantic), the exam progress fill gradient (functional).
- MISTAKE: the design push also carried the server-side exam.js before script v6 was deployed, which
  would have stopped the exam page. Caught it, reverted exam.js and the exam.html script refs to the
  client-scored build (commit 1ff53d3768) and verified the live exam again (q1 + «السؤال ١ من ١٩»).
  The new app.js / papers.js / questions.js are still unpushed on purpose.
- Commits: 41ba215d7f, 173c97c7f2, 2f3c94719d, 1ff53d3768.
- Privacy: code.txt in this public repo contains the 19 answers, so that set is public knowledge now
  (git history keeps it even after deletion). Next exam should read questions and key from a private
  tab in the results sheet instead of the script source.

## 2026-12-27 — خريطة أسئلة + مؤقت + «عرض الكل» في صفحة الامتحان
- exam.html: شريط `.topbar` (sticky) جواه `.hud` (مؤقت + «السؤال س من ص» + «مُجاب س/ص»)
  + شريط التقدم + `.board` (تبديل الوضع + خريطة الأسئلة). exam.css/exam.js بقوا v=19.
- exam.js: `mode` (single/all)، `buildMap`/`paintMap`/`revealInMap`/`jumpTo`،
  `renderAll()` لكروت الأسئلة كلها، `optionsGroup()` مشترك، `passageBox()` بقت دالة.
- المؤقت: `paper.duration` (دقايق) لو موجود، وإلا دقيقة لكل سؤال (١٠..١٢٠).
  الـ deadline بيتحفظ في localStorage تحت `exams.deadlines` بمفتاح `at:<attemptId>`
  فإعادة التحميل ماترجّعش الوقت. عند الصفر: لو المدة مكتوبة في الورقة تسليم إجباري،
  ولو محسوبة بالتقريب فيه «كمّل ١٠ دقايق».
- اختبار: puppeteer على ٣٩٠×٨٤٤ و١٢٨٠ — ٧٠ سؤال، مسودة بعد reload، تسجيل النتيجة،
  الصندوق و«اعرف غلطك» شغالين.

## 2026-12-29 20:30 — دفعة الشاملة + قسمين في صفحة المادة (مرحلة ١)

- أقسام في صفحة المادة: `section: "full"` في `exams.js` معناها «شامل»، وأي حاجة تانية «الوحدات».
  القسم الفاضي مش بيتعرض. `app.js` بيرتب الوحدات تصاعديًا من العنوان (Unit 3 / الوحدة الثالثة / ٣).
- امتحانات جديدة (اختياري، كلها من بنوك موجودة، متجمّعة بدون تكرار جوّه الورقة):
  `science-full` ٥٠ سؤال (وحدات ١–٤)، `social-full` ٤٤، `arabic-full` ٢٨ (نحو ١–٣).
- الاختيارات اتخلطت بترتيب ثابت (seed من id الامتحان) عشان مفتاح الإجابة مايبقاش كله «أ»
  (دراسات كان ٣٨/٤٤ إجابة أ). الاختيارات اللي زي «كل ما سبق» بتفضل في الآخر.
- نسخ الأصول: index.html style.css?v=104 و app.js?v=104.

## 2026-12-29 20:36 — رياضة وحدة ٤ (الإحصاء) — مرحلة ٢

- `math-u4-stats`: ١٨ اختيار من متعدد، من كتاب الرياضة (وزارة)، ص ٩٨/٩٩/١٠٢/١٠٤/١٠٥.
- المصدر: صفحات الوحدة الرابعة من `Math_Ar_prep3_t1.pdf` (PDF 100–114 = مطبوع ٩٥–١٠٩).
  الأسئلة من «تقييم الدرس 4-1» و«تقييم الوحدة الرابعة»، واتحوّل «أكمل» لاختياري
  باختيارات من عندنا (ص ١٠٥ س ٥ و٨)، وزودنا مثال ٣ ومثال ٥ من الدرس (ص ٩٨ و٩٩).
- الإجابات محلولة ومتحقَّق منها حسابيًا (مش من مفتاح في الكتاب — الكتاب مافيهوش إجابات).
- اتشال سؤالين كانوا معتمدين على شكل مرسوم (dot plot ص ١٠٢، box plot ص ١٠٢) لأن
  صفحة الامتحان مابتعرضش صور؛ اللي فيه جدول ساق وأوراق اتكتب نصًّا في السؤال.
- OCR عربي: `ara.traineddata` اتنزّل في /tmp/tessdata (tessdata_fast) — الكتاب الرياضة والعلوم
  والدراسات صور، فده طريق قراءتها. صفحات الوحدة الرابعة OCR في /workspace/exams-src/ocr/math-u4.txt.

## 2026-12-30 — رسايل الطلبة + تطبيق لوحة المعلّم

- سكريبت v13 في `code.gs` (و`code.html`/`code.txt` مبنية منه بـ`node scripts/build-code-page.js`):
  أكشن `msg` (رسالة من طالب، من غير توكن) + أكشن `messages` (بالتوكن/كلمة السر).
  ورقة «رسايل» بتتعمل لوحدها أول مرة: التاريخ | الاسم | النوع | الامتحان | الرسالة | معرّف الطالب.
  الحماية: طول الرسالة ١٠٠٠، نوع من قايمة، رسالة واحدة كل ٢٠ ثانية و١٢ في الساعة لنفس الجهاز.
  **3ly لازم ينشرها مرة واحدة** ويحط كلمة السر في سطر TEACHER_PASSWORD (السطر فيه «حط كلمة السر هنا»).
- الموقع: `messages.html` + `messages.js` (صفحة «ابعت رسالة»: النوع، الاسم من المحفوظ،
  الامتحان اختياري، الرسالة). لينك في الصفحة الرئيسية (`.msg-cta`) وبيقبل `?exam=<id>`.
- لوحة المعلّم: تابّات «النتايج» و«الرسايل» + عدّاد. لو النسخة المنشورة قديمة (مفيش `messages`)،
  تاب الرسايل بيقول إن السكريبت محتاج يتحدّث بدل ما يبوّظ النتايج.
- `teacher/` = لوحة المعلّم كتطبيق PWA (manifest + أيقونات خضرا بعلامة صح + زر تثبيت)،
  نفس `admin.js` و`style.css` بس بمسارات `../`. الـservice worker هو نفسه بتاع الموقع (scope `/exams/`).
  مفيش أي لينك في الموقع بيودّي على `/exams/teacher/`.
- اختبارات: `node test/mock-run.js` (كود Apps Script بمحاكاة الشيت — ٢٢ فحص)،
  و`python3 test/mock_server.py` + `python3 test/drive.py` (Chrome من غير شاشة + سكرين شوت في `/workspace/shots`).
- لسه: اختبار الرسايل على اللايف بعد ما 3ly ينشر v13 (قبل كده السكريبت بيرد `unknown_action`).

## 2026-12-30 — أيقونات 3ly
- اللوجو الأصلي اتحفظ في `icons/logo-source.jpg`، والأيقونات بتتبني منه بـ`node scripts/build-icons.js`
  (بايثون + Pillow: بيشيل الأبيض اللي حوالين اللوجو بتعبية من الأطراف، فالأبيض اللي جوّه بيفضل).
- الموقع: خلفية بيضا — 192/512/maskable-512/apple-180/favicon-32/48.
- تطبيق المعلم: نفس اللوجو على أخضر الموقع #047857 عشان التطبيقين مايتلخبطوش.
- maskable: اللوجو على ٧٦٪ من العرض (جوّه دايرة الأمان) — اتأكدت بقص دايرة إن مفيش حاجة بتتقطع.
- اتشالت أيقونات الـSVG القديمة. أيقونة متثبتة قبل كده على الموبايل ممكن تفضل القديمة لحد ما كروم يقرا الـmanifest تاني.

## 2026-12-30 — التصحيح على السيرفر والإجابات بره الموقع (سكريبت v15)

- **مفيش إجابة صح في أي ملف الموقع بيحمّله.** `papers.js` بقى فيه الأسئلة والاختيارات بس
  (من غير `correct`)، و`questions.js` اتشال خالص (كان فيه `answer` لكل سؤال).
  السبب إن `code.gs` نفسه منشور على الريبو العام وعلى `code.html`، فأي إجابة فيه
  كانت هتبقى مكشوفة زي papers.js بالظبط.
- **الإجابات في ورقة «أوراق» جوه الشيت** (خاص بحساب 3ly): الأعمدة `PAPER_HEADER` في
  `code.gs` = الامتحان | رقم | النص | الاختيارات (JSON) | الإجابة | المقطع | النوع | العنوان | المصدر.
  السكريبت بيقراها كل مرة (`readPapers_`) — عشان كده **إضافة امتحان جديد مابتحتاجش
  إعادة نشر السكريبت**، بس صفوف جديدة في الشيت + papers.js جديد.
- `submit` بقى بيصحح من الشيت: بياخد `{exam, sig, answers:{n:index}, written:[...]}`.
  `sig` = بصمة FNV-1a على (رقم + نص + اختيارات) كل سؤال، ونفس الحساب في `exam.js`
  و`app.js` و`scripts/check-papers.js`. لو البصمة مش مطابقة → `paper_mismatch`
  ومفيش صف بيتكتب (ده اللي بيمنع درجة غلط لو الطالب معاه نسخة قديمة من papers.js).
- الصفحة مبقتش بتعرف الدرجة: بتسجّل المحاولة على الجهاز (score = null، `submit` محفوظ)،
  وبعد رد السيرفر بتتكتب الدرجة والغلط و`review` (نص السؤال + الإجابة الصح) اللي
  «اعرف غلطك» بيقرا منه. لو النت قطع: `sendState = "failed"` والطلب بيتعاد لوحده
  (`flushQueue` في app.js، `retryPending` في exam.js) أول ما الصفحة تفتح أو النت يرجع.
- `save` بقى بيرفض الامتحانات المعروفة من غير إجابات (`use_submit`) — مفيش درجة جاهزة من المتصفح.
- أوامر مفيدة:
  - `node scripts/split-papers.js` — (ميجريشن) من papers.js القديم بيعمل صفوف الشيت + papers-meta.json.
  - `node scripts/build-papers.js /tmp/papers-sheet.json` — papers.js من الشيت.
  - `node scripts/check-papers.js` — مفيش إجابة في أي ملف + السيرفر مطابق للموقع (بيقرا `?action=papers`).
  - `node test/mock-run.js` — ٣٨ فحص على شيت محاكي (محتاج `/tmp/papers-sheet-rows.json`).
- الـendpoint: `?action=papers` بيرجّع الأوراق بعددها وبصمتها بس (من غير أسئلة ولا إجابات).
- **ملاحظة أمنية لسه قايمة:** تاريخ الريبو القديم فيه commits لـ papers.js بالإجابات.
  اللي عايز يقفل الباب ده تمامًا لازم يعيد كتابة التاريخ (force push).
